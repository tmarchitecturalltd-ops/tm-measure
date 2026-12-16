/**
 * lib/readPdfPages.ts
 *
 * A PDF's pages, as the geometry measure-core works in.
 *
 * The first attempt read the file's streams by hand: find `stream`,
 * inflate, parse. It worked on the simple parts and then quietly
 * failed on the real thing -- of thirteen streams in a client's file
 * it found four, and all four were fonts. The page content lives
 * behind cross-reference tables and object streams, and following
 * those correctly is a PDF library, not a helper.
 *
 * So pdf.js does the reading and measure-core does the thinking. We
 * ask for the operator list rather than a rendered page: the walls
 * are in the operators, and rendering them to pixels only to look
 * for lines again would be the long way round.
 *
 * Browser only -- it is loaded by the import page on demand, so the
 * library is not in the bundle every customer downloads.
 */

import type { PdfPage, PdfPt } from "@tm-designs/measure-core";

type Matrix = [number, number, number, number, number, number];

const apply = (m: Matrix, x: number, y: number): PdfPt => ({
  x: m[0] * x + m[2] * y + m[4],
  y: m[1] * x + m[3] * y + m[5],
});

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Every page of the file, as lines, text and closed paths. */
export async function readPdfPages(bytes: Uint8Array): Promise<PdfPage[]> {
  const pdfjs = await import("pdfjs-dist");
  /*
   * The worker, bundled rather than named.
   *
   * pdf.js refuses to start without one -- setting workerSrc to an
   * empty string does not mean "no worker", it means "no worker
   * configured", and the page stops with exactly that message.
   * Handing it a Worker built from the package's own file lets the
   * bundler emit the asset and keeps it in step with the library
   * version automatically, which a hand-copied URL would not.
   */
  const g = pdfjs as unknown as {
    GlobalWorkerOptions: { workerPort: Worker | null; workerSrc: string };
  };
  if (!g.GlobalWorkerOptions.workerPort) {
    g.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" },
    );
  }

  const doc = await pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
  } as never).promise;

  const OPS = (pdfjs as unknown as { OPS: Record<string, number> }).OPS;
  const out: PdfPage[] = [];

  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const ops = await page.getOperatorList();

    const lines: PdfPage["lines"] = [];
    const paths: PdfPt[][] = [];
    const texts: PdfPage["texts"] = [];

    let ctm: Matrix = [1, 0, 0, 1, 0, 0];
    const stack: Matrix[] = [];
    let cur: PdfPt | null = null;
    let start: PdfPt | null = null;
    let sub: PdfPt[] = [];

    const closeSub = () => {
      if (sub.length >= 3) paths.push(sub);
      sub = [];
    };

    /* How many pictures the sheet paints. See PdfPage.images:
     * a drawing exported as tiled JPEGs has no linework to find,
     * and without this the refusal blames the geometry. */
    let images = 0;
    for (let i = 0; i < ops.fnArray.length; i += 1) {
      const fn = ops.fnArray[i];
      if (
        fn === OPS.paintImageXObject ||
        fn === OPS.paintInlineImageXObject ||
        fn === OPS.paintImageMaskXObject ||
        fn === OPS.paintJpegXObject
      ) {
        images += 1;
      }
      const args = ops.argsArray[i] as unknown[];

      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
      else if (fn === OPS.transform) {
        ctm = multiply(ctm, args as unknown as Matrix);
      } else if (fn === OPS.constructPath) {
        /*
         * pdf.js hands the whole path over at once: a list of
         * operators and one flat array of numbers they consume.
         * Walking them here is the same work the content-stream
         * parser did, minus every way a PDF can hide its content.
         */
        const subOps = args[0] as number[];
        const coords = args[1] as number[];
        let c = 0;
        for (const op of subOps) {
          if (op === OPS.moveTo) {
            closeSub();
            cur = apply(ctm, coords[c], coords[c + 1]);
            start = cur;
            sub = [cur];
            c += 2;
          } else if (op === OPS.lineTo) {
            const p = apply(ctm, coords[c], coords[c + 1]);
            if (cur) lines.push({ a: cur, b: p });
            cur = p;
            sub.push(p);
            c += 2;
          } else if (op === OPS.curveTo) {
            const p = apply(ctm, coords[c + 4], coords[c + 5]);
            if (cur) lines.push({ a: cur, b: p });
            cur = p;
            sub.push(p);
            c += 6;
          } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
            const p = apply(ctm, coords[c + 2], coords[c + 3]);
            if (cur) lines.push({ a: cur, b: p });
            cur = p;
            sub.push(p);
            c += 4;
          } else if (op === OPS.closePath) {
            if (cur && start) lines.push({ a: cur, b: start });
            closeSub();
            cur = start;
          } else if (op === OPS.rectangle) {
            const [x, y, w, h] = coords.slice(c, c + 4);
            const q = [
              apply(ctm, x, y),
              apply(ctm, x + w, y),
              apply(ctm, x + w, y + h),
              apply(ctm, x, y + h),
            ];
            lines.push(
              { a: q[0], b: q[1] },
              { a: q[1], b: q[2] },
              { a: q[2], b: q[3] },
              { a: q[3], b: q[0] },
            );
            paths.push(q);
            cur = q[0];
            start = q[0];
            c += 4;
          }
        }
        closeSub();
      }
    }

    // Text comes from the text layer rather than the operator list:
    // it arrives already decoded and positioned, which is exactly
    // what the scale-from-dimensions step needs.
    const content = await page.getTextContent();
    for (const item of content.items as { str?: string; transform?: number[] }[]) {
      if (!item.str || !item.transform) continue;
      texts.push({
        at: { x: item.transform[4], y: item.transform[5] },
        value: item.str,
      });
    }

    out.push({ lines, texts, paths, images });
  }

  return out;
}

