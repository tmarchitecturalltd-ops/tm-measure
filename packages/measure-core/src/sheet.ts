/**
 * The sheet itself: title block, register, notes column, colours.
 *
 * Our drawings came out as geometry on a page. Charlie's come out
 * as drawings: a border, a title block with a drawing number, a
 * notes column down the right, dimensions in green, annotation in
 * red, everything else black. That is not decoration -- it is how
 * a set is read, filed and referred to in an email, and a sheet
 * without a number cannot be referred to at all.
 *
 * ── Colours ───────────────────────────────────────────────────────
 *
 * DXF carries colour as an index per layer, and CAD shows those
 * indices as actual colours. Matching Charlie's means his imported
 * sheet looks like the ones beside it rather than announcing itself
 * as the output of something else.
 */

export const ACI = {
  red: 1,
  yellow: 2,
  green: 3,
  cyan: 4,
  blue: 5,
  magenta: 6,
  /** White on a dark screen, black on paper. Geometry. */
  black: 7,
  grey: 8,
} as const;

/**
 * Layers, with the colour each one prints in.
 *
 * Grouped by what they mean rather than what they look like, so a
 * change of convention is one edit here instead of a search for
 * every place a colour was written.
 */
export const SHEET_LAYER: Record<string, { name: string; colour: number }> = {
  existing: { name: "TM-EXIST", colour: ACI.grey },
  existingText: { name: "TM-EXIST-TEXT", colour: ACI.grey },
  walls: { name: "TM-PROP-WALLS", colour: ACI.black },
  openings: { name: "TM-PROP-OPENINGS", colour: ACI.black },
  joists: { name: "TM-JOISTS", colour: ACI.black },
  steel: { name: "TM-STEEL", colour: ACI.black },
  section: { name: "TM-SECTION", colour: ACI.black },
  insulation: { name: "TM-INSULATION", colour: ACI.green },
  // Green dimensions and red notes: Charlie's convention, taken
  // from the Wimbledon and Richmond sheets.
  dims: { name: "TM-DIMS", colour: ACI.green },
  notes: { name: "TM-NOTES", colour: ACI.red },
  compliance: { name: "TM-COMPLIANCE", colour: ACI.red },
  titleBlock: { name: "TM-TITLE", colour: ACI.black },
  border: { name: "TM-BORDER", colour: ACI.black },
  elev: { name: "TM-ELEV", colour: ACI.black },
  elevNew: { name: "TM-ELEV-NEW", colour: ACI.red },
};

export type SheetInfo = {
  project: string;
  address: string;
  drawingTitle: string;
  /** TM-100, TM-101 — the number this sheet is referred to by. */
  drawingNumber: string;
  revision: string;
  scale: string;
  /** A3 at 1:50 and 1:100 are what the set is drawn at. */
  paper: "A3" | "A2" | "A1";
  drawnBy: string;
  date: string;
  status: "Preliminary" | "For planning" | "For building regulations" | "For construction";
};

/** Sheet sizes in millimetres, landscape. */
export const PAPER_MM: Record<SheetInfo["paper"], { w: number; h: number }> = {
  A3: { w: 420, h: 297 },
  A2: { w: 594, h: 420 },
  A1: { w: 841, h: 594 },
};

export type SheetText = { x: number; y: number; text: string; heightMm: number; layer: string };
export type SheetLine = { x1: number; y1: number; x2: number; y2: number; layer: string };

export type SheetFurniture = {
  lines: SheetLine[];
  texts: SheetText[];
  /** The rectangle left for the drawing, in sheet millimetres. */
  frame: { x: number; y: number; w: number; h: number };
  /** The column reserved for notes, to the right of the frame. */
  notesColumn: { x: number; y: number; w: number; h: number };
};

const MARGIN = 10;
const TITLE_H = 42;
const NOTES_W = 95;

