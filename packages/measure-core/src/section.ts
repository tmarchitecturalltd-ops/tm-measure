/**
 * A section: the building cut through and looked at sideways.
 *
 * ── Why this is not an elevation with lines on it ─────────────────
 *
 * An elevation is what you see. A section is what you would see if
 * the building were sawn in half -- the floors as slabs, the walls
 * as cut masonry, the roof as a pitch with a ceiling under it --
 * and it is the drawing that says how the building is put
 * together rather than what it looks like.
 *
 * It is also the one a householder application most often wants
 * and Building Regs always does, because every figure that matters
 * for habitability is on it: floor to ceiling, the pitch, the
 * eaves height against the boundary, the headroom at the stair.
 * The practice has been drawing them by hand on every job while
 * this tool produced the two drawings that are easiest.
 *
 * ── What it knows and what it does not ────────────────────────────
 *
 * Everything here comes from figures the brief already carries:
 * storey heights, floor levels, the DPC, the eaves, the ridge, the
 * pitch and the span. That is enough for a general arrangement
 * section -- the shape of the building in the vertical.
 *
 * What it is not is a construction detail. The slab is a slab, not
 * a slab on insulation on hardcore on a membrane; the roof is a
 * pitch, not a rafter at 400 centres with a purlin under it. Those
 * are a different drawing at a different scale, and drawing them
 * from assumptions would be inventing a specification. The notes
 * sheet carries the specification in words, where it can be
 * read and corrected.
 */

import { strokeText, strokeTextWidth } from "./strokeFont.ts";

export type SectionSpec = {
  /** Across the cut, in metres: the span the section looks along. */
  widthM: number;
  storeys: number;
  storeyHeightM?: number;
  /** Top of the wall. */
  eavesM: number;
  /** Apex. Equal to the eaves for a flat roof. */
  ridgeM?: number;
  pitchDeg?: number;
  roof?: "gable" | "hipped" | "flat" | "mono";
  dpcM?: number;
  /** Ground floor level above the DPC. */
  fflAboveDpcM?: number;
  /** Floor and ceiling build-up, which the levels have to allow for. */
  floorThicknessM?: number;
  /** A lower block in the cut: an extension, a wing, an outrigger. */
  wing?: {
    /** Where it starts and stops across the cut. */
    u0: number;
    u1: number;
    eavesM: number;
    ridgeM?: number;
    label?: string;
  };
  name?: string;
  /** EXISTING or PROPOSED, for the title. */
  state?: string;
  /** False on a combined sheet, where the title block says it. */
  scaleNote?: string | false;
  detailLevel?: "plain" | "modern" | "detailed";
};

type Row = string;

const pair = (code: number, value: string | number) => code + "\n" + value;
const MIN_TEXT = 150;