/**
 * A page rendered as a picture, for the drawings that have no lines.
 *
 * A scan, a phone photo and a CAD export that flattened its
 * linework are all the same thing to a converter: pixels. There
 * is no geometry to recover and no tracer will invent it. What
 * can still be saved is the slow part of working from one, which
 * is getting the image out of the PDF at a usable resolution and
 * knowing how big it should be on the model -- after that, CAD's
 * own underlay tools do the job properly.
 *
 * Rendered at 300 dpi rather than the 150-ish most scans carry,
 * because an underlay you have to squint at costs more time than
 * the file size saves.
 */
export async function renderPdfPagePng(
  bytes: Uint8Array,
  pageNumber = 1,
  dpi = 300,
): Promise<{ dataUrl: string; widthPx: number; heightPx: number; widthPt: number; heightPt: number } | null> {
  const pdfjs = await import("pdfjs-dist");
  const g = pdfjs as unknown as {
    GlobalWorkerOptions: { workerPort: Worker | null; workerSrc: string };
  };
  if (!g.GlobalWorkerOptions.workerPort) {
    g.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" },
    );
  }
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false } as never).promise;
  if (pageNumber < 1 || pageNumber > doc.numPages) return null;
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  /*
   * Ask for the dpi, settle for what the browser will allocate.
   *
   * Canvas has a hard ceiling -- around 16k on a side and a total
   * area limit well below that on mobile Safari -- and asking for
   * more does not throw, it hands back a canvas that silently
   * refuses to draw. An A1 sheet at 300 dpi is 7000 by 10000,
   * which is inside the limit on a desktop and outside it on a
   * phone, so the dpi is reduced to fit rather than gambled on.
   */
  const MAX_SIDE = 6000;
  const want = dpi / 72;
  const scale = Math.min(
    want,
    MAX_SIDE / base.width,
    MAX_SIDE / base.height,
  );
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  /* White behind it: a PDF page is transparent, and a transparent
   * PNG underlaid in CAD on a dark background is unreadable. */
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport } as never).promise;
  return {
    dataUrl: canvas.toDataURL("image/png"),
    widthPx: canvas.width,
    heightPx: canvas.height,
    widthPt: base.width,
    heightPt: base.height,
  };
}
