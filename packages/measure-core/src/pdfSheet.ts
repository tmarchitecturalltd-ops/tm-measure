/**
 * A drawing as a PDF, built out of lines and nothing else.
 *
 * ── Why this is written by hand and not by a library ──────────────
 *
 * A PDF of a drawing needs three things: a page of a known size,
 * geometry scaled onto it, and line weights that survive printing.
 * It does not need a font, because the labels on these drawings
 * are already strokes — that decision was made for a different
 * reason and it pays again here, since font embedding is most of
 * what makes PDF generation a library problem rather than a
 * hundred lines of arithmetic.
 *
 * What is left is a content stream of moveto, lineto and stroke,
 * and a cross-reference table of byte offsets. Doing it here keeps
 * the pack self-contained, which matters because this runs in a
 * browser tab with no server to call.
 *
 * ── What a PDF is for here ────────────────────────────────────────
 *
 * The DXF is for Charlie, to open and work on. The PDF is for
 * everyone else: the client, the planning portal, the printer. It
 * is the one that has to come out the right size on paper, so the
 * page is a real paper size and the drawing is scaled to fit it
 * with a margin, rather than being whatever shape the geometry
 * happened to be.
 */

import { parseDxf } from "./dxfPreview.ts";
import { strokeText } from "./strokeFont.ts";

/** Millimetres to PDF points, which are 1/72 inch. */
const PT = 72 / 25.4;

export const PDF_PAPER_MM: Record<string, [number, number]> = {
  A4: [297, 210],
  A3: [420, 297],
  A2: [594, 420],
  A1: [841, 594],
  A0: [1189, 841],
};

export type PdfOptions = {
  /** Landscape by default; a portrait drawing turns the page. */
  paper?: keyof typeof PDF_PAPER_MM | "A4" | "A3" | "A2" | "A1" | "A0";
  /** Millimetres of white round the drawing. */
  marginMm?: number;
  /** Shown in the PDF's own metadata, not on the page. */
  title?: string;
};

/** The ink a layer plots with, matching the DXF's own table. */
function penFor(layer: string): { width: number; rgb: [number, number, number] } {
  // Lineweights in millimetres, as the layer tables carry them.
  const mm =
    /-WALL|A-WALL/.test(layer) && !/-DEMO/.test(layer)
      ? 0.5
      : /-ROOF|-GLAZ|-DOOR|-STRS|-SERV|-DEMO/.test(layer)
        ? 0.25
        : 0.13;
  const rgb: [number, number, number] = /-DIMS/.test(layer)
    ? [0.12, 0.43, 0.25]
    : /-ANNO-TEXT|-NOTES|-WALL-NEW/.test(layer)
      ? [0.69, 0, 0.13]
      : [0.07, 0.07, 0.07];
  return { width: mm * PT, rgb };
}

const num = (v: number) => (Math.round(v * 100) / 100).toString();

/**
 * One drawing, scaled onto a page.
 *
 * Returns the content stream and the page size, so a caller can
 * put several of them in one file.
 */
