// The SPI parts of an update file, `.ffw` (ferrite decision 335, UPD-21): once the new firmware runs, its parts go
// over raw writes (LINK-59 – LINK-62) as the core plans them (core/src/ffw.rs `write_plan`): unchanged parts (and
// unchanged 4 KB sectors inside large parts such as CJK fonts) are skipped by `DATA_READ CRC`, only changed sectors
// are erased and programmed, then read back by CRC; finally the layout stamp, on which the radio restarts. Console
// then asks for HELLO until the radio answers on its layout again. The plan never touches calibration, the update
// area, the layout header or the migration mark: the core refused any part aimed there before anything was written.
import { P, type FfwFile } from "./core";
import { debugLog } from "./debuglog";
import { Link, RadioError, TimeoutError } from "./link";
import { sleep, type Transport } from "./transport/types";

/** After the stamp: the radio restarts; HELLO until this runs out. */
const RESTART_WAIT_MS = 40_000;
const BLE_RESTART_WAIT_MS = 60_000;

export type PartsProgress = (message: string, done: number, total: number) => void;

function u32le(b: Uint8Array, off: number): number {
  return new DataView(b.buffer, b.byteOffset).getUint32(off, true);
}

/**
 * Writes `ffw`'s parts over `link` (cable or Bluetooth, open, past HELLO), skipping parts and 4 KB sectors that
 * already match by CRC-32, then waits for the radio to come back on `t` (reopening Bluetooth GATT if needed).
 * Returns the active transport after reconnect. `held` throws when the connection went away.
 */
