//! Bluetooth / wireless OTA image preparation and request builders for the RT-950 Pro
//! (`ferrite_core::ota`, `msg::OTA = 0x65`).
//!
//! Unpacks a checked `.btf` file, pads the raw MCU image to a 2 KB page multiple (`MCU_PAGE`),
//! compresses it with RFC 1951 `deflate-raw` (level 9), checks it against the radio's exact
//! `ferrite_core::ota` staging limits and first-page invariants, and builds every `msg::OTA`
//! payload (`BEGIN`, `SECTOR_CRC`, `CHUNK`, `COMMIT`, `APPLY`, `ABORT`).

use crate::firmware;
use ferrite_core::ota::{
    check_first_page, Meta, CHUNK_MAX, FLAG_ACK, MCU_APP_MAX, MCU_PAGE, OP_ABORT, OP_APPLY, OP_BEGIN, OP_CHUNK,
    OP_COMMIT, OP_SECTOR_CRC, SECTOR, STAGE_DATA_MAX,
};
use ferrite_core::part::crc32;
use ferrite_core::sha256::sha256;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct Summary {
    pub raw_len: u32,
    pub comp_len: u32,
    pub sectors: u16,
    pub sector_size: u32,
    pub chunk_max: usize,
    pub raw_sha256: String,
    pub comp_sha256: String,
}

/// A `.btf` image unpacked, verified, and compressed for Bluetooth OTA staging.
#[derive(Debug, Clone)]
pub struct PreparedOta {
    pub meta: Meta,
    pub comp: Vec<u8>,
    pub sector_crcs: Vec<u32>,
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

impl PreparedOta {
    /// Unpacks `btf`, verifies it as a Ferrite RT-950 Pro image, compresses with `deflate-raw`,
    /// and prepares per-sector CRCs for streaming.
    pub fn from_btf(btf: &[u8]) -> Result<Self, String> {
        let (mut raw, _) = firmware::unpack(btf)?;
        let errs = firmware::check_image(&raw, firmware::FERRITE_MAX);
        if !errs.is_empty() {
            return Err(errs.join("; "));
        }
        if !raw.windows(firmware::FERRITE_MARK.len()).any(|w| w == firmware::FERRITE_MARK) {
            return Err("not a Ferrite image (missing Ferrite mark)".into());
        }
        // Pad with erased flash bytes (0xFF) to an exact 2 KB MCU flash page boundary.
        let page = MCU_PAGE as usize;
        let rem = raw.len() % page;
        if rem != 0 {
            raw.resize(raw.len() + (page - rem), 0xFF);
        }
        if raw.len() > MCU_APP_MAX as usize {
            return Err(format!("image is {} bytes, over the {} byte MCU limit", raw.len(), MCU_APP_MAX));
        }
        let raw_len = raw.len() as u32;
        check_first_page(&raw[..page], raw_len).map_err(|e| format!("first page check failed: {e}"))?;

        let comp = miniz_oxide::deflate::compress_to_vec(&raw, 9);
        if comp.len() > STAGE_DATA_MAX as usize {
            return Err(format!(
                "compressed image is {} bytes, over the {} byte SPI staging area",
                comp.len(),
                STAGE_DATA_MAX
            ));
        }
        let comp_len = comp.len() as u32;
        let raw_sha256 = sha256(&raw);
        let comp_sha256 = sha256(&comp);
        let meta = Meta { raw_len, comp_len, raw_sha256, comp_sha256 };
        if !meta.valid() {
            return Err("OTA metadata failed validation".into());
        }
        let sector_crcs = comp.chunks(SECTOR as usize).map(|s| crc32(0, s)).collect();
        Ok(Self { meta, comp, sector_crcs })
    }

    pub fn summary(&self) -> Summary {
        Summary {
            raw_len: self.meta.raw_len,
            comp_len: self.meta.comp_len,
            sectors: self.meta.sectors(),
            sector_size: SECTOR,
            chunk_max: CHUNK_MAX,
            raw_sha256: hex(&self.meta.raw_sha256),
            comp_sha256: hex(&self.meta.comp_sha256),
        }
    }

