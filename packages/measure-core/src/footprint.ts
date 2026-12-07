/**
 * A traced plan, as the blocks a building is made of.
 *
 * ── What this is for ──────────────────────────────────────────────
 *
 * The importer reads a client's PDF into walls and rooms, and the
 * massing model draws buildings made of rectangles. Between them
 * was nothing: an imported plan produced a floor plan and the
 * elevations still drew a box around it, so the one job that
 * arrives knowing the building's real shape was the one that threw
 * it away.
 *
 * ── Why rooms and not walls ───────────────────────────────────────
 *
 * The obvious route is to find the external wall loop and take
 * that as the outline. It is also the brittle one: a traced wall
 * is a line with a gap at every door, a stray tick from a
 * dimension arrow, and a thickness that wanders, so "the outer
 * cycle of the wall graph" is a question about noise as much as
 * about the building.
 *
 * The rooms are already past that. By the time the importer has
 * split faces out of the wall lines it has bridged the openings,
 * dropped the furniture and thrown away what did not close, and
 * what is left is a set of polygons that really are the inside of
 * the building. The footprint is their union, and a union of
 * polygons is arithmetic rather than judgement.
 *
 * ── Why slabs ─────────────────────────────────────────────────────
 *
 * A rectilinear region cuts exactly into rectangles along the
 * coordinates its own corners sit on. Take every x the outline
 * turns at, every z likewise, and the grid they make has cells
 * that are each wholly inside or wholly outside. Merge the ones
 * that are inside and the answer is a small number of rectangles
 * that tile the building: two for an L, three for a T, one for a
 * box. No fitting, no tolerance, no "close enough" -- the only
 * approximation is the snap at the start, where a traced 6.004 and
 * 5.997 become the same wall.
 */

import type { MassBlock } from "./massing.ts";

export type FootprintRoom = {
  outline: { x: number; z: number }[];
  areaM2?: number;
};

export type FootprintOptions = {
  /**
   * Coordinates closer than this are the same coordinate.
   *
   * A traced plan is drawn by a person: two walls meant to line up
   * will be a few millimetres apart, and left alone each one
   * splits the grid again and the building comes back as forty
   * slivers. 150 is wider than any real step in a wall and
   * narrower than any real jog.
   */
  snapM?: number;
  /** Below this, a cell is a tracing artefact rather than a room. */
  minBlockM2?: number;
  storeys?: number;
};

/** Is a point inside this polygon? Ray casting, which is enough here. */
function inside(poly: { x: number; z: number }[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) {
      hit = !hit;
    }
  }
  return hit;
}

/** Unique, sorted, with anything within the snap treated as one. */
function axis(values: number[], snap: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (!out.length || v - out[out.length - 1] > snap) out.push(v);
  }
  return out;
}

/**
 * The building's footprint, as blocks.
 *
 * Returned in the massing model's coordinates: x across what will
 * be the front, z away from the viewer, both starting at zero.
 * Which edge is actually the front is not something a floor plan
 * knows -- the drawing could be any way up -- so the caller says,
 * and the default is the longest side of the bounding box, which
 * is right far more often than it is wrong for a house.
 */
export function blocksFromRooms(
  rooms: FootprintRoom[],
  opts: FootprintOptions = {},
): MassBlock[] {
  return blocksFromFloors([rooms], { ...opts, storeys: opts.storeys ?? 1 }).map(
    (b) => ({ ...b, storeys: opts.storeys ?? 2 }),
  );
}

/**
 * The footprint of a building traced floor by floor.
 *
 * ── Why this cannot be done after the fact ───────────────────────
 *
 * The first version decomposed the ground floor into rectangles
 * and then asked, of each one, whether there was a floor above it.
 * That is the wrong order, and it showed up on the commonest shape
 * there is: an L tiles into a full-depth strip down one side plus
 * the rest, and that strip runs under both the two-storey part of
 * the house and the single-storey bit beyond it. Asked whether it
 * had a floor above, the honest answer was "most of me", so the
 * outrigger came back two storeys high.
 *
 * The number of floors over a piece of ground is a property of the
 * ground, not of a rectangle somebody drew over it afterwards. So
 * the grid is built from every floor's corners at once, each cell
 * is counted, and only cells with the same count are merged. A
 * block then means one thing: this area, this many storeys.
 */
