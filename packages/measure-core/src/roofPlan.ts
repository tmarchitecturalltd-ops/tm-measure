/**
 * The roof from above: ridges, hips, valleys and eaves.
 *
 * ── Why it is on the validation list ──────────────────────────────
 *
 * A roof plan is asked for whenever the roof is being altered --
 * a dormer, a loft conversion, a rear addition meeting an existing
 * slope -- because it is the only drawing that shows how the new
 * roof lands on the old one. The elevations show two roofs side by
 * side and say nothing about the valley between them, and a valley
 * is where the water goes.
 *
 * ── Why it comes out of the massing and not a new description ────
 *
 * The blocks already say where every part of the building is and
 * how high. A hipped block has a ridge down its middle and a hip
 * running out to each corner; a gabled one has a ridge and two
 * verges; where two roofs meet, the lower one dies into the higher
 * in a valley. All of that is arithmetic on rectangles already in
 * the brief, so a roof plan drawn from them cannot disagree with
 * the elevations -- which it would, within a week, if it were
 * described separately.
 */

import type { MassBlock } from "./massing.ts";
import { ridgeOf } from "./massing.ts";
import { strokeText, strokeTextWidth } from "./strokeFont.ts";

export type RoofPlanSpec = {
  blocks: MassBlock[];
  storeyHeightM?: number;
  pitchDeg?: number;
  dpcM?: number;
  fflAboveDpcM?: number;
  /** Overhang at the eaves and verge. */
  overhangM?: number;
  name?: string;
  scaleNote?: string | false;
  northDeg?: number;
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
    pair(20, (-a[1] * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(11, (b[0] * 1000).toFixed(1)),
    pair(21, (-b[1] * 1000).toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(layer: string, at: [number, number], h: number, value: string): Row[] {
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

function dashed(layer: string, a: [number, number], b: [number, number]): Row[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const out: Row[] = [];
  const step = 0.45;
  for (let d = 0; d < len; d += step) {
    const t0 = d / len;
    const t1 = Math.min(d + step * 0.55, len) / len;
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

export type RoofPlanView = { rows: Row[]; widthM: number; depthM: number };

/**
 * The roof over one block, in plan.
 *
 * A hip runs out at forty-five degrees in plan whatever the pitch
 * is -- that is what makes it a hip rather than a splay -- so the
 * ridge of a hipped block is inset by half the shorter side at
 * each end, and the hips are the diagonals to the corners. A gable
 * runs the ridge right out to the verge.
 */
/**
 * An eaves edge, minus the parts that oversail another roof.
 *
 * Each block drawing its own full rectangle gave a main roof whose
 * edge ran straight through the outrigger attached to it. Two
 * roofs that meet are one surface, and the line between them is
 * not an eaves -- there is no gutter there and nothing falls off
 * it.
 *
 * The overhang is what crosses: a block's eaves oversail its
 * footprint by 300, and where the neighbour starts, that 300 is
 * over the neighbour's roof rather than over air. So the edge is
 * cut wherever it lies inside another block's footprint, which is
 * interval subtraction on one axis and nothing cleverer.
 */
function clippedEdge(
  layer: string,
  a: [number, number],
  b: [number, number],
  others: MassBlock[],
): Row[] {
  const horizontal = Math.abs(a[1] - b[1]) < 1e-9;
  const from = horizontal ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]);
  const to = horizontal ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]);
  const fixed = horizontal ? a[1] : a[0];

  const cuts: [number, number][] = [];
  for (const o of others) {
    const inOther = horizontal
      ? fixed > o.z0 - 1e-9 && fixed < o.z1 + 1e-9
      : fixed > o.x0 - 1e-9 && fixed < o.x1 + 1e-9;
    if (!inOther) continue;
    const lo = horizontal ? o.x0 : o.z0;
    const hi = horizontal ? o.x1 : o.z1;
    if (hi > from && lo < to) cuts.push([Math.max(lo, from), Math.min(hi, to)]);
  }
  cuts.sort((p, q) => p[0] - q[0]);

  const rows: Row[] = [];
  let at = from;
  for (const [lo, hi] of cuts) {
    if (lo > at + 0.01) {
      rows.push(
        line(
          layer,
          horizontal ? [at, fixed] : [fixed, at],
          horizontal ? [lo, fixed] : [fixed, lo],
        ),
      );
    }
    at = Math.max(at, hi);
  }
  if (to > at + 0.01) {
    rows.push(
      line(
        layer,
        horizontal ? [at, fixed] : [fixed, at],
        horizontal ? [to, fixed] : [fixed, to],
      ),
    );
  }
  return rows;
}

function roofOf(b: MassBlock, overhang: number, others: MassBlock[] = []): Row[] {
  const rows: Row[] = [];
  const x0 = b.x0 - overhang;
  const x1 = b.x1 + overhang;
  const z0 = b.z0 - overhang;
  const z1 = b.z1 + overhang;
  const w = x1 - x0;
  const d = z1 - z0;
  const roof = b.roof ?? "gable";

  // The eaves, which is the edge of the roof whatever is above it.
  rows.push(
    ...clippedEdge("A-ROOF-EDGE", [x0, z0], [x1, z0], others),
    ...clippedEdge("A-ROOF-EDGE", [x1, z0], [x1, z1], others),
    ...clippedEdge("A-ROOF-EDGE", [x0, z1], [x1, z1], others),
    ...clippedEdge("A-ROOF-EDGE", [x0, z0], [x0, z1], others),
  );

  if (roof === "flat") {
    /* A flat roof falls somewhere, and where it falls is the only
     * thing a roof plan has to say about it. */
    rows.push(...dashed("A-ROOF-FALL", [x0 + w / 2, z0 + 0.3], [x0 + w / 2, z1 - 0.3]));
    return rows;
  }

  const alongX = (b.ridgeAxis ?? (b.x1 - b.x0 >= b.z1 - b.z0 ? "x" : "z")) === "x";
  const halfShort = (alongX ? d : w) / 2;

  if (alongX) {
    const zc = (z0 + z1) / 2;
    const inset = roof === "hipped" ? halfShort : 0;
    rows.push(line("A-ROOF-RIDG", [x0 + inset, zc], [x1 - inset, zc]));
    if (roof === "hipped") {
      rows.push(
        line("A-ROOF-HIP", [x0, z0], [x0 + inset, zc]),
        line("A-ROOF-HIP", [x0, z1], [x0 + inset, zc]),
        line("A-ROOF-HIP", [x1, z0], [x1 - inset, zc]),
        line("A-ROOF-HIP", [x1, z1], [x1 - inset, zc]),
      );
    }
  } else {
    const xc = (x0 + x1) / 2;
    const inset = roof === "hipped" ? halfShort : 0;
    rows.push(line("A-ROOF-RIDG", [xc, z0 + inset], [xc, z1 - inset]));
    if (roof === "hipped") {
      rows.push(
        line("A-ROOF-HIP", [x0, z0], [xc, z0 + inset]),
        line("A-ROOF-HIP", [x1, z0], [xc, z0 + inset]),
        line("A-ROOF-HIP", [x0, z1], [xc, z1 - inset]),
        line("A-ROOF-HIP", [x1, z1], [xc, z1 - inset]),
      );
    }
  }
  return rows;
}

/**
 * Where a lower roof dies into a higher wall.
 *
 * Not a valley in the strict sense -- that is two slopes meeting
 * -- but it is the line a roof plan has to show and the line the
 * water runs along, and on these buildings it is almost always an
 * abutment: a single-storey addition against the back of a
 * two-storey house.
 *
 * Drawn where the lower block's outline crosses the higher one's,
 * which is a rectangle overlap and nothing cleverer.
 */
function abutments(blocks: MassBlock[], eaves: (b: MassBlock) => number): Row[] {
  const rows: Row[] = [];
  for (const low of blocks) {
    for (const high of blocks) {
      if (low === high) continue;
      if (eaves(high) <= eaves(low) + 0.3) continue;
      const x0 = Math.max(low.x0, high.x0);
      const x1 = Math.min(low.x1, high.x1);
      const z0 = Math.max(low.z0, high.z0);
      const z1 = Math.min(low.z1, high.z1);
      // Touching along an edge, not overlapping in area.
      const touchesInZ = Math.abs(low.z0 - high.z1) < 0.4 || Math.abs(low.z1 - high.z0) < 0.4;
      const touchesInX = Math.abs(low.x0 - high.x1) < 0.4 || Math.abs(low.x1 - high.x0) < 0.4;
      if (touchesInZ && x1 > x0) {
        const z = Math.abs(low.z0 - high.z1) < 0.4 ? low.z0 : low.z1;
        rows.push(line("A-ROOF-ABUT", [x0, z], [x1, z]));
      } else if (touchesInX && z1 > z0) {
        const x = Math.abs(low.x0 - high.x1) < 0.4 ? low.x0 : low.x1;
        rows.push(line("A-ROOF-ABUT", [x, z0], [x, z1]));
      }
    }
  }
  return rows;
}

export function buildRoofPlan(spec: RoofPlanSpec): RoofPlanView {
  const rows: Row[] = [];
  const blocks = spec.blocks;
  if (!blocks.length) return { rows, widthM: 0, depthM: 0 };

  const overhang = spec.overhangM ?? 0.3;
  const storey = spec.storeyHeightM ?? 2.5;
  const ffl = (spec.dpcM ?? 0.25) + (spec.fflAboveDpcM ?? 0.15);
  const pitch = spec.pitchDeg ?? 35;
  const eavesOf = (b: MassBlock) =>
    b.eavesM ?? ffl + storey * Math.max(1, b.storeys);

  /* Lowest first, so a higher roof is drawn over a lower one --
   * the same rule the elevations use, and for the same reason:
   * there is no depth in a line drawing. */
  const order = [...blocks].sort((a, b) => eavesOf(a) - eavesOf(b));
  for (const b of order) {
    rows.push(...roofOf(b, overhang, blocks.filter((o) => o !== b)));
  }
  rows.push(...abutments(blocks, eavesOf));

  const x0 = Math.min(...blocks.map((b) => b.x0)) - overhang;
  const x1 = Math.max(...blocks.map((b) => b.x1)) + overhang;
  const z0 = Math.min(...blocks.map((b) => b.z0)) - overhang;
  const z1 = Math.max(...blocks.map((b) => b.z1)) + overhang;

  const detail = spec.detailLevel ?? "plain";
  if (detail !== "plain") {
    /* The pitch, written once per block rather than on every
     * slope: four identical figures around one roof is four
     * chances to disagree with each other. */
    for (const b of order) {
      if ((b.roof ?? "gable") === "flat") continue;
      const cx = (b.x0 + b.x1) / 2;
      const cz = (b.z0 + b.z1) / 2;
      const label = `${pitch.toFixed(0)}°`;
      rows.push(
        ...text(
          "A-ROOF-ANNO",
          [cx - strokeTextWidth(label, MIN_TEXT) / 2000, cz],
          MIN_TEXT,
          label,
        ),
      );
      const h = ridgeOf(b, eavesOf(b), pitch);
      rows.push(
        ...text(
          "A-ROOF-ANNO",
          [cx - 1, cz + 0.5],
          MIN_TEXT,
          `RIDGE +${h.toFixed(3)}`,
        ),
      );
    }
  }

  // North, as on the block plan.
  const nx = x1 + 2;
  const nz = z0 + 1.2;
  const r = (-(spec.northDeg ?? 0) * Math.PI) / 180;
  const tip: [number, number] = [nx + Math.sin(r) * 1.4, nz - Math.cos(r) * 1.4];
  rows.push(
    line("A-ROOF-ANNO", [nx, nz], tip),
    ...text("A-ROOF-ANNO", [nx - 0.25, nz + 0.7], MIN_TEXT, "N"),
  );

  const title = (spec.name ?? "ROOF PLAN").toUpperCase();
  rows.push(...text("A-ROOF-ANNO", [x0, z1 + 1.6], 200, title));
  if (spec.scaleNote !== false) {
    rows.push(
      ...text("A-ROOF-ANNO", [x0, z1 + 2.5], MIN_TEXT, spec.scaleNote ?? "1:100 @ A3"),
    );
  }

  const barZ = z1 + 3.6;
  rows.push(line("A-ROOF-DIMS", [x0, barZ], [x0 + 5, barZ]));
  for (let i = 0; i <= 5; i += 1) {
    rows.push(line("A-ROOF-DIMS", [x0 + i, barZ - 0.2], [x0 + i, barZ + 0.2]));
  }
  rows.push(...text("A-ROOF-DIMS", [x0 + 2.2, barZ + 0.9], MIN_TEXT, "5000"));

  return { rows, widthM: x1 - x0 + 5, depthM: z1 - z0 + 5 };
}

export function roofPlanLayerRows(): string[] {
  const layers: [string, number, number][] = [
    ["A-ROOF-EDGE", 7, 0.5],
    ["A-ROOF-RIDG", 7, 0.35],
    ["A-ROOF-HIP", 7, 0.25],
    ["A-ROOF-ABUT", 1, 0.35],
    ["A-ROOF-FALL", 8, 0.18],
    ["A-ROOF-DIMS", 3, 0.13],
    ["A-ROOF-ANNO", 7, 0.13],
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

export function roofPlanDxf(spec: RoofPlanSpec): string {
  const { rows } = buildRoofPlan(spec);
  const layers = roofPlanLayerRows();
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
