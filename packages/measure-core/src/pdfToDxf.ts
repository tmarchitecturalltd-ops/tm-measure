/**
 * A PDF of someone else's drawing, as an editable DXF.
 *
 * ── Why this is not the tracer ──────────────────────────────
 *
 * Everything else here generates: it reads a footprint, builds a
 * model of a building, and draws TM's own elevations from it.
 * That is the right tool when the job is to produce a drawing,
 * and the wrong one when the job is to edit somebody else's. The
 * output looks nothing like the input, and should not -- it is a
 * different drawing of the same house.
 *
 * Charlie's ask is the other thing entirely, asked six times:
 * a scheme has passed planning, Building Control detail needs
 * adding, and redrawing it from scratch is the cost. He wants
 * *that* drawing, in CAD, to edit.
 *
 * So this converts rather than interprets. Every line the PDF
 * paints comes out as a line, at the drawing's own scale, in the
 * place it was. No model, no assumptions, no opinion about what
 * any of it means -- a wall and a leader line are both just
 * lines, and that is correct here, because the person opening it
 * knows which is which and only wants to move them.
 *
 * ── What it cannot do ───────────────────────────────────────
 *
 * A rasterised PDF has no lines to convert. Scans, photographs
 * and CAD exports that flatten the linework are pictures, and no
 * converter -- this one, Scan2CAD, any of them -- can turn a
 * 150 ppi JPEG into geometry. The caller checks for that before
 * reaching here; see the images count on PdfPage.
 */

import type { PdfPage } from "./pdfPlan.ts";
import { sanitiseDxfText } from "./dxf.ts";

export type PdfDxfOptions = {
  /**
   * PDF points per metre, from calibrateScale.
   *
   * The whole conversion turns on this one number. A drawing at
   * the wrong scale is not a slightly wrong drawing; it is
   * useless, and worse than useless because it looks fine until
   * someone dimensions off it.
   */
  ptPerM: number;
  /** Keep the sheet's text as TEXT entities. */
  withText?: boolean;
  /**
   * Paper text height in millimetres, scaled up into model units.
   *
   * A PDF text run carries no height we can read, so this is a
   * convention rather than a measurement: 2.5 mm on paper is the
   * usual annotation height, which at 1:100 is 250 mm on the
   * model. Wrong text height is cosmetic and easily fixed in CAD;
   * wrong geometry is not, which is why only this one is guessed.
   */
  textHeightMm?: number;
};

export const PDF_DXF_LAYER_LINES = "PDF-LINES";
export const PDF_DXF_LAYER_TEXT = "PDF-TEXT";

function pair(code: number, value: string | number): string {
  return `${code}\n${value}`;
}

/** Trim to 3 decimals: a micron, which is below anything real. */
function n(v: number): string {
  return (Math.round(v * 1000) / 1000).toString();
}

/**
 * Every line and path on the page, in millimetres.
 *
 * PDF y runs up and so does DXF y, so unlike the generator --
 * whose own model is y-down and negates on the way out -- this
 * passes the axis straight through. Getting that wrong mirrors
 * the drawing, which is the kind of error that survives a glance.
 */
export function pdfSegmentsMm(
  page: PdfPage,
  ptPerM: number,
): { x1: number; y1: number; x2: number; y2: number }[] {
  if (!ptPerM) return [];
  const k = 1000 / ptPerM;
  const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (const l of page.lines) {
    out.push({ x1: l.a.x * k, y1: l.a.y * k, x2: l.b.x * k, y2: l.b.y * k });
  }
  /*
   * Closed subpaths come through as loops as well as lines, so
   * emitting both would double every rectangle on the sheet --
   * and a doubled line in CAD is the kind of thing you find by
   * deleting something and watching it still be there. The
   * reader already flattens each loop into its segments, so the
   * loops are skipped here.
   */
  return out;
}

/**
 * The page as a DXF: a faithful copy, not an interpretation.
 */
export function pdfToDxf(page: PdfPage, opts: PdfDxfOptions): string {
  const { ptPerM, withText = true, textHeightMm = 2.5 } = opts;
  const segs = pdfSegmentsMm(page, ptPerM);

  /*
   * Paper millimetres to model millimetres.
   *
   * 2.5 mm of paper is 2.5 x 72/25.4 points, and a point is
   * 1000/ptPerM model millimetres. At 1:100 that lands on 250 mm,
   * which is what a 2.5 mm annotation is at that scale. The first
   * version cancelled the points conversion against itself and
   * produced 88 mm -- small enough to look deliberate.
   */
  const textH = textHeightMm * (72 / 25.4) * (1000 / ptPerM);

  const out: string[] = [];
  out.push(pair(0, "SECTION"), pair(2, "HEADER"));
  // Millimetres, so CAD opens it at the right size without asking.
  out.push(pair(9, "$INSUNITS"), pair(70, 4));
  out.push(pair(0, "ENDSEC"));

  out.push(pair(0, "SECTION"), pair(2, "TABLES"));
  out.push(pair(0, "TABLE"), pair(2, "LAYER"), pair(70, 2));
  for (const [name, colour] of [
    [PDF_DXF_LAYER_LINES, 7],
    [PDF_DXF_LAYER_TEXT, 3],
  ] as [string, number][]) {
    out.push(
      pair(0, "LAYER"),
      pair(2, name),
      pair(70, 0),
      pair(62, colour),
      pair(6, "CONTINUOUS"),
    );
  }
  out.push(pair(0, "ENDTAB"), pair(0, "ENDSEC"));

  out.push(pair(0, "SECTION"), pair(2, "ENTITIES"));
  for (const s of segs) {
    /* A zero-length segment is a dot in CAD and a nuisance in a
     * selection window. The PDF has plenty: a moveTo followed by
     * a closePath on the same point, mostly. */
    if (Math.abs(s.x1 - s.x2) < 0.01 && Math.abs(s.y1 - s.y2) < 0.01) continue;
    out.push(
      pair(0, "LINE"),
      pair(8, PDF_DXF_LAYER_LINES),
      pair(10, n(s.x1)),
      pair(20, n(s.y1)),
      pair(30, 0),
      pair(11, n(s.x2)),
      pair(21, n(s.y2)),
      pair(31, 0),
    );
  }

  if (withText) {
    const k = 1000 / ptPerM;
    for (const t of page.texts) {
      const value = sanitiseDxfText(t.value).trim();
      if (!value) continue;
      out.push(
        pair(0, "TEXT"),
        pair(8, PDF_DXF_LAYER_TEXT),
        pair(10, n(t.at.x * k)),
        pair(20, n(t.at.y * k)),
        pair(30, 0),
        pair(40, n(textH)),
        pair(1, value),
      );
    }
  }
  out.push(pair(0, "ENDSEC"), pair(0, "EOF"));
  return out.join("\n") + "\n";
}