export function blocksFromFloors(
  floors: FootprintRoom[][],
  opts: FootprintOptions = {},
): MassBlock[] {
  const snap = opts.snapM ?? 0.15;
  const minArea = opts.minBlockM2 ?? 1.5;

  const perFloor = floors.map((f) =>
    f.map((r) => r.outline).filter((o) => o.length >= 3),
  );
  const polys = perFloor.flat();
  if (!polys.length) return [];

  const xs = axis(polys.flatMap((p) => p.map((v) => v.x)), snap);
  const zs = axis(polys.flatMap((p) => p.map((v) => v.z)), snap);
  if (xs.length < 2 || zs.length < 2) return [];

  /*
   * Which cells are building. A cell is wholly in or wholly out,
   * because the grid is built from the corners the outlines turn
   * at, so one sample at the middle settles it.
   */
  const height: number[][] = [];
  for (let i = 0; i < xs.length - 1; i += 1) {
    height[i] = [];
    const cx = (xs[i] + xs[i + 1]) / 2;
    for (let j = 0; j < zs.length - 1; j += 1) {
      const cz = (zs[j] + zs[j + 1]) / 2;
      height[i][j] = perFloor.filter((f) => f.some((p) => inside(p, cx, cz))).length;
    }
  }

  /*
   * Merge. Down each column first, then across: a run of columns
   * whose filled cells start and stop at the same place is one
   * rectangle, which is what turns a hundred cells back into the
   * two blocks of an L.
   */
  type Run = { j0: number; j1: number; storeys: number };
  const runsPerColumn: Run[][] = height.map((col) => {
    const runs: Run[] = [];
    let start = -1;
    for (let j = 0; j <= col.length; j += 1) {
      const h = j < col.length ? col[j] : 0;
      const same = start >= 0 && h === col[start];
      if (start >= 0 && !same) {
        runs.push({ j0: start, j1: j, storeys: col[start] });
        start = -1;
      }
      if (h > 0 && start < 0) start = j;
    }
    return runs;
  });

  const used = runsPerColumn.map((runs) => runs.map(() => false));
  const blocks: MassBlock[] = [];
  let n = 0;

  for (let i = 0; i < runsPerColumn.length; i += 1) {
    for (let r = 0; r < runsPerColumn[i].length; r += 1) {
      if (used[i][r]) continue;
      const run = runsPerColumn[i][r];
      let last = i;
      // How far right does this exact run continue?
      for (let k = i + 1; k < runsPerColumn.length; k += 1) {
        const match = runsPerColumn[k].findIndex(
          (o, oi) =>
            !used[k][oi] &&
            o.j0 === run.j0 &&
            o.j1 === run.j1 &&
            o.storeys === run.storeys,
        );
        if (match < 0) break;
        used[k][match] = true;
        last = k;
      }
      used[i][r] = true;

      const x0 = xs[i];
      const x1 = xs[last + 1];
      const z0 = zs[run.j0];
      const z1 = zs[run.j1];
      if ((x1 - x0) * (z1 - z0) < minArea) continue;
      n += 1;
      blocks.push({
        id: `block-${n}`,
        x0,
        z0,
        x1,
        z1,
        storeys: run.storeys,
        roof: "gable",
      });
    }
  }

  return normalise(blocks);
}

/**
 * Moved to the origin, and left facing the way it was traced.
 *
 * ── The guess I took out ─────────────────────────────────────────
 *
 * This turned the footprint a quarter when the traced extent was
 * deeper than it was wide, on the reasoning that a house has a
 * frontage longer than its depth. That is true of a detached
 * house and false of the commonest thing this practice works on:
 * a London terrace is five or six metres wide and ten or twelve
 * deep, so the rule reliably put the front door on the party
 * wall -- and did it silently, to the one kind of job that
 * arrived knowing its own shape.
 *
 * A plan genuinely does not know which way it faces. North could
 * be any direction and the drawing could be any way up. So the
 * footprint comes back as traced, and whoever is looking at the
 * drawing says which edge is the front, which takes one click and
 * cannot be wrong in a way nobody notices.
 */
