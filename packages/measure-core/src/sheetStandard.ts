/**
 * What every sheet this office issues has on it.
 *
 * The standard was being kept in my head and in whichever builder
 * was edited last: the import path grew a section and a schedule,
 * the proposal path grew a block plan and a load take-down, and a
 * one-off script for a precedent job had the rafter layout and
 * neither of the others. Three outputs, three different ideas of
 * what a complete drawing is.
 *
 * So the list lives here, once, as data — and the assembler below
 * both lays the sheet out and reports which items are actually
 * present, so a missing one is visible rather than discovered by
 * someone opening the file.
 */

export type ChecklistItem = {
  id: string;
  title: string;
  /** Why it is on the list, in the terms the office uses. */
  because: string;
  /** False where a sheet can reasonably not have it. */
  required: boolean;
};

export const SHEET_CHECKLIST: ChecklistItem[] = [
  {
    id: "plans",
    title: "Floor plans, named and dimensioned",
    because: "A plan without room names or dimensions is set out by scaling off it.",
    required: true,
  },
  {
    id: "openings",
    title: "Doors and windows with swings and references",
    because: "The schedule has to point at something.",
    required: true,
  },
  {
    id: "fittings",
    title: "Sanitaryware, detectors and extract symbols",
    because: "Building Control signs these off by eye, not from a note.",
    required: false,
  },
  {
    id: "elevations",
    title: "All four elevations, detailed",
    because: "Quoins, plinth, DPC, fascia, gutter, sashes with cills and lintels.",
    required: true,
  },
  {
    id: "section",
    title: "Section with the build-up",
    because: "Building Control reads the section; a builder prices off it.",
    required: true,
  },
  {
    id: "structure",
    title: "Joist or rafter layout, steels and lintels",
    because: "C16 spec, strapping, UC/UB callouts, padstones, Catnic lintels.",
    required: false,
  },
  {
    id: "dims",
    title: "Dimension chains and levels",
    because: "Rooms in turn with the overall under it, FFL and eaves marked.",
    required: true,
  },
  {
    id: "north",
    title: "North point",
    because: "Overshadowing and the naming of the faces both depend on it.",
    required: true,
  },
  {
    id: "schedule",
    title: "Window and door schedule",
    because: "A builder prices openings off the schedule, not the elevation.",
    required: false,
  },
  {
    id: "notes",
    title: "Specification column",
    because: "Parts A to Q, in the practice's own words.",
    required: true,
  },
  {
    id: "title",
    title: "Border, title block and drawing number",
    because: "A sheet with no number cannot be referred to in an email.",
    required: true,
  },
  {
    id: "assumptions",
    title: "Assumptions stated on the face of the drawing",
    because: "Nothing traced or assumed may read as though it were surveyed.",
    required: true,
  },
];

export type SheetBlock = {
  /** Which checklist item this block satisfies. */
  id: string;
  /** DXF entity rows, drawn anywhere; the assembler moves them. */
  rows: string[];
  /** A column block stands beside the drawings rather than under them. */
  column?: boolean;
};

export type SheetReport = {
  present: string[];
  missing: ChecklistItem[];
  /** Everything required that is missing. The thing to look at. */
  shortfall: ChecklistItem[];
};

function bounds(rows: string[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const row of rows) {
    const lines = row.split("\n");
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = Number(lines[i]);
      const value = Number(lines[i + 1]);
      if (!Number.isFinite(value)) continue;
      if (code === 10 || code === 11) {
        x0 = Math.min(x0, value);
        x1 = Math.max(x1, value);
      } else if (code === 20 || code === 21) {
        y0 = Math.min(y0, value);
        y1 = Math.max(y1, value);
      }
    }
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

function translate(rows: string[], dx: number, dy: number): string[] {
  return rows.map((row) => {
    const lines = row.split("\n");
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = Number(lines[i]);
      const value = Number(lines[i + 1]);
      if (!Number.isFinite(value)) continue;
      if (code === 10 || code === 11) lines[i + 1] = (value + dx).toFixed(2);
      else if (code === 20 || code === 21) lines[i + 1] = (value + dy).toFixed(2);
    }
    return lines.join("\n");
  });
}

/**
 * Lay the blocks out and say what the sheet is missing.
 *
 * Drawings stack down the left in the order given, each measured
 * after it is drawn and placed under the one above with a constant
 * gap; column blocks stand to the right, top-aligned. That is the
 * arrangement that survives adding something new, which placing
 * blocks by arithmetic at the point of drawing never did.
 */
export function assembleSheet(
  blocks: SheetBlock[],
  opts: { gapMm?: number; columnGapMm?: number } = {},
): { rows: string[]; report: SheetReport } {
  const GAP = opts.gapMm ?? 4000;
  const COL_GAP = opts.columnGapMm ?? 6000;

  const drawings = blocks.filter((b) => !b.column);
  const columns = blocks.filter((b) => b.column);

  const out: string[] = [];
  let cursorY = 0;
  let widest = 0;

  for (const block of drawings) {
    const b = bounds(block.rows);
    if (!b) continue;
    const moved = translate(block.rows, -b.x0, cursorY - b.y1);
    out.push(...moved);
    widest = Math.max(widest, b.x1 - b.x0);
    cursorY = cursorY - (b.y1 - b.y0) - GAP;
  }

  let columnY = 0;
  for (const block of columns) {
    const b = bounds(block.rows);
    if (!b) continue;
    out.push(...translate(block.rows, widest + COL_GAP - b.x0, columnY - b.y1));
    columnY = columnY - (b.y1 - b.y0) - GAP;
  }

  const present = blocks.filter((b) => b.rows.length).map((b) => b.id);
  const missing = SHEET_CHECKLIST.filter((c) => !present.includes(c.id));
  return {
    rows: out,
    report: {
      present,
      missing,
      shortfall: missing.filter((c) => c.required),
    },
  };
}

/** The shortfall as lines of text, for printing on the sheet itself. */
export function shortfallNotes(report: SheetReport): string[] {
  if (!report.shortfall.length) return [];
  return [
    "NOT ON THIS SHEET",
    ...report.shortfall.map((c) => `${c.title} — ${c.because}`),
  ];
}
