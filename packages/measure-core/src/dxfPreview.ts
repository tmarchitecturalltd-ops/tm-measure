/**
 * A drawing you can look at before you download it.
 *
 * Charlie has BricsCAD. Nobody else here does, so the only way to
 * check a proposal was to download the DXF and open it in a viewer
 * in another tab -- which means a mistake in the geometry is found
 * two steps away from the form that caused it.
 *
 * So the same DXF the button downloads is parsed straight back and
 * drawn as an SVG. Parsing what was just generated rather than
 * drawing from the model on purpose: it checks the file, not the
 * intention. If a wall is missing from the preview it is missing
 * from the file.
 *
 * Only LINE and TEXT are handled, which is all buildProposalDxf
 * emits (it writes polygons as individual LINEs).
 */

import { strokeText, strokeTextWidth } from "./strokeFont.ts";

export type DxfLine = {
  layer: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};
export type DxfText = {
  layer: string;
  x: number;
  y: number;
  h: number;
  value: string;
};

export type DxfParsed = {
  lines: DxfLine[];
  texts: DxfText[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null;
};

/** Pull the LINE and TEXT entities out of an R12 DXF. */
export function parseDxf(dxf: string): DxfParsed {
  const rows = dxf.split(/\r?\n/);
  const lines: DxfLine[] = [];
  const texts: DxfText[] = [];

  let type = "";
  let g: Record<number, string> = {};

  const flush = () => {
    const num = (c: number) => Number(g[c] ?? NaN);
    if (type === "LINE") {
      const x1 = num(10), y1 = num(20), x2 = num(11), y2 = num(21);
      if ([x1, y1, x2, y2].every(Number.isFinite)) {
        lines.push({ layer: g[8] ?? "0", x1, y1, x2, y2 });
      }
    } else if (type === "TEXT") {
      const x = num(10), y = num(20);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        texts.push({
          layer: g[8] ?? "0",
          x,
          y,
          h: Number.isFinite(num(40)) ? num(40) : 100,
          value: g[1] ?? "",
        });
      }
    }
    type = "";
    g = {};
  };

  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = Number(rows[i].trim());
    const value = rows[i + 1];
    if (!Number.isFinite(code)) continue;
    if (code === 0) {
      flush();
      type = value.trim();
      continue;
    }
    if (type) g[code] = value.trim();
  }
  flush();

  let bounds: DxfParsed["bounds"] = null;
  const seen = (x: number, y: number) => {
    if (!bounds) bounds = { minX: x, minY: y, maxX: x, maxY: y };
    else {
      bounds.minX = Math.min(bounds.minX, x);
      bounds.minY = Math.min(bounds.minY, y);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.maxY = Math.max(bounds.maxY, y);
    }
  };
  for (const l of lines) {
    seen(l.x1, l.y1);
    seen(l.x2, l.y2);
  }
  /*
   * A label occupies the box it is written in, not its origin.
   *
   * Only the insertion point was taken into the bounds, so the view
   * was fitted as though every piece of text were a dot. A label
   * near the right-hand edge -- "8141 overall", at the far side of
   * the dimension chain -- then ran off the view, and the only
   * reason most of them did not was the fixed 200 mm pad. The box
   * is the stroke font's own advance and cap height, so bounds and
   * drawn glyphs agree by construction.
   */
  for (const t of texts) {
    seen(t.x, t.y - t.h * 0.25);
    seen(t.x + strokeTextWidth(t.value, t.h), t.y + t.h * 0.75);
  }

  return { lines, texts, bounds };
}

/**
 * Layer colours, matching what CAD shows.
 *
 * Red is new work, white is existing. Keeping the convention means
 * the preview and Charlie's screen agree, and "the red bit" means
 * the same thing in both.
 */
