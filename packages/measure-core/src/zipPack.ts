/**
 * A pack as one file, written without a library.
 *
 * ── Why a zip and why by hand ─────────────────────────────────────
 *
 * Nineteen files is not something anyone emails. A planning portal
 * wants one upload and a client wants one attachment, so the pack
 * has to collapse into a single thing — and the single thing has
 * to be openable by whoever receives it, which means a real zip
 * rather than a tarball or a concatenation.
 *
 * A zip of stored (uncompressed) entries is three structures: a
 * local header before each file, a central directory listing them
 * again at the end, and a record saying where that directory
 * starts. Deflate would halve the size and is where the real
 * complexity lives; stored entries cost nothing but bytes, and
 * these are drawings a few hundred kilobytes each going out by
 * email once. Not worth a dependency that has to be kept current
 * for the life of the product.
 *
 * ── Text and bytes ────────────────────────────────────────────────
 *
 * DXF, SVG and the report are text and go in as UTF-8. The PDF is
 * a string built one byte at a time, so it goes in as latin1 —
 * encoding it as UTF-8 would turn every byte over 127 into two and
 * produce a file that is not a PDF any more.
 */

export type ZipEntry = {
  name: string;
  body: string;
  /** True for a string whose characters are already bytes. */
  binary?: boolean;
};

/** The table-driven CRC-32 a zip's directory records for each entry. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/*
 * UTF-8 by hand, because TextEncoder is not everywhere.
 *
 * The pack now has to be built where no browser is: on a timer,
 * with nobody's tab open. Apps Script's runtime has Uint8Array and
 * no TextEncoder, and the whole of the rest of this package is
 * plain arithmetic on numbers and strings. One standard API was
 * the only thing tying the generator to a browser, and it encodes
 * UTF-8, which is fifteen lines.
 *
 * Surrogate pairs are joined before encoding so a four-byte
 * character is one code point and not two halves of one, which is
 * how a filename with an emoji in it would otherwise corrupt the
 * central directory.
 */
function utf8(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        c = (c - 0xd800) * 0x400 + (next - 0xdc00) + 0x10000;
        i += 1;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c < 0x10000)
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    else
      out.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 0x3f),
        0x80 | ((c >> 6) & 0x3f),
        0x80 | (c & 0x3f),
      );
  }
  return new Uint8Array(out);
}

function toBytes(entry: ZipEntry): Uint8Array {
  if (entry.binary) {
    const out = new Uint8Array(entry.body.length);
    for (let i = 0; i < entry.body.length; i += 1) {
      out[i] = entry.body.charCodeAt(i) & 0xff;
    }
    return out;
  }
  return utf8(entry.body);
}

/**
 * The entries as a zip, ready to hand to a Blob or write to disk.
 *
 * Timestamps are left at zero rather than set to now: a pack
 * regenerated from the same brief should be the same bytes, and a
 * clock in the archive is the one thing that would stop it being
 * so. The modification date a recipient sees is the one their own
 * filesystem gives it, which is the date they received it, and
 * that is more use than the second it was produced.
 */
export function makeZip(entries: ZipEntry[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  const u16 = (v: number) => new Uint8Array([v & 0xff, (v >> 8) & 0xff]);
  const u32 = (v: number) =>
    new Uint8Array([v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff]);
  const join = (parts: Uint8Array[]) => {
    const size = parts.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(size);
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  };

  for (const entry of entries) {
    const name = utf8(entry.name);
    const body = toBytes(entry);
    const crc = crc32(body);

    const local = join([
      u32(0x04034b50),
      u16(20), // version needed
      u16(0), // flags
      u16(0), // stored, not deflated
      u16(0), // time
      u16(0), // date
      u32(crc),
      u32(body.length),
      u32(body.length),
      u16(name.length),
      u16(0),
      name,
      body,
    ]);
    chunks.push(local);

    central.push(
      join([
        u32(0x02014b50),
        u16(20), // version made by
        u16(20), // version needed
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(crc),
        u32(body.length),
        u32(body.length),
        u16(name.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        name,
      ]),
    );
    offset += local.length;
  }

  const directory = join(central);
  const end = join([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(directory.length),
    u32(offset),
    u16(0),
  ]);

  return join([...chunks, directory, end]);
}

/** A pack's files as a zip, with the PDF treated as bytes. */
export function packZip(
  files: { name: string; kind: string; body: string }[],
): Uint8Array {
  return makeZip(
    files.map((f) => ({
      name: f.name,
      body: f.body,
      binary: f.kind === "pdf",
    })),
  );
}
