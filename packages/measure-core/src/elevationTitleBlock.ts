/**
 * The four elevations on one sheet, with a title block on it.
 *
 * ── Why a sheet is not four drawings in a zip ─────────────────────
 *
 * Downloading four separate files is fine for someone who is about
 * to open them in CAD and work on them. It is no good at all for
 * the thing those files are for: being issued. A drawing that
 * leaves this office has to say whose it is, what it shows, at what
 * scale, which number it is and which revision — otherwise it
 * cannot be referred to in an email, checked against a later issue,
 * or submitted.
 *
 * So the combined export is a sheet: a border, the four views laid
 * out in it, and a title block in the corner where everyone looks
 * for one.
 *
 * ── The layout ───────────────────────────────────────────────────
 *
 * Two by two, measured rather than assumed. Each view reports the
 * space it needs, the columns take the widest and the rows take the
 * tallest, and the title block is set into the bottom right of the
 * border. Laying it out by arithmetic at the point of drawing is
 * what produced overlapping elevations every previous time.
 */

import { buildElevationView, elevationLayerRows, type ElevationSpec } from "./elevationSheet.ts";

export type ElevSheetInfo = {
  /** The site: an address, or whatever identifies the job. */
  project: string;
  /** EXISTING ELEVATIONS, PROPOSED ELEVATIONS … */
  title?: string;
  drawingNumber?: string;
  revision?: string;
  /** ISO date; defaults to the day the sheet is made. */
  date?: string;
  /** The paper the scale is true at. */
  paper?: "A3" | "A2" | "A1";
  scale?: string;
  practice?: string;
  contact?: string;
  /**
   * Set when the figures were assumed rather than measured.
   *
   * The title block is where a checker looks to find out what a
   * sheet is, so it is where a sheet has to admit it is a guess.
   */
  provisional?: boolean;
};

const pair = (code: number, value: string | number) => code + "\n" + value;

function line(layer: string, a: [number, number], b: [number, number]): string {
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, a[0].toFixed(1)),
    pair(20, a[1].toFixed(1)),
    pair(30, "0.0"),
    pair(11, b[0].toFixed(1)),
    pair(21, b[1].toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(
  layer: string,
  at: [number, number],
  heightMm: number,
  value: string,
): string {
  return [
    pair(0, "TEXT"),
    pair(8, layer),
    pair(10, at[0].toFixed(1)),
    pair(20, at[1].toFixed(1)),
    pair(30, "0.0"),
    pair(40, heightMm.toFixed(1)),
    pair(1, value.replace(/\n/g, " ")),
  ].join("\n");
}

/** Shift finished rows, in millimetres. */
export function shiftRows(rows: string[], dx: number, dy: number): string[] {
  return rows.map((row) => {
    const parts = row.split("\n");
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const code = Number(parts[i]);
      const v = Number(parts[i + 1]);
      if (!Number.isFinite(v)) continue;
      if (code === 10 || code === 11) parts[i + 1] = (v + dx).toFixed(1);
      else if (code === 20 || code === 21) parts[i + 1] = (v + dy).toFixed(1);
    }
    return parts.join("\n");
  });
}

const textWidth = (s: string, h: number) => s.length * 0.59 * h;

/**
 * What a set of rows actually occupies, labels included.
 *
 * A label contributes the box it is written in rather than its
 * insertion point: the leader notes are left-anchored and run out
 * to the left of the building, so measuring their origins alone
 * understates the drawing by the length of the longest one.
 */
export function rowsBounds(rows: string[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const row of rows) {
    const p = row.split("\n");
    const isText = p[1] === "TEXT";
    const h = isText ? Number(p[p.indexOf("40") + 1]) : 0;
    const value = isText ? p[p.indexOf("1") + 1] ?? "" : "";
    for (let i = 0; i + 1 < p.length; i += 2) {
      const code = Number(p[i]);
      const v = Number(p[i + 1]);
      if (!Number.isFinite(v)) continue;
      if (code === 10 || code === 11) {
        x0 = Math.min(x0, v);
        x1 = Math.max(x1, v + (isText ? textWidth(value, h) : 0));
      } else if (code === 20 || code === 21) {
        y0 = Math.min(y0, v - (isText ? h * 0.25 : 0));
        y1 = Math.max(y1, v + (isText ? h * 0.75 : 0));
      }
    }
  }
  return { x0, y0, x1, y1 };
}

/** The width of a stroke-font string, for right-aligning a field. */

/**
 * The title block, drawn from its bottom-right corner.
 *
 * Laid out as the rows a reader scans in order: who drew it at the
 * bottom, then the identifiers, then what the drawing is, with the
 * site at the top. Everything is left-aligned on one margin except
 * the number and revision, which sit together in their own box
 * because they are the two fields anyone quoting the drawing needs
 * to read off it at a glance.
 */