function colourFor(layer: string, theme: "dark" | "paper" = "dark"): string {
  // Dimensions green, annotation red, geometry white — the same
  // convention the DXF layers carry, so the preview and CAD agree.
  if (theme === "paper") {
    if (/-DIMS/.test(layer)) return "#1f6f3f";
    if (/-NOTES|-COMPLIANCE/.test(layer)) return "#b00020";
    if (/-ELEV-NEW|-PROP-WALLS|-PROP-OPENINGS|-BEAMS/.test(layer)) return "#c0392b";
    if (/-HATCH/.test(layer)) return "#6b7280";
    return "#111111";
  }
  if (/-DIMS/.test(layer)) return "#4ade80";
  if (/-NOTES|-COMPLIANCE/.test(layer)) return "#ff4d4d";
  if (/-ELEV-NEW|-PROP-WALLS|-PROP-OPENINGS|-BEAMS/.test(layer)) return "#ff8f8f";
  if (/-NOTES|-COMPLIANCE|-TEXT/.test(layer)) return "#b9c0c8";
  return "#ffffff";
}

export type DxfSvgOptions = {
  /** Draw only entities on layers matching this, when given. */
  layerFilter?: (layer: string) => boolean;
  /** Width of the rendered box in CSS pixels. */
  width?: number;
  height?: number;
  background?: string;
  /**
   * Draw a metric scale bar in the bottom-left.
   *
   * A CAD drawing with no scale on it is a picture. The bar is drawn
   * in drawing units (mm), so it rescales with everything else and
   * stays honest at any zoom -- unlike a printed "1:50", which stops
   * being true the moment the view is resized.
   */
  scaleBar?: boolean;
  /**
   * "dark" is the dashboard's screen preview; "paper" is a drawing.
   *
   * On paper the linework and the text are near-black on white, so
   * the file survives being printed, pasted into a document or
   * opened by something that supplies its own white page — none of
   * which are safe for white text.
   */
  theme?: "dark" | "paper";
  /**
   * Draw labels as strokes instead of asking for a font.
   *
   * On by default: see strokeFont.ts for why a drawing that leaves
   * this application should not depend on the receiving end having
   * a font. Set false to get real <text> elements back, which are
   * selectable and searchable and are the better choice when the
   * SVG is only ever going to be shown in a browser.
   */
  textAsPaths?: boolean;
  /**
   * Fit this extent, in drawing units, rather than the content.
   *
   * Hand the same one to several drawings and they come out at a
   * single scale, which is what lets elevations be compared.
   * Ignored where the content is larger, so nothing is ever
   * cropped to honour it.
   */
  viewExtent?: { width: number; height: number };
};

/**
 * The extent that fits every one of these drawings.
 *
 * Give the result to each of them as `viewExtent` and they share a
 * scale. The padding matches what dxfToSvg adds so the number here
 * and the fit there agree.
 */
export function commonExtent(dxfs: string[]): { width: number; height: number } {
  let width = 0;
  let height = 0;
  for (const dxf of dxfs) {
    const { bounds } = parseDxf(dxf);
    if (!bounds) continue;
    const pad = Math.max((bounds.maxX - bounds.minX) * 0.04, 600);
    width = Math.max(width, bounds.maxX - bounds.minX + pad * 2);
    height = Math.max(height, bounds.maxY - bounds.minY + pad * 2);
  }
  return { width, height };
}

/**
 * The parsed drawing as an SVG, fitted to the box.
 *
 * DXF y is up and SVG y is down, so the whole thing is flipped once
 * at the group rather than per entity -- except the text, which has
 * to be flipped back or it reads upside down.
 */