function line(layer: string, a: [number, number], b: [number, number]): Row {
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, (a[0] * 1000).toFixed(1)),
    pair(20, (a[1] * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(11, (b[0] * 1000).toFixed(1)),
    pair(21, (b[1] * 1000).toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(layer: string, at: [number, number], h: number, value: string): Row[] {
  const out: Row[] = [];
  for (const stroke of strokeText(value, at[0] * 1000, at[1] * 1000, h)) {
    for (let i = 0; i < stroke.points.length - 1; i += 1) {
      const [x1, y1] = stroke.points[i];
      const [x2, y2] = stroke.points[i + 1];
      out.push(
        [
          pair(0, "LINE"),
          pair(8, layer),
          pair(10, x1.toFixed(1)),
          pair(20, y1.toFixed(1)),
          pair(30, "0.0"),
          pair(11, x2.toFixed(1)),
          pair(21, y2.toFixed(1)),
          pair(31, "0.0"),
        ].join("\n"),
      );
    }
  }
  return out;
}

/** 45-degree poché between two faces: what "cut through" means. */
function poche(
  layer: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stepM = 0.12,
): Row[] {
  const out: Row[] = [];
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return out;
  for (let o = -h; o < w; o += stepM) {
    const ax = Math.max(x0, x0 + o);
    const ay = y0 + Math.max(0, -o);
    const bx = Math.min(x1, x0 + o + h);
    const by = y0 + Math.min(h, w - o);
    if (bx > ax) out.push(line(layer, [ax, ay], [bx, by]));
  }
  return out;
}

export type SectionView = {
  rows: Row[];
  widthM: number;
  heightM: number;
};

/**
 * The section, as rows ready for a DXF.
 *
 * The origin is the inside face of the left-hand wall at ground
 * level, and y runs upward, which is how every figure on a section
 * is quoted: heights above the finished floor, or above the datum
 * the ground line sets.
 */
/* Named for the drawing rather than the verb: `buildSection` was
 * taken by the older sectionPlan module, and two exports with one
 * name is how a re-export quietly picks the wrong one. */
export function buildSectionView(spec: SectionSpec): SectionView {
  const rows: Row[] = [];
  const W = spec.widthM;
  const storeys = Math.max(1, spec.storeys);
  const storey = spec.storeyHeightM ?? 2.5;
  const dpc = spec.dpcM ?? 0.25;
  const ffl = dpc + (spec.fflAboveDpcM ?? 0.15);
  const eaves = spec.eavesM;
  const ridge = spec.ridgeM ?? eaves;
  const slab = spec.floorThicknessM ?? 0.25;
  const wallT = 0.3;
  const detail = spec.detailLevel ?? "plain";
  const figures = detail !== "plain";

  /* ── The ground, and what the building sits in ─────────────── */
  rows.push(line("A-SECT-GRND", [-1.5, 0], [W + 1.5, 0]));
  /* Foundations as a trench, not a detail: the depth is a
   * specification and this does not know it, so the line is dashed
   * and the notes sheet says what goes in it. */
  for (let x = -wallT; x < W + wallT; x += 0.3) {
    rows.push(line("A-SECT-GRND", [x, -0.9], [Math.min(x + 0.18, W + wallT), -0.9]));
  }

  /* ── The cut walls ─────────────────────────────────────────── */
  const top = eaves;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? -wallT : W;
    const x1 = side === 0 ? 0 : W + wallT;
    rows.push(
      line("A-SECT-WALL", [x0, -0.9], [x0, top]),
      line("A-SECT-WALL", [x1, -0.9], [x1, top]),
      line("A-SECT-WALL", [x0, top], [x1, top]),
    );
    if (detail === "detailed") {
      rows.push(...poche("A-SECT-HATC", x0, 0, x1, top));
    }
  }

  /* ── Floors ────────────────────────────────────────────────── */
  const levels: { y: number; label: string }[] = [];
  for (let f = 0; f < storeys; f += 1) {
    const y = ffl + f * storey;
    levels.push({ y, label: f === 0 ? "GF FFL" : f === 1 ? "FF FFL" : `L${f} FFL` });
    rows.push(
      line("A-SECT-SLAB", [0, y], [W, y]),
      line("A-SECT-SLAB", [0, y - slab], [W, y - slab]),
      line("A-SECT-SLAB", [0, y], [0, y - slab]),
      line("A-SECT-SLAB", [W, y], [W, y - slab]),
    );
    if (detail === "detailed") rows.push(...poche("A-SECT-HATC", 0, y - slab, W, y));

    /* The ceiling over each storey, which is the figure a Building
     * Control officer checks first and the one a loft conversion
     * lives or dies by. */
    const ceiling = y + storey - slab;
    rows.push(line("A-SECT-CEIL", [0, ceiling], [W, ceiling]));
  }

  /* ── The roof ──────────────────────────────────────────────── */
  const roof = spec.roof ?? "gable";
  if (roof === "flat") {
    rows.push(line("A-SECT-ROOF", [-wallT, eaves + 0.15], [W + wallT, eaves + 0.15]));
  } else if (roof === "mono") {
    rows.push(line("A-SECT-ROOF", [-wallT, eaves], [W + wallT, ridge]));
    rows.push(line("A-SECT-CEIL", [0, eaves - 0.1], [W, ridge - 0.1]));
  } else {
    const apex = W / 2;
    rows.push(
      line("A-SECT-ROOF", [-wallT, eaves], [apex, ridge]),
      line("A-SECT-ROOF", [apex, ridge], [W + wallT, eaves]),
    );
    /* The ceiling line, which is what makes it a roof over rooms
     * rather than a triangle: flat across until the slope takes
     * over, at the height a collar would sit. */
    const collar = eaves + (ridge - eaves) * 0.35;
    rows.push(line("A-SECT-CEIL", [0, collar], [W, collar]));
    rows.push(
      line("A-SECT-ROOF", [0, eaves], [apex * 0.72, collar]),
      line("A-SECT-ROOF", [W, eaves], [W - apex * 0.72, collar]),
    );
  }

  /* ── A lower block in the cut ──────────────────────────────── */
  const wing = spec.wing;
  if (wing && wing.u1 > wing.u0) {
    const we = wing.eavesM;
    const wr = wing.ridgeM ?? we;
    rows.push(
      line("A-SECT-WALL", [wing.u1, 0], [wing.u1, we]),
      line("A-SECT-WALL", [wing.u1, 0], [wing.u1 + wallT, 0]),
      line("A-SECT-WALL", [wing.u1 + wallT, -0.9], [wing.u1 + wallT, we]),
      line("A-SECT-WALL", [wing.u1, we], [wing.u1 + wallT, we]),
      line("A-SECT-ROOF", [wing.u0, wr], [wing.u1 + wallT, we]),
      line("A-SECT-SLAB", [wing.u0, ffl], [wing.u1, ffl]),
      line("A-SECT-SLAB", [wing.u0, ffl - slab], [wing.u1, ffl - slab]),
    );
    if (figures && wing.label) {
      /* Inside the block it names, not above it: written over the
       * roof it landed on the level marks running past, and a
       * label sitting on a figure is worse than no label. */
      rows.push(
        ...text(
          "A-SECT-ANNO",
          [
            (wing.u0 + wing.u1) / 2 -
              strokeTextWidth(wing.label, MIN_TEXT) / 2000,
            ffl + 0.5,
          ],
          MIN_TEXT,
          wing.label,
        ),
      );
    }
  }

  /* ── The levels, which is why anyone opens a section ───────── */
  if (figures) {
    const dimX = W + 2.2;
    const marks: { y: number; label: string }[] = [
      { y: 0, label: "GL +0.000" },
      { y: dpc, label: `DPC +${dpc.toFixed(3)}` },
      ...levels.map((l) => ({ y: l.y, label: `${l.label} +${l.y.toFixed(3)}` })),
      { y: eaves, label: `EAVES +${eaves.toFixed(3)}` },
    ];
    if (ridge > eaves) marks.push({ y: ridge, label: `RIDGE +${ridge.toFixed(3)}` });

    for (const m of marks) {
      rows.push(line("A-SECT-DIMS", [-1.2, m.y], [dimX, m.y]));
      rows.push(...text("A-SECT-DIMS", [dimX + 0.2, m.y + 0.08], MIN_TEXT, m.label));
    }

    /* Floor to ceiling, written between the two lines it measures
     * rather than off to the side, because that is the figure
     * being argued about when it is argued about. */
    for (let f = 0; f < storeys; f += 1) {
      const y = ffl + f * storey;
      const clear = storey - slab;
      rows.push(
        ...text(
          "A-SECT-DIMS",
          [W * 0.5 - 1, y + clear / 2],
          MIN_TEXT,
          `${(clear * 1000).toFixed(0)} clear`,
        ),
      );
    }
  }

  /* ── Title ─────────────────────────────────────────────────── */
  const title = (spec.name ?? "SECTION A-A").toUpperCase();
  rows.push(...text("A-SECT-ANNO", [0, -2.1], 200, title));
  if (spec.scaleNote !== false && figures) {
    rows.push(
      ...text("A-SECT-DIMS", [0, -2.6], MIN_TEXT + 20, spec.scaleNote ?? "1:50 @ A3"),
    );
  }
  /*
   * A section is a general arrangement, and a reader has to be
   * able to tell that from a construction detail at a glance --
   * because the two look alike and only one of them is a
   * specification.
   */
  rows.push(
    ...text(
      "A-SECT-ANNO",
      [0, -3.1],
      MIN_TEXT,
      "GENERAL ARRANGEMENT - SEE NOTES FOR SPECIFICATION",
    ),
  );

  // A scale bar, as everywhere else.
  const barY = -4.2;
  rows.push(line("A-SECT-DIMS", [0, barY], [5, barY]));
  for (let i = 0; i <= 5; i += 1) {
    rows.push(line("A-SECT-DIMS", [i, barY - 0.12], [i, barY + 0.12]));
  }
  const label = "5000";
  rows.push(
    ...text(
      "A-SECT-DIMS",
      [2.5 - strokeTextWidth(label, MIN_TEXT) / 2000, barY - 0.55],
      MIN_TEXT,
      label,
    ),
  );

  /* The extent has to include anything beyond the main block, or
   * a sheet laying views out by their stated size overlaps the
   * next drawing with the extension. */
  const right = Math.max(W, wing ? wing.u1 : W);
  return { rows, widthM: right + 6, heightM: ridge + 6 };
}

export function sectionLayerRows(): string[] {
  const layers: [string, number, number][] = [
    ["A-SECT-WALL", 7, 0.5],
    ["A-SECT-SLAB", 7, 0.5],
    ["A-SECT-ROOF", 7, 0.35],
    ["A-SECT-CEIL", 8, 0.18],
    ["A-SECT-GRND", 7, 0.35],
    ["A-SECT-HATC", 8, 0.13],
    ["A-SECT-DIMS", 3, 0.13],
    ["A-SECT-ANNO", 7, 0.13],
  ];
  return layers.flatMap(([name, colour, lw]) => [
    "0\nLAYER",
    "2\n" + name,
    "70\n0",
    "62\n" + colour,
    "370\n" + Math.round(lw * 100),
    "6\nCONTINUOUS",
  ]);
}

export function sectionDxf(spec: SectionSpec): string {
  const { rows } = buildSectionView(spec);
  const layers = sectionLayerRows();
  const count = layers.filter((r) => r === "0\nLAYER").length;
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
      "70\n" + count,
      ...layers,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...rows,
      "0\nENDSEC",
      "0\nEOF",
    ].join("\n") + "\n"
  );
}
