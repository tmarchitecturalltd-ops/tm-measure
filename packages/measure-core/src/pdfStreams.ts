/**
 * Getting the content streams out of a PDF, without a PDF library.
 *
 * pdfPlan.ts reads a page once it has the text of that page's content
 * stream. Getting there normally means pdf.js -- a megabyte of
 * JavaScript to render pages we are not going to look at, when all we
 * want is the drawing operators.
 *
 * A PDF is a sequence of objects, and a content stream is one of them:
 * a dictionary, the word `stream`, the bytes, then `endstream`. Nearly
 * always those bytes are Flate-compressed, which every browser can
 * undo with DecompressionStream and node with zlib. That is the whole
 * trick.
 *
 * ── What this skips ──────────────────────────────────────────────
 *
 * It does not follow the cross-reference table, so it cannot tell you
 * which stream is page 3. Streams come back in file order, which is
 * usually page order, and the caller shows the user what was found
 * and lets them pick. It does not handle encrypted PDFs, object
 * streams holding the page tree, or filters other than Flate -- those
 * come back as the empty string rather than as an error, because one
 * unreadable stream should not lose the other eight.
 */

const DEC = new TextDecoder("latin1");

function indexOfBytes(hay: Uint8Array, needle: string, from: number): number {
  const n = needle.length;
  outer: for (let i = from; i <= hay.length - n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (hay[i + j] !== needle.charCodeAt(j)) continue outer;
    }
    return i;
  }
  return -1;
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  const g = globalThis as unknown as {
    DecompressionStream?: new (f: string) => {
      readable: ReadableStream<Uint8Array>;
      writable: WritableStream<Uint8Array>;
    };
  };
  if (!g.DecompressionStream) return null;
  for (const format of ["deflate", "deflate-raw"]) {
    try {
      const ds = new g.DecompressionStream(format);
      const writer = ds.writable.getWriter();
      void writer.write(bytes);
      void writer.close();
      const chunks: Uint8Array[] = [];
      const reader = ds.readable.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      const total = chunks.reduce((s, c) => s + c.length, 0);
      const out = new Uint8Array(total);
      let at = 0;
      for (const c of chunks) {
        out.set(c, at);
        at += c.length;
      }
      if (out.length) return out;
    } catch {
      // Wrong format for this stream; try the next, then give up.
    }
  }
  return null;
}

/** True when a decompressed stream looks like page drawing operators. */
function looksLikeContent(text: string): boolean {
  // A drawing has path operators. A font or an ICC profile does not.
  const ops = (text.match(/(?:^|\s)(?:re|m|l|c|cm|BT)(?=\s)/g) ?? []).length;
  return ops > 20;
}

/**
 * Every content stream in the file, decompressed, in file order.
 *
 * Streams that are not page content -- fonts, colour profiles,
 * metadata -- are dropped by looksLikeContent, which is what makes
 * the result usable as "the pages" without reading the page tree.
 */
export async function extractContentStreams(
  data: ArrayBuffer | Uint8Array,
): Promise<string[]> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const out: string[] = [];

  let at = 0;
  for (;;) {
    const s = indexOfBytes(bytes, "stream", at);
    if (s < 0) break;
    // Skip the EOL after the keyword: \r\n or \n.
    let start = s + 6;
    if (bytes[start] === 13) start += 1;
    if (bytes[start] === 10) start += 1;
    const e = indexOfBytes(bytes, "endstream", start);
    if (e < 0) break;
    at = e + 9;

    const raw = bytes.subarray(start, e);
    // The dictionary just before tells us whether it is compressed,
    // but reading it is more work than simply trying both.
    const head = DEC.decode(raw.subarray(0, Math.min(raw.length, 24)));
    let text = "";
    if (/^[\s\S]{0,4}[\x08\x78]/.test(head) || raw[0] === 0x78) {
      const inflated = await inflate(raw);
      if (inflated) text = DEC.decode(inflated);
    }
    if (!text) {
      const plain = DEC.decode(raw);
      if (looksLikeContent(plain)) text = plain;
      else {
        const inflated = await inflate(raw);
        if (inflated) text = DEC.decode(inflated);
      }
    }
    if (text && looksLikeContent(text)) out.push(text);
  }

  return out;
}