    pub fn sectors(&self) -> u16 {
        self.meta.sectors()
    }

    pub fn chunks_in(&self, sector: u16) -> u8 {
        self.meta.sector_len(sector).map_or(0, |n| n.div_ceil(CHUNK_MAX) as u8)
    }

    pub fn sector_crc(&self, sector: u16) -> Option<u32> {
        self.sector_crcs.get(sector as usize).copied()
    }

    pub fn begin_payload(&self) -> Vec<u8> {
        let mut p = Vec::with_capacity(73);
        p.push(OP_BEGIN);
        p.extend_from_slice(&self.meta.raw_len.to_le_bytes());
        p.extend_from_slice(&self.meta.comp_len.to_le_bytes());
        p.extend_from_slice(&self.meta.raw_sha256);
        p.extend_from_slice(&self.meta.comp_sha256);
        p
    }

    pub fn sector_crc_payload(sector: u16) -> Vec<u8> {
        let mut p = Vec::with_capacity(3);
        p.push(OP_SECTOR_CRC);
        p.extend_from_slice(&sector.to_le_bytes());
        p
    }

    pub fn chunk_payload(&self, sector: u16, chunk: u8, ack: bool) -> Option<Vec<u8>> {
        let slen = self.meta.sector_len(sector)?;
        let soff = sector as usize * SECTOR as usize;
        let coff = chunk as usize * CHUNK_MAX;
        if coff >= slen {
            return None;
        }
        let end = (coff + CHUNK_MAX).min(slen);
        let data = &self.comp[soff + coff..soff + end];
        let mut p = Vec::with_capacity(5 + data.len());
        p.push(OP_CHUNK);
        p.extend_from_slice(&sector.to_le_bytes());
        p.push(chunk);
        p.push(if ack { FLAG_ACK } else { 0 });
        p.extend_from_slice(data);
        Some(p)
    }

    pub fn commit_payload(&self, sector: u16) -> Option<Vec<u8>> {
        let crc = self.sector_crc(sector)?;
        let mut p = Vec::with_capacity(7);
        p.push(OP_COMMIT);
        p.extend_from_slice(&sector.to_le_bytes());
        p.extend_from_slice(&crc.to_le_bytes());
        Some(p)
    }

    pub fn apply_payload() -> Vec<u8> {
        vec![OP_APPLY]
    }

