// The SPI parts of an update file, `.ffw` (ferrite decision 335, UPD-21): once the new firmware runs, its parts go
// over raw writes (cable or Bluetooth; LINK-59 – LINK-62) as the core plans them (core/src/ffw.rs `write_plan`):
// unchanged parts and unchanged 4 KB sectors (`same`) are left alone unless `all` is set; changed sectors are erased
// and programmed, read back by CRC; then the layout stamp, on which the radio restarts. Console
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
 * Writes `ffw`'s parts over `link` (cable or Bluetooth, open, past HELLO), skipping unchanged parts/sectors unless
 * `all` is set, then waits for the radio to come back on `t` (reopening Bluetooth GATT if needed, notifying
 * `onReopen`). `held` throws when the connection went away. Resolves to the number of 4 KB sectors written.
 */
export async function writeParts(
  t: Transport,
  link: Link,
  ffw: FfwFile,
  progress: PartsProgress,
  held: () => void,
  opts: {
    atStamp?: "reconnect" | "return";
    all?: boolean;
    onReopen?: (next: Transport) => void;
    skipStampIfUnchanged?: boolean;
    bleFast?: boolean;
  } = {},
): Promise<number> {
  const n = ffw.len();
  const isBle = t.kind === "bluetooth";
  let skip = false; // this sector already holds its bytes
  let written = 0;
  let stamped = false;

  if (isBle && opts.bleFast) t.setPace?.(0);
  try {
    for (let i = 0; i < n; i++) {
      held();
      const kind = ffw.kind(i);
      if (kind === "stamp") {
        if (written === 0 && opts.skipStampIfUnchanged) {
          debugLog("parts: all SPI parts already up to date, skipping stamp reboot");
          progress("All SPI parts are already up to date.", n, n);
          return 0;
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

      // Fast whole-part CRC check when not reloading all: skips unchanged multi-sector parts in one round-trip.
      if (!opts.all && kind === "part") {
        const region = ffw.region(i);
        const label = region.replace(/^spi\//, "");
        let partEnd = i;
        while (partEnd + 1 < n && ffw.kind(partEnd) !== "crc" && ffw.kind(partEnd + 1) !== "stamp" && ffw.region(partEnd + 1) === region) {
          partEnd++;
        }
        if (ffw.kind(partEnd) === "crc" && ffw.expect(partEnd) >= 0) {
          progress(`Checking ${label}…`, i, n);
          try {
            const rest = await link.data(ffw.msg(partEnd), ffw.payload(partEnd), 15_000);
            if (u32le(rest, 0) === (ffw.expect(partEnd) >>> 0)) {
              debugLog(`parts: ${label} matched whole-part CRC, skipped`);
              progress(`${label} up to date`, partEnd + 1, n);
              i = partEnd;
              skip = false;
              continue;
            }
          } catch (e) {
            if (!(e instanceof RadioError)) throw e;
          }
        }
      }

      if (skip && (kind === "erase" || kind === "program")) continue;
      if (kind === "part") {
        // UPD-16.2: tells the radio's Updating page which part this is; a firmware before it says bad argument
        try {
          await link.data(ffw.msg(i), ffw.payload(i));
        } catch (e) {
          if (!(e instanceof RadioError)) throw e;
        }
        continue;
      }
      const label = ffw.region(i).replace(/^spi\//, "");
      progress(kind === "same" ? `Checking ${label}…` : kind === "crc" ? `Verifying ${label}…` : `Writing ${label}`, i, n);
      const rest = await link.data(ffw.msg(i), ffw.payload(i), kind === "crc" ? 15_000 : 5000);
      const want = ffw.expect(i);
      if (want >= 0) {
        const got = u32le(rest, 0);
        if (kind === "same") {
          skip = !opts.all && got === want >>> 0;
          if (!skip) written++;
          continue;
        }
        if (got !== want >>> 0)
          throw new Error(`${ffw.region(i)} read back differently: write the parts again (the firmware works without them meanwhile).`);
      }
    }
  } finally {
    if (isBle) t.setPace?.(null);
  }

  // The RM-08 switches off at the stamp's restart (a reset drops its power hold, UPD-31.3): its caller asks the owner
  // to switch it on and finds it again on USB.
  if (opts.atStamp === "return" || !stamped) {
    if (opts.atStamp === "return") link.close();
    return written;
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
        return written;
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
      return written;
    } catch (e) {
      probe.close();
      if (!(e instanceof TimeoutError)) throw e;
      if (performance.now() > end) throw new Error(`The radio didn't answer in ${RESTART_WAIT_MS / 1000} s after its restart. Check its screen; connect again by hand.`);
    }
  }
}