export function normalise(blocks: MassBlock[]): MassBlock[] {
  if (!blocks.length) return blocks;
  const minX = Math.min(...blocks.map((b) => Math.min(b.x0, b.x1)));
  const minZ = Math.min(...blocks.map((b) => Math.min(b.z0, b.z1)));
  return blocks.map((b) => ({
    ...b,
    x0: Math.min(b.x0, b.x1) - minX,
    x1: Math.max(b.x0, b.x1) - minX,
    z0: Math.min(b.z0, b.z1) - minZ,
    z1: Math.max(b.z0, b.z1) - minZ,
  }));
}

/**
 * The same footprint, a quarter turn anticlockwise.
 *
 * Called until the front of the building is at the front, which
 * is a thing a person can see at a glance and no amount of
 * geometry can work out.
 */
export function turnFootprint(blocks: MassBlock[]): MassBlock[] {
  if (!blocks.length) return blocks;
  const w = Math.max(...blocks.map((b) => b.x1));
  return normalise(
    blocks.map((b) => ({
      ...b,
      x0: b.z0,
      x1: b.z1,
      z0: w - b.x1,
      z1: w - b.x0,
      ridgeAxis:
        b.ridgeAxis === "x" ? ("z" as const) : b.ridgeAxis === "z" ? ("x" as const) : undefined,
    })),
  );
}

/**
 * Does this footprint look like a building?
 *
 * ── Why a drawing needs to be able to refuse ─────────────────────
 *
 * Running a real client's drawing set through this produced, on
 * one sheet, a plausible 5.4 by 7.4 m house and, on another, a
 * staircase of slivers: blocks 1.58 m wide, then 1.05, then 0.60,
 * then 0.31, each the full depth of the plan. That is what a
 * sloped or finely stepped room edge decomposes into, and it is
 * arithmetically correct and architecturally meaningless.
 *
 * The failure matters more than the success. A footprint that is
 * nearly right gets corrected; a footprint made of slivers gets
 * drawn, and what comes out is a building-shaped object with the
 * right overall size, which is exactly the kind of wrong that
 * looks finished.
 *
 * So the footprint says whether it believes itself, and the page
 * can offer it or not. The test is deliberately crude -- rooms are
 * at least a bed wide and a building is not mostly edges -- because
 * a subtle test would be one more thing to be confidently wrong.
 */
export function looksLikeABuilding(blocks: MassBlock[]): string | null {
  if (!blocks.length) return "nothing was traced";

  const w = Math.max(...blocks.map((b) => b.x1));
  const d = Math.max(...blocks.map((b) => b.z1));
  if (w < 2 || d < 2) return `only ${w.toFixed(1)} by ${d.toFixed(1)} m`;
  if (w > 60 || d > 60) return `${w.toFixed(1)} by ${d.toFixed(1)} m, which is a street`;

  /*
   * Shape, not size. An absolute width is the obvious test and the
   * wrong one: a 0.94 m return beside a stairwell is a real part
   * of a real house, and a 1.58 m strip running the full depth of
   * the plan is not, and no single width tells them apart.
   *
   * What does is how elongated they are. On the drawing that
   * failed, every block was between a thirtieth and a fifth as
   * wide as it was long; on the one that worked, between a quarter
   * and two thirds. A building is made of rooms, and a room is not
   * a ribbon.
   */
  const strips = blocks.filter((b) => {
    const a = b.x1 - b.x0;
    const c = b.z1 - b.z0;
    return Math.min(a, c) / Math.max(a, c) < 0.2;
  });
  if (strips.length > blocks.length / 2) {
    return `${strips.length} of ${blocks.length} blocks are strips, not rooms`;
  }

  /* A real plan tiles into a few rectangles. Ten means the edges
   * are stepped or sloped and this is a decomposition of noise. */
  if (blocks.length > 8) return `${blocks.length} blocks is not a shape`;

  return null;
}
