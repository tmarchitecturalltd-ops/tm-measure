/**
 * The block plan: the building on its plot, at 1:500.
 *
 * ── What this is, and what it deliberately is not ─────────────────
 *
 * A planning application needs two site drawings, and they are
 * different things:
 *
 *   location plan  1:1250, the streets around, showing where in
 *                  the world this is. Drawn on an Ordnance Survey
 *                  base, which is licensed data. We cannot make
 *                  one. Nothing here pretends to.
 *
 *   block plan     1:500, the plot and what stands on it, with the
 *                  proposal marked. That is the building we have
 *                  just drawn, on a boundary somebody measured or
 *                  stepped out, and it is entirely ours to make.
 *
 * So this is half the job, and saying which half matters more than
 * doing it. A drawing labelled "site plan" that is really a block
 * plan gets an application invalidated at the duty desk, and the
 * applicant is told to come back in three weeks -- a failure that
 * costs a month and looks, from the client's side, like
 * incompetence rather than a missing licence.
 *
 * ── Why the boundary is asked for rather than guessed ─────────────
 *
 * A footprint tells you where the house is. Nothing in it says
 * where the plot ends -- that is in the deeds, or on a Promap
 * extract, or in the fence somebody paced out. Offsets from the
 * building are available where they are known and a note where
 * they are not, because a boundary drawn at a plausible distance
 * is a boundary drawn in the wrong place, and on a block plan the
 * distance from the proposal to the boundary is the single figure
 * an officer looks at first.
 */

import type { MassBlock } from "./massing.ts";
import { strokeText, strokeTextWidth } from "./strokeFont.ts";

export type PlotBoundary = {
  /** Metres of garden beyond the building, where it is known. */
  frontM?: number;
  rearM?: number;
  leftM?: number;
  rightM?: number;
};

export type BlockPlanSpec = {
  blocks: MassBlock[];
  /** Blocks that are the proposal rather than the existing house. */
  proposedIds?: string[];
  boundary?: PlotBoundary;
  /** Degrees clockwise from the top of the sheet to true north. */
  northDeg?: number;
  name?: string;
  scaleNote?: string;
};

type Row = string;

const pair = (code: number, value: string | number) => code + "\n" + value;

/* Everything is in millimetres on the paper's own terms, the same
 * as the elevations, and y is negated for CAD's upward axis. */
