/**
 * The things a submission needs that a drawing of the house does not
 * contain: dimension chains, a north point, levels, a schedule, and
 * the block plan a council will not validate an application without.
 */

import type { Pt } from "./splitRooms.ts";

export type XLine = { a: Pt; b: Pt };
export type XText = { at: Pt; text: string; heightMm: number };

/**
 * A chain of dimensions along one edge of a plan.
 *
 * A plan with one overall figure on it tells a builder the house is
 * 7 m wide and nothing else. A chain gives every room in turn, which
 * is what gets set out on site, and the overall underneath it as the
 * check that the parts add up.
 */
export function dimensionChain(
  stops: number[],
  along: "x" | "z",
  at: number,
  offsetM = 0.6,
): { lines: XLine[]; texts: XText[] } {
  const lines: XLine[] = [];
  const texts: XText[] = [];
  /*
   * Merge stops that are nearly the same point.
   *
   * Every wall end became a dimension, so a plan with seventy wall
   * fragments produced a ladder of seventy figures stacked down the
   * side of the sheet -- unreadable, and not what anyone would set
   * out from. Anything within 300 mm of the previous stop is the
   * same place as far as a dimension is concerned, and runs shorter
   * than that are not dimensioned at all.
   */
  const raw = [...new Set(stops.map((v) => Number(v.toFixed(3))))].sort(
    (a, b) => a - b,
  );
  const sorted: number[] = [];
  for (const v of raw) {
    if (!sorted.length || v - sorted[sorted.length - 1] >= 0.3) sorted.push(v);
  }
  if (sorted.length > 14) {
    // Still too many: keep the ends and the widest spans between.
    const spans = sorted
      .slice(0, -1)
      .map((v, i) => ({ v, span: sorted[i + 1] - v }))
      .sort((a, b) => b.span - a.span)
      .slice(0, 12)
      .map((x) => x.v);
    const kept = new Set([sorted[0], sorted[sorted.length - 1], ...spans]);
    sorted.splice(0, sorted.length, ...[...kept].sort((a, b) => a - b));
  }
  if (sorted.length < 2) return { lines, texts };

  const pt = (v: number, off: number): Pt =>
    along === "x" ? { x: v, z: at + off } : { x: at + off, z: v };

  // The run itself, with a tick at every stop.
  lines.push({ a: pt(sorted[0], offsetM), b: pt(sorted[sorted.length - 1], offsetM) });
  for (const v of sorted) {
    lines.push({ a: pt(v, offsetM - 0.12), b: pt(v, offsetM + 0.12) });
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const span = sorted[i + 1] - sorted[i];
    if (span < 0.25) continue;
    texts.push({
      at: pt((sorted[i] + sorted[i + 1]) / 2 - 0.25, offsetM + 0.18),
      text: (span * 1000).toFixed(0),
      heightMm: 110,
    });
  }

  // Overall, on its own line below the chain.
  const overall = sorted[sorted.length - 1] - sorted[0];
  lines.push({
    a: pt(sorted[0], offsetM + 0.7),
    b: pt(sorted[sorted.length - 1], offsetM + 0.7),
  });
  texts.push({
    at: pt((sorted[0] + sorted[sorted.length - 1]) / 2 - 0.3, offsetM + 0.88),
    text: (overall * 1000).toFixed(0),
    heightMm: 130,
  });

  return { lines, texts };
}

/**
 * A north point.
 *
 * Every planning drawing carries one, and on a proposal it is not
 * decoration: which way a rear extension faces decides overshadowing,
 * and the elevations are named from it.
 */
export function northPoint(
  centre: Pt,
  radiusM: number,
  gardenFace: "north" | "south" | "east" | "west",
): { lines: XLine[]; texts: XText[] } {
  /*
   * The garden face tells us which way is north.
   *
   * elevation.ts calls the +z face "front" and Charlie nominates
   * which compass face the garden is on, so north follows from the
   * two. Guessing it, or leaving the arrow pointing up the sheet
   * regardless, would make the one symbol on the drawing that is
   * meant to be absolute into decoration.
   */
  const bearing: Record<typeof gardenFace, number> = {
    north: 180,
    south: 0,
    east: 270,
    west: 90,
  };
  const a = ((bearing[gardenFace] + 180) * Math.PI) / 180;
  const tip = {
    x: centre.x + Math.sin(a) * radiusM,
    z: centre.z - Math.cos(a) * radiusM,
  };
  const back = {
    x: centre.x - Math.sin(a) * radiusM * 0.7,
    z: centre.z + Math.cos(a) * radiusM * 0.7,
  };
  const side = (s: number): Pt => ({
    x: centre.x + Math.cos(a) * radiusM * 0.35 * s,
    z: centre.z + Math.sin(a) * radiusM * 0.35 * s,
  });

  const lines: XLine[] = [
    { a: tip, b: side(1) },
    { a: side(1), b: back },
    { a: back, b: side(-1) },
    { a: side(-1), b: tip },
  ];
  // The circle, as a polygon: a DXF R12 circle is another entity
  // type and this costs nothing.
  const steps = 24;
  for (let i = 0; i < steps; i += 1) {
    const t0 = (i / steps) * Math.PI * 2;
    const t1 = ((i + 1) / steps) * Math.PI * 2;
    lines.push({
      a: {
        x: centre.x + Math.cos(t0) * radiusM * 1.25,
        z: centre.z + Math.sin(t0) * radiusM * 1.25,
      },
      b: {
        x: centre.x + Math.cos(t1) * radiusM * 1.25,
        z: centre.z + Math.sin(t1) * radiusM * 1.25,
      },
    });
  }

  return {
    lines,
    texts: [
      {
        at: { x: tip.x - 0.12, z: tip.z - 0.35 },
        text: "N",
        heightMm: 200,
      },
    ],
  };
}