export function titleBlockRows(
  info: ElevSheetInfo,
  right: number,
  bottom: number,
): { rows: string[]; width: number; height: number } {
  /*
   * ── Sized for the paper, not for the model ─────────────────────
   *
   * Everything on these drawings is in real-world millimetres and
   * plotted at 1:100, so a block 3400 wide came out 34 mm across
   * on the sheet — about a third the width of a business card,
   * with 1.1 mm lettering in it. A title block is read at arm's
   * length and is the one thing on the sheet that is not to
   * scale with the building.
   *
   * 17000 units is 170 mm plotted, which is the usual width down
   * the right-hand edge, and the text follows: 2.8 mm for a field
   * label, 4.2 mm for its value, 5.6 mm for the practice name.
   */
  const W = 17000;
  const rowH = 1500;
  const pad = 420;
  const rows: string[] = [];
  const x0 = right - W;

  const fields: [string, string][] = [
    ["PROJECT", info.project || "—"],
    ["DRAWING", info.title ?? "PROPOSED ELEVATIONS"],
    [
      "SCALE",
      `${info.scale ?? "1:100"} @ ${info.paper ?? "A3"}`,
    ],
    ["DATE", info.date ?? new Date().toISOString().slice(0, 10)],
  ];
  /*
   * A row of its own, not a suffix on the title.
   *
   * "PROPOSED ELEVATIONS (PRELIMINARY)" reads as a drawing stage
   * -- which every drawing has, and which nobody stops at. Its own
   * field, in the block a checker reads to find out what the sheet
   * is, says the thing that actually matters: the numbers on it
   * came from a sentence in an email and not from a tape.
   */
  if (info.provisional) {
    fields.push(["STATUS", "PRELIMINARY - DIMENSIONS ASSUMED"]);
  }
  /*
   * Two bands at the bottom — practice, then number and revision —
   * and one row per field above them. It was sized for two fewer
   * rows than it draws, so the topmost field, the site address,
   * was written above the top edge of its own box.
   */
  const H = rowH * (fields.length + 3);
  const y0 = bottom;

  // The box, and a rule under each field.
  rows.push(
    line("A-ELEV-TITLE", [x0, y0], [right, y0]),
    line("A-ELEV-TITLE", [right, y0], [right, y0 + H]),
    line("A-ELEV-TITLE", [right, y0 + H], [x0, y0 + H]),
    line("A-ELEV-TITLE", [x0, y0 + H], [x0, y0]),
  );

  // Practice, in the bottom band, which is the one that is read
  // last and remembered.
  rows.push(
    line("A-ELEV-TITLE", [x0, y0 + rowH * 2], [right, y0 + rowH * 2]),
    text(
      "A-ELEV-TITLE",
      [x0 + pad, y0 + rowH * 1.22],
      560,
      info.practice ?? "TM Architectural Designs Ltd",
    ),
    text(
      "A-ELEV-TITLE",
      /*
       * The smallest string on the sheet, so it gets the most
       * room. At 360 it survived a vector print and closed up
       * on a downsampled raster; 420 with the pen following
       * the letter keeps it open at either.
       */
      [x0 + pad, y0 + pad + 180],
      420,
      info.contact ?? "inquiries@tmdesignsltd.com",
    ),
  );

  // Number and revision, in their own box on the right.
  const numX = right - 5400;
  rows.push(
    line("A-ELEV-TITLE", [numX, y0 + rowH * 2], [numX, y0 + rowH * 3]),
    line("A-ELEV-TITLE", [x0, y0 + rowH * 3], [right, y0 + rowH * 3]),
    text("A-ELEV-TITLE", [x0 + pad, y0 + rowH * 2.66], 280, "DRAWING NUMBER"),
    text(
      "A-ELEV-TITLE",
      [x0 + pad, y0 + rowH * 2.14],
      480,
      info.drawingNumber ?? "TM-000-EL",
    ),
    text("A-ELEV-TITLE", [numX + pad, y0 + rowH * 2.66], 280, "REVISION"),
    text("A-ELEV-TITLE", [numX + pad, y0 + rowH * 2.14], 480, info.revision ?? "P1"),
  );

  /*
   * Stacked so they read downwards in the order they are needed.
   *
   * The block is built from its bottom edge up, so the list has to
   * go in reversed: a reader coming to the sheet wants the site
   * first, then what the drawing is, then the scale and the date,
   * and the fields came out in exactly that order upside down.
   */
  [...fields].reverse().forEach(([label, value], i) => {
    const y = y0 + rowH * (3 + i);
    if (i > 0) rows.push(line("A-ELEV-TITLE", [x0, y], [right, y]));
    rows.push(
      text("A-ELEV-TITLE", [x0 + pad, y + rowH * 0.6], 280, label),
      text("A-ELEV-TITLE", [x0 + pad, y + rowH * 0.14], 420, value),
    );
  });

  return { rows, width: W, height: H };
}