function line(layer: string, a: [number, number], b: [number, number]): Row {
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, (a[0] * 1000).toFixed(1)),
    pair(20, (-a[1] * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(11, (b[0] * 1000).toFixed(1)),
    pair(21, (-b[1] * 1000).toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(layer: string, at: [number, number], h: number, value: string): Row[] {
  /* Lettering as geometry, for the reason the elevations do it:
   * a DXF TEXT entity is a request for a font the reader may not
   * have, and a drawing that depends on one is a drawing that
   * arrives blank somewhere. */
  const out: Row[] = [];
  for (const stroke of strokeText(value, at[0] * 1000, -at[1] * 1000, h)) {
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

/** Dashes along a line, for a boundary that is not a wall. */
function dashed(layer: string, a: [number, number], b: [number, number]): Row[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const step = 1.2;
  const out: Row[] = [];
  for (let d = 0; d < len; d += step) {
    const t0 = d / len;
    const t1 = Math.min(d + step * 0.6, len) / len;
    out.push(
      line(
        layer,
        [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0],
        [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1],
      ),
    );
  }
  return out;
}

export type BlockPlan = {
  rows: Row[];
  widthM: number;
  depthM: number;
  /** Set when the boundary was not given and had to be left out. */
  boundaryKnown: boolean;
};

/**
 * The plot, the building, the proposal and a north point.
 *
 * At 1:500 a house is 20 mm across on the paper, so this carries
 * almost nothing: an outline, a hatch on what is new, the
 * distances to the boundary, north, and a scale bar. Anything more
 * is illegible at that size, and a block plan crowded with detail
 * is one an officer has to squint at to find the thing they are
 * looking for -- which is how far the proposal sits from next
 * door.
 */
export function buildBlockPlan(spec: BlockPlanSpec): BlockPlan {
  const rows: Row[] = [];
  const blocks = spec.blocks;
  if (!blocks.length) {
    return { rows, widthM: 0, depthM: 0, boundaryKnown: false };
  }

  const bw = Math.max(...blocks.map((b) => b.x1));
  const bd = Math.max(...blocks.map((b) => b.z1));

  const b = spec.boundary ?? {};
  const known =
    b.frontM != null || b.rearM != null || b.leftM != null || b.rightM != null;
  /* Where a side is not known the plot stops at the building, and
   * the note says so. A metre of invented garden is a metre of
   * invented argument about overlooking. */
  const front = b.frontM ?? 0;
  const rear = b.rearM ?? 0;
  const left = b.leftM ?? 0;
  const right = b.rightM ?? 0;

  const x0 = -left;
  const x1 = bw + right;
  const z0 = -front;
  const z1 = bd + rear;

  if (known) {
    const c: [number, number][] = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    for (let i = 0; i < 4; i += 1) {
      rows.push(...dashed("A-SITE-BDY", c[i], c[(i + 1) % 4]));
    }
  }

  const proposed = new Set(spec.proposedIds ?? []);
  for (const blk of blocks) {
    const c: [number, number][] = [
      [blk.x0, blk.z0],
      [blk.x1, blk.z0],
      [blk.x1, blk.z1],
      [blk.x0, blk.z1],
    ];
    const layer = proposed.has(blk.id) ? "A-SITE-NEW" : "A-SITE-BLDG";
    for (let i = 0; i < 4; i += 1) {
      rows.push(line(layer, c[i], c[(i + 1) % 4]));
    }
    /* The proposal is hatched rather than labelled: at 1:500 a
     * leader and a word take more paper than the extension does. */
    if (proposed.has(blk.id)) {
      const step = 0.8;
      const w = blk.x1 - blk.x0;
      const d = blk.z1 - blk.z0;
      for (let o = -d; o < w; o += step) {
        const ax = Math.max(blk.x0, blk.x0 + o);
        const az = blk.z0 + Math.max(0, -o);
        const bx = Math.min(blk.x1, blk.x0 + o + d);
        const bz = blk.z0 + Math.min(d, w - o);
        if (bx > ax) rows.push(line("A-SITE-NEW", [ax, az], [bx, bz]));
      }
    }
  }

  /* The figures an officer reads first: how far the building sits
   * from each boundary that is known. */
  const H = 0.9;
  const note = (at: [number, number], value: string) =>
    rows.push(...text("A-SITE-DIMS", at, H * 1000, value));
  /* In the gap each one measures, not on the thing at its edge.
   * Written at the boundary they sat on the boundary line, and
   * written at the building they sat on the extension -- both
   * times illegible in exactly the place the figure matters. */
  const mm = (m: number) => `${(m * 1000).toFixed(0)}`;
  if (b.leftM != null) note([x0 + left / 2 - 0.9, bd / 2], mm(b.leftM));
  if (b.rightM != null) note([bw + right / 2 - 0.9, bd / 2], mm(b.rightM));
  if (b.frontM != null) note([bw / 2 - 0.9, z0 + front / 2], mm(b.frontM));
  if (b.rearM != null) note([bw / 2 - 0.9, bd + rear / 2], mm(b.rearM));

  /* North, as an arrow rather than a compass rose: at this size a
   * rose is a smudge. */
  const nx = x1 + 2.5;
  const nz = z0 + 1.5;
  const r = (-(spec.northDeg ?? 0) * Math.PI) / 180;
  const tip: [number, number] = [nx + Math.sin(r) * 1.6, nz - Math.cos(r) * 1.6];
  rows.push(
    line("A-SITE-ANNO", [nx, nz], tip),
    line("A-SITE-ANNO", tip, [nx + Math.sin(r + 2.6) * 0.5 + (tip[0] - nx) * 0.7, nz - Math.cos(r + 2.6) * 0.5 + (tip[1] - nz) * 0.7]),
    line("A-SITE-ANNO", tip, [nx + Math.sin(r - 2.6) * 0.5 + (tip[0] - nx) * 0.7, nz - Math.cos(r - 2.6) * 0.5 + (tip[1] - nz) * 0.7]),
  );
  rows.push(...text("A-SITE-ANNO", [nx - 0.3, nz + 0.9], H * 1000, "N"));

  const title = spec.name ?? "BLOCK PLAN";
  rows.push(...text("A-SITE-ANNO", [x0, z1 + 2.2], 1600, title));
  rows.push(
    ...text("A-SITE-ANNO", [x0, z1 + 3.6], H * 1000, spec.scaleNote ?? "1:500 @ A3"),
  );
  if (!known) {
    /*
     * The missing half, on the drawing rather than in a covering
     * email. A block plan with no boundary on it looks finished,
     * and the person who has to notice is the one holding the
     * paper at the planning desk.
     */
    const msg = "SITE BOUNDARY NOT SURVEYED - NOT FOR SUBMISSION";
    rows.push(...text("A-SITE-ANNO", [x0, z1 + 5.0], H * 1000, msg));
  }

  // Scale bar: 10 m in 2 m divisions, which is 20 mm at 1:500.
  const barZ = z1 + 6.4;
  rows.push(line("A-SITE-DIMS", [x0, barZ], [x0 + 10, barZ]));
  for (let i = 0; i <= 5; i += 1) {
    rows.push(line("A-SITE-DIMS", [x0 + i * 2, barZ - 0.4], [x0 + i * 2, barZ + 0.4]));
  }
  const label = "10m";
  rows.push(
    ...text(
      "A-SITE-DIMS",
      [x0 + 5 - strokeTextWidth(label, H * 1000) / 2000, barZ + 1.4],
      H * 1000,
      label,
    ),
  );

  return {
    rows,
    widthM: x1 - x0,
    depthM: z1 - z0,
    boundaryKnown: known,
  };
}

/** The layer table a block plan needs. */
export function blockPlanLayerRows(): string[] {
  const layers: [string, number, number][] = [
    ["A-SITE-BDY", 2, 0.5],
    ["A-SITE-BLDG", 7, 0.35],
    ["A-SITE-NEW", 1, 0.35],
    ["A-SITE-DIMS", 3, 0.13],
    ["A-SITE-ANNO", 7, 0.13],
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

/** A block plan as a DXF, in the same shape as the other sheets. */
export function blockPlanDxf(spec: BlockPlanSpec): string {
  const { rows } = buildBlockPlan(spec);
  const layers = blockPlanLayerRows();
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