function pageFor(
  dxf: string,
  opts: PdfOptions,
): { stream: string; widthPt: number; heightPt: number } {
  const parsed = parseDxf(dxf);
  const bounds = parsed.bounds;

  /*
   * ── The labels are strokes here too ────────────────────────
   *
   * A DXF keeps text as TEXT entities with a height and an
   * insertion point; it is the renderer that decides what the
   * letters look like. The SVG writer turns them into strokes
   * so the drawing does not depend on the receiving end having
   * a font — and the first version of this file drew only the
   * LINE entities, so every page came out with the building on
   * it and not one word. The same conversion, for the same
   * reason: no font to embed, nothing to substitute.
   */
  const lines = [...parsed.lines];
  for (const t of parsed.texts) {
    if (!t.value.trim()) continue;
    for (const seg of strokeText(t.value, t.x, t.y, t.h)) {
      for (let i = 0; i + 1 < seg.points.length; i += 1) {
        lines.push({
          layer: t.layer,
          x1: seg.points[i][0],
          y1: seg.points[i][1],
          x2: seg.points[i + 1][0],
          y2: seg.points[i + 1][1],
        });
      }
    }
  }
  const paper = PDF_PAPER_MM[opts.paper ?? "A3"] ?? PDF_PAPER_MM.A3;
  const margin = (opts.marginMm ?? 12) * PT;

  /*
   * The page turns to suit the drawing.
   *
   * A four-view elevation sheet is taller than it is wide, and
   * printing it on a landscape page wastes half the paper and
   * halves the scale. Which way up the paper goes is a property
   * of the drawing, not a setting.
   */
  const contentW = bounds ? bounds.maxX - bounds.minX : 1;
  const contentH = bounds ? bounds.maxY - bounds.minY : 1;
  const portrait = contentH > contentW;
  const widthPt = (portrait ? paper[1] : paper[0]) * PT;
  const heightPt = (portrait ? paper[0] : paper[1]) * PT;

  if (!bounds || !lines.length) {
    return { stream: "", widthPt, heightPt };
  }

  const scale = Math.min(
    (widthPt - margin * 2) / contentW,
    (heightPt - margin * 2) / contentH,
  );
  // Centred, with the drawing's own origin taken out.
  const dx = (widthPt - contentW * scale) / 2 - bounds.minX * scale;
  const dy = (heightPt - contentH * scale) / 2 - bounds.minY * scale;

  /*
   * Grouped by layer, because every change of pen is three
   * operators in the stream and a drawing has thousands of
   * lines. Sorting them once makes the file a third smaller.
   */
  const byLayer = new Map<string, typeof lines>();
  for (const l of lines) {
    const list = byLayer.get(l.layer) ?? [];
    list.push(l);
    byLayer.set(l.layer, list);
  }

  const out: string[] = ["1 J", "1 j"]; // round caps and joins
  for (const [layer, ls] of byLayer) {
    const pen = penFor(layer);
    out.push(
      `${num(pen.width)} w`,
      `${num(pen.rgb[0])} ${num(pen.rgb[1])} ${num(pen.rgb[2])} RG`,
    );
    for (const l of ls) {
      out.push(
        `${num(l.x1 * scale + dx)} ${num(l.y1 * scale + dy)} m ` +
          `${num(l.x2 * scale + dx)} ${num(l.y2 * scale + dy)} l`,
      );
    }
    out.push("S");
  }
  return { stream: out.join("\n"), widthPt, heightPt };
}

/**
 * A PDF of one or more drawings, one to a page.
 *
 * ── The cross-reference table ─────────────────────────────────────
 *
 * A PDF ends with the byte offset of every object in it, so the
 * file has to be assembled before the table can be written. That
 * is the only awkward part: everything is built as strings, their
 * lengths are added up in order, and the table is written last.
 * Getting an offset wrong produces a file that opens in some
 * readers and not others, which is why the offsets are counted
 * from the same buffer that is returned rather than recomputed.
 */
export function dxfToPdf(dxfs: string[], opts: PdfOptions = {}): string {
  const pages = dxfs.map((d) => pageFor(d, opts));
  if (!pages.length) pages.push({ stream: "", widthPt: 842, heightPt: 595 });

  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length; // object numbers are 1-based
  };

  // 1 catalog, 2 pages, then a page and a stream for each drawing.
  const catalogNo = add("<< /Type /Catalog /Pages 2 0 R >>");
  const pagesNo = add(""); // filled in once the kids are known
  const kids: number[] = [];

  for (const p of pages) {
    const streamNo = add(
      `<< /Length ${p.stream.length} >>\nstream\n${p.stream}\nendstream`,
    );
    const pageNo = add(
      `<< /Type /Page /Parent ${pagesNo} 0 R ` +
        `/MediaBox [0 0 ${num(p.widthPt)} ${num(p.heightPt)}] ` +
        `/Contents ${streamNo} 0 R /Resources << >> >>`,
    );
    kids.push(pageNo);
  }
  objects[pagesNo - 1] =
    `<< /Type /Pages /Count ${kids.length} /Kids [${kids
      .map((k) => `${k} 0 R`)
      .join(" ")}] >>`;

  const infoNo = add(
    `<< /Title (${(opts.title ?? "Drawing").replace(/[()\\]/g, "")}) ` +
      `/Producer (TM Architectural Designs) >>`,
  );

  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((obj, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });

  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += "0000000000 65535 f \n";
  for (const off of offsets) {
    body += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  body +=
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogNo} 0 R ` +
    `/Info ${infoNo} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return body;
}

/** The paper a drawing will come out on, for a label. */
export function pdfPageLabel(dxf: string, opts: PdfOptions = {}): string {
  const { bounds } = parseDxf(dxf);
  const paper = opts.paper ?? "A3";
  if (!bounds) return `${paper} landscape`;
  return bounds.maxY - bounds.minY > bounds.maxX - bounds.minX
    ? `${paper} portrait`
    : `${paper} landscape`;
}