/**
 * Four views, a border and a title block, as one DXF.
 *
 * The views are given in reading order and placed two by two. The
 * sheet grows to whatever the drawings need rather than being
 * forced into a paper size here: the scale note says what it is
 * true at, and whoever plots it sets the paper.
 */
export function buildElevationSheet(
  specs: ElevationSpec[],
  info: ElevSheetInfo,
): string {
  /*
   * The title block states the scale, so the views do not — and
   * the views carry larger lettering than they would alone.
   *
   * Four elevations reduced onto one sheet are still read from
   * arm's length, so their annotation has to hold up at whatever
   * the sheet is plotted at. A quarter again is the difference
   * between a dimension figure you can read and one you lean in
   * for.
   */
  const views = specs.map((s) =>
    buildElevationView({ ...s, scaleNote: false, textScale: 1.25 }),
  );
  const gap = 3000;
  const margin = 2500;

  /*
   * ── Placed by what they actually occupy ────────────────────────
   *
   * A view's reported width and height are how much room it needs,
   * but its own origin is the bottom-left corner of the building,
   * not of the drawing: the leaders run out to the left of it and
   * the title sits below. Laying the sheet out by shifting that
   * origin to the column position put nine labels off the left-
   * hand edge of the border — the leftmost 5.2 m outside the
   * sheet. On screen they were still visible, because the preview
   * fits whatever it is given; on a plot trimmed to the border
   * they would simply be gone, and they are the ones naming the
   * materials.
   *
   * So each view is measured and then moved by its own bounding
   * box, which is the same measure-then-place arrangement the
   * views themselves use internally and for the same reason.
   */
  const boxes = views.map((v) => rowsBounds(v.rows));

  const colW = [0, 0];
  const rowH = [0, 0];
  boxes.forEach((b, i) => {
    const c = i % 2;
    const r = Math.floor(i / 2);
    colW[c] = Math.max(colW[c], b.x1 - b.x0);
    rowH[r] = Math.max(rowH[r], b.y1 - b.y0);
  });

  const body: string[] = [];
  views.forEach((v, i) => {
    const c = i % 2;
    const r = Math.floor(i / 2);
    const b = boxes[i];
    const left = margin + (c === 1 ? colW[0] + gap : 0);
    // Rows run down the sheet, so the first is the highest.
    const top = -(margin + (r === 1 ? rowH[0] + gap : 0));
    body.push(...shiftRows(v.rows, left - b.x0, top - b.y1));
  });

  const sheetW = margin * 2 + colW[0] + gap + colW[1];
  const sheetH = margin * 2 + rowH[0] + gap + rowH[1];

  /*
   * The border, and room made for the title block.
   *
   * The block sits inside the border at the bottom right. The
   * sheet is widened if the drawings do not already leave it
   * space, so the block can never land on an elevation.
   */
  const block = titleBlockRows(info, 0, 0);
  const width = Math.max(sheetW, block.width + margin * 2);
  const height = sheetH + block.height + gap;

  const border: string[] = [
    line("A-ELEV-TITLE", [0, 0], [width, 0]),
    line("A-ELEV-TITLE", [width, 0], [width, -height]),
    line("A-ELEV-TITLE", [width, -height], [0, -height]),
    line("A-ELEV-TITLE", [0, -height], [0, 0]),
    // An inner trim line, as a plotted sheet has.
    line("A-ELEV-TITLE", [600, -600], [width - 600, -600]),
    line("A-ELEV-TITLE", [width - 600, -600], [width - 600, -height + 600]),
    line("A-ELEV-TITLE", [width - 600, -height + 600], [600, -height + 600]),
    line("A-ELEV-TITLE", [600, -height + 600], [600, -600]),
  ];

  const placedBlock = shiftRows(
    block.rows,
    width - 900,
    -height + 900,
  );

  const layers = elevationLayerRows();
  const titleLayer = [
    pair(0, "LAYER"),
    pair(2, "A-ELEV-TITLE"),
    pair(70, 0),
    pair(62, 7),
    pair(6, "CONTINUOUS"),
    pair(370, 35),
  ];
  const count = layers.filter((r) => r === "0\nLAYER").length + 1;

  return (
    [
      "0\nSECTION",
      "2\nHEADER",
      "9\n$INSUNITS",
      "70\n4",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nTABLES",
      "0\nTABLE",
      "2\nLAYER",
      `70\n${count}`,
      ...layers,
      ...titleLayer,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...border,
      ...body,
      ...placedBlock,
      "0\nENDSEC",
      "0\nEOF",
    ].join("\n") + "\n"
  );
}

/** Exported for tests that need to know how wide a field prints. */
export const titleFieldWidth = textWidth;