    pub fn abort_payload() -> Vec<u8> {
        vec![OP_ABORT]
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ferrite_core::inflate::Inflater;
    use ferrite_core::ota::{parse, Req, MCU_APP_BASE, MODEL_OFF, MODEL_OFF_BOOT, MODEL_TAG};

    fn fake_ferrite_btf(raw_size: usize) -> Vec<u8> {
        let mut img = vec![0xAAu8; raw_size];
        img[0..4].copy_from_slice(&0x2001_8000u32.to_le_bytes());
        img[4..8].copy_from_slice(&(MCU_APP_BASE + 0x801).to_le_bytes());
        img[MODEL_OFF..MODEL_OFF + 12].copy_from_slice(MODEL_TAG);
        img[MODEL_OFF_BOOT..MODEL_OFF_BOOT + 12].copy_from_slice(MODEL_TAG);
        img[0x900..0x900 + firmware::FERRITE_MARK.len()].copy_from_slice(firmware::FERRITE_MARK);
        // Mix compressible & pseudo-random data so DEFLATE exercises dynamic Huffman + LZ77.
        let mut x = 0x1234_5678u32;
        for (i, b) in img[0xA00..].iter_mut().enumerate() {
            if (i / 128) % 3 == 0 {
                *b = (i & 0xFF) as u8;
            } else {
                x = x.wrapping_mul(1664525).wrapping_add(1013904223);
                *b = (x >> 24) as u8;
            }
        }
        firmware::pack(&img)
    }

    #[test]
    fn prepare_and_firmware_inflate_roundtrip() {
        let btf = fake_ferrite_btf(17 * 1024); // odd KB count -> pads to 18 KB (9 × 2 KB pages)
        let ota = PreparedOta::from_btf(&btf).unwrap();
        assert_eq!(ota.meta.raw_len, 18 * 1024);
        assert!(ota.meta.comp_len < ota.meta.raw_len);
        assert_eq!(ota.sectors() as usize, ota.sector_crcs.len());

        // Verify BEGIN parses identically with ferrite_core::ota::parse.
        let bp = ota.begin_payload();
        assert_eq!(parse(&bp), Some(Req::Begin(ota.meta)));

        // Reassemble compressed stream from CHUNK payloads and verify every COMMIT CRC.
        let mut reassembled = Vec::new();
        for s in 0..ota.sectors() {
            let mut sbuf = Vec::new();
            let nc = ota.chunks_in(s);
            let mut mask = 0u32;
            for c in 0..nc {
                let cp = ota.chunk_payload(s, c, c + 1 == nc).unwrap();
                match parse(&cp) {
                    Some(Req::Chunk { sector, chunk, flags, data }) => {
                        assert_eq!(sector, s);
                        assert_eq!(chunk, c);
                        assert_eq!(flags, if c + 1 == nc { FLAG_ACK } else { 0 });
                        sbuf.extend_from_slice(data);
                        mask |= 1u32 << c;
                    }
                    other => panic!("unexpected parse: {other:?}"),
                }
            }
            assert_eq!(Some(mask), ota.meta.expected_chunk_mask(s));
            let cmp = ota.commit_payload(s).unwrap();
            assert_eq!(parse(&cmp), Some(Req::Commit { sector: s, crc: crc32(0, &sbuf) }));
            reassembled.extend_from_slice(&sbuf);
        }
        assert_eq!(reassembled, ota.comp);
        assert_eq!(sha256(&reassembled), ota.meta.comp_sha256);

        // Inflate with firmware's exact no_std Inflater and verify raw SHA-256 + first page!
        let mut inf = Inflater::new();
        let mut pos = 0usize;
        let mut out = Vec::new();
        let got = inf.inflate(
            &mut || {
                let b = reassembled.get(pos).copied();
                if b.is_some() {
                    pos += 1;
                }
                b
            },
            &mut |b| {
                out.push(b);
                true
            },
        );
        assert_eq!(got, Some(ota.meta.raw_len));
        assert_eq!(sha256(&out), ota.meta.raw_sha256);
        assert_eq!(check_first_page(&out[..MCU_PAGE as usize], ota.meta.raw_len), Ok(()));
        assert_eq!(parse(&PreparedOta::apply_payload()), Some(Req::Apply));
        assert_eq!(parse(&PreparedOta::abort_payload()), Some(Req::Abort));
    }

    #[test]
    fn real_built_btf_when_present() {
        let p = std::path::Path::new("../../ferrite/target/ferrite-tx.btf");
        if !p.exists() {
            return;
        }
        let btf = std::fs::read(p).unwrap();
        let ota = PreparedOta::from_btf(&btf).unwrap();
        assert!(ota.meta.comp_len <= STAGE_DATA_MAX);
        // Full firmware-side no_std inflate + SHA-256 + first page verification!
        let mut inf = Inflater::new();
        let mut pos = 0usize;
        let mut out = Vec::with_capacity(ota.meta.raw_len as usize);
        let got = inf.inflate(
            &mut || {
                let b = ota.comp.get(pos).copied();
                if b.is_some() {
                    pos += 1;
                }
                b
            },
            &mut |b| {
                out.push(b);
                true
            },
        );
        assert_eq!(got, Some(ota.meta.raw_len));
        assert_eq!(sha256(&out), ota.meta.raw_sha256);
        assert_eq!(check_first_page(&out[..MCU_PAGE as usize], ota.meta.raw_len), Ok(()));
    }
}