export function dxfToSvg(dxf: string, opts: DxfSvgOptions = {}): string {
  const { lines, texts, bounds } = parseDxf(dxf);
  const width = opts.width ?? 1200;
  const height = opts.height ?? 800;
  const theme = opts.theme ?? "dark";
  const bg = opts.background ?? (theme === "paper" ? "#ffffff" : "#13161a");

  const keep = opts.layerFilter ?? (() => true);
  const ls = lines.filter((l) => keep(l.layer));
  const ts = texts.filter((t) => keep(t.layer));

  if (!bounds || (ls.length === 0 && ts.length === 0)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${bg}"/></svg>`;
  }

  const pad = Math.max((bounds.maxX - bounds.minX) * 0.04, 600);
  /*
   * ── Margin, and fitting several drawings to the same scale ─────
   *
   * The margin was 3% of the width with a 200 mm floor, which left
   * the left-hand leader labels finishing a few millimetres from
   * the edge: not clipped, but close enough that it reads as
   * though they have been. 4% with a 600 mm floor is a margin you
   * can see. commonExtent below pads to match.
   *
   *
   * Fitting each drawing to the box on its own is right for a
   * single view and wrong the moment two are shown side by side:
   * a 6.2 m gable end and an 8.4 m front each fill their own
   * canvas, so the narrower one comes out larger on the page and
   * the pair are at two different scales. On a set of elevations
   * that is not a cosmetic problem — the whole point of elevations
   * is that they can be compared against each other.
   *
   * `viewExtent` is the extent, in drawing units, to fit instead:
   * the caller works out the largest across the set (commonExtent
   * below) and hands the same one to every view, which puts them
   * all at one scale, centred in their own boxes.
   */
  const fitW = bounds.maxX - bounds.minX + pad * 2;
  const fitH = bounds.maxY - bounds.minY + pad * 2;
  const w = Math.max(opts.viewExtent?.width ?? 0, fitW);
  const h = Math.max(opts.viewExtent?.height ?? 0, fitH);
  const minX = bounds.minX - pad - (w - fitW) / 2;
  const minY = bounds.minY - pad - (h - fitH) / 2;

  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // One stroke width in drawing units that reads as a hairline at
  // whatever scale the fit landed on.
  const stroke = Math.max(w, h) / 1400;

  /*
   * ── Why y is negated here rather than flipped at the group ──────
   *
   * DXF y is up and SVG y is down. Flipping the whole drawing with
   * one `scale(1 -1)` on a group is tidy, but it turns every label
   * upside down, so each piece of text then needed its own
   * `transform="translate(…) scale(1 -1)"` with x and y left at
   * zero. Several renderers that are not browsers -- CAD importers,
   * and the converters behind "insert picture" -- honour transforms
   * on shapes but place `<text x="0" y="0">` at the origin and
   * leave it there, off the edge of the view. The drawing arrives
   * complete and apparently wordless.
   *
   * Negating y as each entity is written costs one subtraction and
   * leaves text as plain x/y with no transform at all, which every
   * renderer handles.
   */
  const body: string[] = [];
  for (const l of ls) {
    body.push(
      `<line x1="${l.x1.toFixed(1)}" y1="${(-l.y1).toFixed(1)}" x2="${l.x2.toFixed(1)}" y2="${(-l.y2).toFixed(1)}" stroke="${colourFor(l.layer, theme)}" stroke-width="${stroke.toFixed(2)}" />`,
    );
  }
  /*
   * The font is named "monospace" and nothing else.
   *
   * It used to ask for "ui-monospace, monospace". `ui-monospace` is
   * a CSS generic that only browsers know; a renderer that treats
   * the list as literal family names looks for a font actually
   * called "ui-monospace", fails, and drops the run rather than
   * falling through to the generic behind it. That is the other
   * half of why a downloaded copy of this file can come out with
   * every line in place and not one word on it.
   */
  const asPaths = opts.textAsPaths ?? true;
  for (const t of ts) {
    if (!t.value) continue;
    const col = colourFor(t.layer, theme);
    if (!asPaths) {
      body.push(
        `<text x="${t.x.toFixed(1)}" y="${(-t.y).toFixed(1)}" font-family="monospace" font-size="${t.h.toFixed(1)}" fill="${colourFor(t.layer, theme)}" xml:space="preserve">${esc(t.value)}</text>`,
      );
      continue;
    }
    /*
     * Letters as strokes, in the drawing's own coordinates.
     *
     * strokeText works in the DXF frame where y grows upward, so
     * each point is negated on the way out like every other
     * entity. The pen is a touch lighter than the linework so the
     * writing does not compete with the building.
     */
    /*
     * ── The pen follows the letter, not the sheet ───────────────
     *
     * This used to be max(stroke * 0.85, …), and `stroke` is
     * derived from the size of the whole drawing so that linework
     * stays a hairline at any fit. That is right for lines and
     * quietly wrong for text: a four-view sheet is about twice the
     * extent of a single elevation, so every label on it was drawn
     * with a pen twice as fat, at the same letter size. The gap
     * between one character and the next filled in, and a dense
     * string set small — the email address in the title block —
     * closed up into a bar. It only ever looked wrong on the
     * combined sheet, which is exactly where it was reported.
     *
     * Stroke weight for text is a property of the text: six per
     * cent of its height, whatever it is being drawn on.
     */
    const pen = t.h * 0.06;
    for (const seg of strokeText(t.value, t.x, t.y, t.h)) {
      const pts = seg.points
        .map(([px, py]) => `${px.toFixed(1)},${(-py).toFixed(1)}`)
        .join(" ");
      body.push(
        `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${pen.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`,
      );
    }
  }

  /*
   * The scale bar.
   *
   * Its length is the largest round number of metres that fits in a
   * sixth of the view, so a single room gets a 1 m bar and a whole
   * site gets 10 m, without anyone choosing.
   */
  if (opts.scaleBar) {
    const target = w / 6;
    const steps = [1000, 2000, 5000, 10000, 20000, 50000];
    const barMm = steps.reduce((best, s) => (s <= target ? s : best), 1000);
    const x0 = minX + pad * 0.5;
    const y0 = minY + pad * 0.5;
    const tick = Math.max(h / 90, 60);
    const col = theme === "paper" ? "#333333" : "#b9c0c8";
    const sw = (stroke * 2).toFixed(2);
    body.push(
      `<line x1="${x0}" y1="${-y0}" x2="${x0 + barMm}" y2="${-y0}" stroke="${col}" stroke-width="${sw}" />`,
      `<line x1="${x0}" y1="${-(y0 - tick / 2)}" x2="${x0}" y2="${-(y0 + tick / 2)}" stroke="${col}" stroke-width="${sw}" />`,
      `<line x1="${x0 + barMm}" y1="${-(y0 - tick / 2)}" x2="${x0 + barMm}" y2="${-(y0 + tick / 2)}" stroke="${col}" stroke-width="${sw}" />`,
      `<text x="${x0.toFixed(1)}" y="${(-(y0 + tick)).toFixed(1)}" font-family="monospace" font-size="${(tick * 1.4).toFixed(0)}" fill="${col}">${barMm / 1000} m</text>`,
    );
  }

  /*
   * ── The box follows the drawing's shape ────────────────────
   *
   * width and height were taken as given, so a portrait sheet
   * asked for in a 1700 x 1200 box was letterboxed: the drawing
   * sat in the middle with empty margins either side, and a
   * raster of it spent most of its pixels on the margins. On a
   * full sheet that is the difference between a readable title
   * block and an email address that closes up.
   *
   * The requested box is now a bound rather than a shape — the
   * largest box of the drawing's own aspect that fits inside
   * it — so nothing gets bigger than asked for and no pixels
   * are spent on nothing.
   */
  const aspect = w / h;
  const boxW = Math.min(width, height * aspect);
  const boxH = boxW / aspect;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${boxW.toFixed(0)}" height="${boxH.toFixed(0)}" viewBox="${minX.toFixed(1)} ${(-(minY + h)).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}">`,
    `<rect x="${minX.toFixed(1)}" y="${(-(minY + h)).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${bg}"/>`,
    `<g>`,
    ...body,
    `</g>`,
    `</svg>`,
  ].join("");
}