/**
 * Border, title block and the notes column, in sheet millimetres.
 *
 * The notes column is reserved rather than drawn over: on Charlie's
 * sheets the specification runs down the right-hand side and the
 * drawing stops where it starts. Ours used to run notes under the
 * plan, which is why a long specification pushed the elevations off
 * the bottom of the sheet.
 */
export function sheetFurniture(info: SheetInfo, notes: string[]): SheetFurniture {
  const { w, h } = PAPER_MM[info.paper];
  const lines: SheetLine[] = [];
  const texts: SheetText[] = [];
  const B = SHEET_LAYER.border.name;
  const T = SHEET_LAYER.titleBlock.name;
  const N = SHEET_LAYER.notes.name;

  const box = (x1: number, y1: number, x2: number, y2: number, layer: string) => {
    lines.push(
      { x1, y1, x2: x2, y2: y1, layer },
      { x1: x2, y1, x2, y2, layer },
      { x1: x2, y1: y2, x2: x1, y2, layer },
      { x1, y1: y2, x2: x1, y2: y1, layer },
    );
  };

  // Sheet border.
  box(MARGIN, MARGIN, w - MARGIN, h - MARGIN, B);

  // Title block, bottom right under the notes column.
  const tbX = w - MARGIN - NOTES_W;
  box(tbX, MARGIN, w - MARGIN, MARGIN + TITLE_H, T);
  let ty = MARGIN + TITLE_H - 7;
  const put = (text: string, heightMm = 2.5, layer = T) => {
    texts.push({ x: tbX + 3, y: ty, text, heightMm, layer });
    ty -= heightMm + 2.2;
  };
  put(info.project.toUpperCase(), 4);
  put(info.address, 2.6);
  put(info.drawingTitle, 3);
  put(`${info.drawingNumber}  Rev ${info.revision}   ${info.scale} @ ${info.paper}`);
  put(`${info.status} — ${info.date} — ${info.drawnBy}`);

  // Notes column, above the title block.
  const ncY = MARGIN + TITLE_H + 6;
  const ncH = h - MARGIN - ncY - 4;
  texts.push({
    x: tbX + 1,
    y: h - MARGIN - 8,
    text: "NOTES",
    heightMm: 3.2,
    layer: N,
  });
  let ny = h - MARGIN - 14;
  for (const line of notes) {
    // Wrap by character count: DXF text has no width, and a column
    // that overflows the sheet is worse than one that wraps roughly.
    const wrapped = wrap(line, 46);
    for (const piece of wrapped) {
      if (ny < ncY) break;
      texts.push({ x: tbX + 1, y: ny, text: piece, heightMm: 1.9, layer: N });
      ny -= 2.9;
    }
    ny -= 1.4;
  }

  return {
    lines,
    texts,
    frame: {
      x: MARGIN + 4,
      y: MARGIN + 4,
      w: tbX - MARGIN - 10,
      h: h - 2 * MARGIN - 8,
    },
    notesColumn: { x: tbX, y: ncY, w: NOTES_W, h: ncH },
  };
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > width) {
      if (line) out.push(line);
      line = word;
    } else {
      line = (line + " " + word).trim();
    }
  }
  if (line) out.push(line);
  return out;
}

/**
 * The drawing register, as rows for the first sheet of a set.
 *
 * A set without a register is a pile of sheets. Amish's own PDF had
 * one on sheet BEV-001 and referred to it in the email, which is
 * exactly how it should work.
 */
export function drawingRegister(
  rows: { number: string; title: string; scale: string }[],
): string[] {
  const out = ["DRAWING REGISTER"];
  for (const r of rows) {
    out.push(`${r.number.padEnd(10)} ${r.title.padEnd(34)} ${r.scale}`);
  }
  return out;
}

/** TM-100, TM-101 … in the order a set is read. */
export function numberSheets(titles: string[], prefix = "TM"): string[] {
  return titles.map((_, i) => `${prefix}-${100 + i}`);
}