/** Insulation, drawn as the looping batt symbol it is on a section. */
export function insulationHatch(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): XLine[] {
  const out: XLine[] = [];
  const thickness = Math.abs(y1 - y0);
  const step = Math.max(thickness * 0.8, 0.05);
  let up = true;
  for (let x = x0; x < x1; x += step, up = !up) {
    const nx = Math.min(x + step, x1);
    out.push(
      { a: { x, z: up ? y0 : y1 }, b: { x: (x + nx) / 2, z: up ? y1 : y0 } },
      { a: { x: (x + nx) / 2, z: up ? y1 : y0 }, b: { x: nx, z: up ? y0 : y1 } },
    );
  }
  return out;
}

export type ScheduleRow = {
  ref: string;
  kind: "Door" | "Window";
  widthMm: number;
  heightMm: number;
  elevation: string;
  note: string;
};

/**
 * The window and door schedule, as lines of text for the sheet.
 *
 * A builder prices openings off a schedule, not by measuring the
 * elevation, and Building Control reads the U-values off it. The
 * references are the ones already printed under each opening, which
 * is what makes it a schedule rather than a second list.
 */
export function scheduleLines(rows: ScheduleRow[]): string[] {
  if (!rows.length) return [];
  const out = ["WINDOW AND DOOR SCHEDULE"];
  out.push("REF    TYPE     WIDTH   HEIGHT  ELEVATION        NOTES");
  for (const r of rows) {
    out.push(
      `${r.ref.padEnd(6)} ${r.kind.padEnd(8)} ${String(r.widthMm).padEnd(7)} ${String(
        r.heightMm,
      ).padEnd(7)} ${r.elevation.padEnd(16)} ${r.note}`,
    );
  }
  out.push(
    "All new windows and doors to achieve the U-values in Part L above. " +
      "Glazing to critical locations to BS 6206. Trickle vents to all new windows.",
  );
  return out;
}

/**
 * A block plan of the plot, drawn from the figures on the form.
 *
 * ── Why this is "indicative" and will stay that way ───────────────
 *
 * A council wants a location plan at 1:1250 and a block plan at
 * 1:500, both on an up-to-date Ordnance Survey base. That base is
 * licensed: it has to be bought, per site, from OS or a reseller. No
 * amount of drawing code produces one, and a plan that looks like an
 * OS extract but is not will be rejected -- or worse, accepted and
 * built from.
 *
 * So this draws what the office does know: the house, the extension,
 * the plot from the boundary distances Charlie has already typed for
 * the compliance check, and a north point. It is labelled as
 * indicative and it says on its face that the licensed plan must be
 * bought before submission. That turns a missing drawing into a
 * drafted one with a known gap, which is the honest version.
 */
export function blockPlan(
  footprint: Pt[],
  extension: Pt[] | null,
  plot: { rearBoundaryM?: number; sideBoundaryM?: number; plotAreaM2?: number },
): { lines: XLine[]; texts: XText[]; note: string[] } {
  const lines: XLine[] = [];
  const texts: XText[] = [];
  if (footprint.length < 3) {
    return { lines, texts, note: [] };
  }

  const xs = footprint.map((p) => p.x);
  const zs = footprint.map((p) => p.z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);

  const side = plot.sideBoundaryM ?? 2;
  const rear = plot.rearBoundaryM ?? 10;
  const front = 6;

  const b = {
    x0: minX - side,
    x1: maxX + side,
    z0: minZ - front,
    z1: maxZ + rear,
  };
  lines.push(
    { a: { x: b.x0, z: b.z0 }, b: { x: b.x1, z: b.z0 } },
    { a: { x: b.x1, z: b.z0 }, b: { x: b.x1, z: b.z1 } },
    { a: { x: b.x1, z: b.z1 }, b: { x: b.x0, z: b.z1 } },
    { a: { x: b.x0, z: b.z1 }, b: { x: b.x0, z: b.z0 } },
  );

  const ring = (poly: Pt[]) => {
    for (let i = 0; i < poly.length; i += 1) {
      lines.push({ a: poly[i], b: poly[(i + 1) % poly.length] });
    }
  };
  ring(footprint);
  if (extension?.length) ring(extension);

  texts.push(
    { at: { x: b.x0, z: b.z1 + 0.8 }, text: "BLOCK PLAN 1:500 (INDICATIVE)", heightMm: 220 },
    {
      at: { x: (b.x0 + b.x1) / 2 - 1, z: b.z1 + 0.4 },
      text: `${(b.x1 - b.x0).toFixed(1)} m x ${(b.z1 - b.z0).toFixed(1)} m`,
      heightMm: 130,
    },
  );

  return {
    lines,
    texts,
    note: [
      "BLOCK AND LOCATION PLANS",
      "The block plan is drawn from the boundary distances recorded on the",
      "survey and is indicative only. A location plan at 1:1250 and a block",
      "plan at 1:500 on an up-to-date Ordnance Survey base must be purchased",
      "and submitted with the application; a council will not validate without",
      "them. Boundary positions to be confirmed against the title plan.",
    ],
  };
}