export async function writeParts(
  t: Transport,
  link: Link,
  ffw: FfwFile,
  progress: PartsProgress,
  held: () => void,
  opts: { atStamp?: "reconnect" | "return"; onReopen?: (next: Transport) => void; skipStampIfUnchanged?: boolean; bleFast?: boolean } = {},
): Promise<Transport> {
  const n = ffw.len();
  const isBle = t.kind === "bluetooth";
  let anyWritten = false;
  let stamped = false;

  if (isBle && opts.bleFast) t.setPace?.(0);
  try {
    for (let i = 0; i < n; i++) {
      held();
      const kind = ffw.kind(i);
      if (kind === "stamp") {
        if (!anyWritten && opts.skipStampIfUnchanged) {
          debugLog("parts: all SPI parts already up to date, skipping stamp reboot");
          progress("All SPI parts are already up to date.", n, n);
          return t;
        }
        progress("Stamping: the radio restarts with its parts…", i, n);
        if (isBle) t.onClose = () => {};
        // Taken once the radio has written everything before it (`busy` until then, asked again); its answer may not
        // get out before the restart.
        try {
          await link.data(P.msg.DATA_WRITE, ffw.payload(i), 3000);
        } catch (e) {
          if (!(e instanceof TimeoutError)) throw e;
        }
        stamped = true;
        break;
      }

      // Group all steps belonging to this SPI part (from `part` / first step through its `crc` check).
      const region = ffw.region(i);
      const label = region.replace(/^spi\//, "");
      let partEnd = i;
      while (partEnd + 1 < n && ffw.kind(partEnd) !== "crc" && ffw.kind(partEnd + 1) !== "stamp" && ffw.region(partEnd + 1) === region) {
        partEnd++;
      }

      // 1. Whole-part CRC check: if the entire part already matches on flash, skip all erases & programs.
      if (ffw.kind(partEnd) === "crc" && ffw.expect(partEnd) >= 0) {
        progress(`Checking ${label}…`, i, n);
        try {
          const rest = await link.data(ffw.msg(partEnd), ffw.payload(partEnd), 15_000);
          const got = u32le(rest, 0);
          if (got === (ffw.expect(partEnd) >>> 0)) {
            debugLog(`parts: ${label} matched whole-part CRC, skipped`);
            progress(`${label} up to date`, partEnd + 1, n);
            i = partEnd;
            continue;
          }
        } catch (e) {
          if (!(e instanceof RadioError)) throw e;
        }
      }

      // 2. Sector-level CRC-skip for multi-sector parts (e.g. 570 KB CJK fonts where only the 32-byte header changed).
      const erases: number[] = [];
      for (let j = i; j <= partEnd; j++) {
        if (ffw.kind(j) === "erase") erases.push(j);
      }
      const skipSectors = new Set<number>();
      if (erases.length >= 2 && typeof ffw.sector_info === "function") {
        for (let k = 0; k < erases.length; k++) {
          held();
          const pl = ffw.payload(erases[k]);
          const addr = u32le(pl, 1);
          const info = ffw.sector_info(addr);
          if (!info || info.length < 2) continue;
          progress(`Checking ${label} (${k + 1}/${erases.length})…`, i, n);
          try {
            const got = await link.dataCrc(addr, info[0]);
            if (got === (info[1] >>> 0)) skipSectors.add(addr);
          } catch (e) {
            if (!(e instanceof RadioError)) throw e;
          }
        }
        if (skipSectors.size > 0) {
          debugLog(`parts: ${label} skipped ${skipSectors.size}/${erases.length} unchanged 4 KB sectors`);
        }
      }

      // 3. Execute remaining (changed) steps for this part, ending with whole-part CRC verification.
      for (let j = i; j <= partEnd; j++) {
        held();
        const sk = ffw.kind(j);
        if (sk === "part") {
          // UPD-16.2: tells the radio's Updating page which part this is; a firmware before it says bad argument
          try {
            await link.data(ffw.msg(j), ffw.payload(j));
          } catch (e) {
            if (!(e instanceof RadioError)) throw e;
          }
          continue;
        }
        const pl = ffw.payload(j);
        if (sk === "erase") {
          const addr = u32le(pl, 1);
          if (skipSectors.has(addr)) continue;
          anyWritten = true;
        } else if (sk === "program") {
          const addr = u32le(pl, 1);
          if (skipSectors.has((addr & ~0xfff) >>> 0)) continue;
          anyWritten = true;
        }
        progress(sk === "crc" ? `Verifying ${label}…` : `Writing ${label}`, j, n);
        const rest = await link.data(ffw.msg(j), pl, sk === "crc" ? 15_000 : 5000);
        const want = ffw.expect(j);
        if (want >= 0) {
          const got = u32le(rest, 0);
          if (got !== want >>> 0)
            throw new Error(`${ffw.region(j)} read back differently: write the parts again (the firmware works without them meanwhile).`);
        }
      }
      i = partEnd;
    }
  } finally {
    if (isBle) t.setPace?.(null);
  }

  // The RM-08 switches off at the stamp's restart (a reset drops its power hold, UPD-31.3): its caller asks the owner
  // to switch it on and finds it again on USB.
  if (opts.atStamp === "return" || !stamped) {
    if (opts.atStamp === "return") link.close();
    return t;
  }

  progress("The radio restarts with its parts; connecting again…", n, n);
  link.close();

  if (isBle) {
    if (!t.reopen) throw new Error("Bluetooth cannot reconnect automatically after restart. Reconnect by hand.");
    await t.close().catch(() => {});
    await sleep(2500);
    const end = performance.now() + BLE_RESTART_WAIT_MS;
    for (;;) {
      held();
      let next: Transport | null = null;
      let probe: Link | null = null;
      try {
        next = await t.reopen();
        probe = new Link(next);
        await probe.open();
        const h = await probe.hello();
        probe.close();
        opts.onReopen?.(next);
        if (h.layouts && h.layouts.chip !== h.layouts.firmware)
          throw new Error(`The radio restarted with its data in layout ${h.layouts.chip}: open Finish the update.`);
        return next;
      } catch (e) {
        probe?.close();
        if (next) await next.close().catch(() => {});
        if (performance.now() > end)
          throw new Error(`The radio didn't reconnect over Bluetooth in ${BLE_RESTART_WAIT_MS / 1000} s after its restart. Check its screen; connect again by hand.`);
        await sleep(1500);
      }
    }
  }

  await sleep(1000);
  if (t.setBaud) await t.setBaud(P.timing.cable_baud);
  const end = performance.now() + RESTART_WAIT_MS;
  for (;;) {
    held();
    const probe = new Link(t);
    try {
      await probe.open();
      const h = await probe.hello();
      probe.close();
      if (h.layouts && h.layouts.chip !== h.layouts.firmware) throw new Error(`The radio restarted with its data in layout ${h.layouts.chip}: open Finish the update.`);
      return t;
    } catch (e) {
      probe.close();
      if (!(e instanceof TimeoutError)) throw e;
      if (performance.now() > end) throw new Error(`The radio didn't answer in ${RESTART_WAIT_MS / 1000} s after its restart. Check its screen; connect again by hand.`);
    }
  }
}
