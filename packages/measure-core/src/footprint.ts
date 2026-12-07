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

import type { MassBlock, MassSide } from "./massing.ts";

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
export function looksLikeABuilding(
  blocks: MassBlock[],
  /** The largest dimension the sheet prints, where it is known. */
  printedM?: number | null,
): string | null {
  if (!blocks.length) return "nothing was traced";

  const w = Math.max(...blocks.map((b) => b.x1));
  const d = Math.max(...blocks.map((b) => b.z1));
  if (w < 2 || d < 2) return `only ${w.toFixed(1)} by ${d.toFixed(1)} m`;
  if (w > 60 || d > 60) return `${w.toFixed(1)} by ${d.toFixed(1)} m, which is a street`;

  /*
   * ── How much of its own box it fills ─────────────────────────
   *
   * Counting strips was the first attempt and it measured the
   * wrong thing. A rectangle sliced finely into ribbons is all
   * strips and perfectly correct: the tiling is internal, and
   * what the elevations see is the outline. Meanwhile a genuinely
   * ragged trace -- a stepped edge, two plans caught in one net,
   * a section mistaken for a plan -- tiles into a handful of fat
   * blocks and is still nonsense.
   *
   * What separates them is how much of its bounding box the
   * footprint occupies. Across two real client sets every usable
   * footprint filled 96 to 99 per cent of its box and every bad
   * one filled 25 to 77. No overlap to agonise over, which is the
   * sort of threshold worth having.
   */
  const area = blocks.reduce((a, b) => a + (b.x1 - b.x0) * (b.z1 - b.z0), 0);
  const fill = area / (w * d);
  if (fill < 0.8) {
    return `the outline is mostly edges (${Math.round(fill * 100)}% of its box)`;
  }

  /*
   * And the sheet's own figure, where it prints one. A footprint
   * several times the overall dimension written on the drawing is
   * two plans caught in one net, which is what a sheet carrying a
   * ground and a first floor does to anything treating the page
   * as one building.
   */
  /* The longest side, not both. Two plans side by side blow up
   * the width and leave the depth alone, which is exactly the
   * case this is for. */
  if (printedM && Math.max(w, d) > printedM * 1.6) {
    return `${w.toFixed(1)} by ${d.toFixed(1)} m, and the sheet says ${printedM.toFixed(1)}`;
  }

  return null;
}

/* ── The footprint without closed rooms ───────────────────────────
 *
 * Everything above starts from rooms, and rooms start from closed
 * loops of wall. On a real drawing set that is a fragile place to
 * start: the existing ground floor at 65 Beverstone Road yields a
 * hundred and sixty-nine wall segments, clusters into a piece of
 * the right size and shape, and produces no rooms at all. Every
 * door is a gap, every wall is drawn as two faces that may or may
 * not be joined at the corner, and one missing junction loses a
 * whole loop -- and with it the room, and with it the footprint.
 *
 * But a footprint does not need rooms. It needs to know what is
 * inside, and "inside" is a question you can answer without
 * closing anything: paint the walls onto a grid, flood in from the
 * edge of the paper, and whatever the flood could not reach is the
 * building. A gap narrower than the flood can pass through stops
 * mattering, which is exactly the failure that loop-finding cannot
 * survive.
 *
 * It is cruder. It will not tell you where the kitchen is, and it
 * rounds the outline to the grid. For the one question being asked
 * -- what shape is this building -- crude and reliable beats exact
 * and absent.
 */

export type TracedWallM = {
  a: { x: number; z: number };
  b: { x: number; z: number };
  thicknessM?: number;
};

export type EnclosureOptions = FootprintOptions & {
  /** Grid pitch. 250 is finer than any wall and coarser than noise. */
  cellM?: number;
  /**
   * How much to fatten a wall before flooding.
   *
   * A door is 800 to 900 wide and has to stay open, or the flood
   * leaks out through every one of them and the building vanishes.
   * A corner missed by a few millimetres has to close, or the
   * flood leaks out through that instead. 150 either side shuts
   * the second without touching the first.
   */
  growM?: number;
  /**
   * How wide an opening to bridge before flooding.
   *
   * Fattening the walls cannot do this job. A door is 900 wide, so
   * closing one by fattening means adding 450 to every wall, and
   * the building comes back a metre small in each direction. The
   * opening has to be closed as an opening: a wall stops, another
   * starts in line with it, and the gap between them is a door.
   *
   * 1.5 m catches doors and ordinary windows. Wider than that and
   * a genuine opening in a plan -- a knocked-through wall, the
   * mouth of a bay -- starts being closed up, which would be the
   * footprint inventing a wall rather than missing one.
   */
  bridgeM?: number;
};

/**
 * The building's footprint, from wall lines and nothing else.
 *
 * Returns blocks in the same form as `blocksFromRooms`, so the
 * rest of the pipeline cannot tell which route produced them.
 */
export function blocksFromWalls(
  allWalls: TracedWallM[],
  opts: EnclosureOptions = {},
): MassBlock[] {
  /*
   * One drawing, not one sheet.
   *
   * Flooding every line on the page is worse than flooding none:
   * a sheet carries two or three plans, a title block and a key,
   * and the paper between them is enclosed by their outlines just
   * as surely as a room is. Tried on the Beverstone set it turned
   * a 6.5 by 9 metre house into a 19 by 15 metre object made of
   * strips.
   *
   * A drawing is a connected thing, so the walls are grouped by
   * touching and the biggest group wins. Done here rather than
   * left to the caller because a caller who forgets gets a
   * plausible answer rather than an error.
   */
  const walls = bridgeDoorways(
    largestTouchingGroup(allWalls, (opts.growM ?? 0.15) * 2.5),
    opts.bridgeM ?? 1.5,
  );
  const cell = opts.cellM ?? 0.25;
  const grow = opts.growM ?? 0.15;
  const storeys = opts.storeys ?? 2;
  const minArea = opts.minBlockM2 ?? 1.5;
  if (!walls.length) return [];

  if (!walls.length) return [];
  const xsAll = walls.flatMap((w) => [w.a.x, w.b.x]);
  const zsAll = walls.flatMap((w) => [w.a.z, w.b.z]);
  // One cell of clear paper all round, so the flood has somewhere
  // to start even when a wall runs along the very edge.
  const pad = cell * 2;
  const x0 = Math.min(...xsAll) - pad;
  const z0 = Math.min(...zsAll) - pad;
  const nx = Math.ceil((Math.max(...xsAll) + pad - x0) / cell);
  const nz = Math.ceil((Math.max(...zsAll) + pad - z0) / cell);
  if (nx < 3 || nz < 3 || nx * nz > 400000) return [];

  const wall: boolean[][] = Array.from({ length: nx }, () =>
    new Array<boolean>(nz).fill(false),
  );

  /* Paint each wall, fattened by its own thickness and the grow. */
  for (const w of walls) {
    const half = (w.thicknessM ?? 0.1) / 2 + grow;
    const len = Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z);
    const steps = Math.max(1, Math.ceil(len / (cell / 2)));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const px = w.a.x + (w.b.x - w.a.x) * t;
      const pz = w.a.z + (w.b.z - w.a.z) * t;
      const r = Math.ceil(half / cell);
      const ci = Math.round((px - x0) / cell);
      const cj = Math.round((pz - z0) / cell);
      for (let i = ci - r; i <= ci + r; i += 1) {
        for (let j = cj - r; j <= cj + r; j += 1) {
          if (i >= 0 && j >= 0 && i < nx && j < nz) wall[i][j] = true;
        }
      }
    }
  }

  /* Flood the paper from its edge. Four-connected on purpose: an
   * eight-connected flood squeezes through the diagonal gap at a
   * corner where two walls nearly meet, which is the leak this is
   * here to stop. */
  const outside: boolean[][] = Array.from({ length: nx }, () =>
    new Array<boolean>(nz).fill(false),
  );
  const stack: [number, number][] = [];
  for (let i = 0; i < nx; i += 1) {
    stack.push([i, 0], [i, nz - 1]);
  }
  for (let j = 0; j < nz; j += 1) {
    stack.push([0, j], [nx - 1, j]);
  }
  while (stack.length) {
    const [i, j] = stack.pop()!;
    if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
    if (outside[i][j] || wall[i][j]) continue;
    outside[i][j] = true;
    stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }

  /* Inside is everything the flood could not reach. The walls
   * themselves count as building, or the footprint comes back
   * inset by half a wall on every face. */
  const insideCells: boolean[][] = Array.from({ length: nx }, (_, i) =>
    Array.from({ length: nz }, (_, j) => !outside[i][j]),
  );

  return normalise(
    mergeCells(insideCells, nx, nz, cell, x0, z0, storeys, minArea),
  );
}

/**
 * Openings closed, so the flood cannot pour through them.
 *
 * Two wall ends facing each other across a gap, roughly in line,
 * are a doorway: the wall carries on, there is simply a door in
 * it. Joining them is not inventing geometry, it is restoring
 * what the plan omits because the convention says to.
 *
 * Roughly in line matters. Any two ends within a metre and a half
 * of each other would also join the corner of a bay to the wall
 * opposite, closing off a space that is genuinely open, and a
 * footprint that invents walls is worse than one that misses
 * them: a missing wall shows up as a hole, and an invented one
 * shows up as a plausible room.
 */
function bridgeDoorways(walls: TracedWallM[], maxGapM: number): TracedWallM[] {
  if (maxGapM <= 0 || walls.length < 2) return walls;
  const dir = (w: TracedWallM) => {
    const dx = w.b.x - w.a.x;
    const dz = w.b.z - w.a.z;
    const n = Math.hypot(dx, dz) || 1;
    return { x: dx / n, z: dz / n };
  };
  const ends = walls.flatMap((w, i) => [
    { at: w.a, i, d: dir(w) },
    { at: w.b, i, d: dir(w) },
  ]);

  const bridges: TracedWallM[] = [];
  for (let i = 0; i < ends.length; i += 1) {
    for (let j = i + 1; j < ends.length; j += 1) {
      const A = ends[i];
      const B = ends[j];
      if (A.i === B.i) continue;
      const dx = B.at.x - A.at.x;
      const dz = B.at.z - A.at.z;
      const gap = Math.hypot(dx, dz);
      if (gap < 1e-6 || gap > maxGapM) continue;
      const g = { x: dx / gap, z: dz / gap };
      /* In line with one of the two walls, to within about ten
       * degrees. A corner is ninety degrees out and stays open. */
      const inLine =
        Math.abs(g.x * A.d.x + g.z * A.d.z) > 0.98 ||
        Math.abs(g.x * B.d.x + g.z * B.d.z) > 0.98;
      if (!inLine) continue;
      bridges.push({ a: A.at, b: B.at, thicknessM: 0.1 });
    }
  }
  return [...walls, ...bridges];
}

/** The biggest set of walls that touch each other. */
function largestTouchingGroup(
  walls: TracedWallM[],
  tol: number,
): TracedWallM[] {
  if (walls.length < 2) return walls;
  const parent = walls.map((_, i) => i);
  const find = (i: number): number =>
    parent[i] === i ? i : (parent[i] = find(parent[i]));
  const near = (a: { x: number; z: number }, b: { x: number; z: number }) =>
    Math.hypot(a.x - b.x, a.z - b.z) < tol;

  for (let i = 0; i < walls.length; i += 1) {
    for (let j = i + 1; j < walls.length; j += 1) {
      const A = walls[i];
      const B = walls[j];
      if (near(A.a, B.a) || near(A.a, B.b) || near(A.b, B.a) || near(A.b, B.b)) {
        parent[find(i)] = find(j);
      }
    }
  }
  const groups = new Map<number, TracedWallM[]>();
  walls.forEach((w, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(w);
  });
  return [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
}

/**
 * Cells into rectangles: runs down each column, then across.
 *
 * The same merge the polygon route uses, which is the point --
 * two ways in, one way out, and a block from a grid is
 * indistinguishable from a block from a room.
 */
function mergeCells(
  filled: boolean[][],
  nx: number,
  nz: number,
  cell: number,
  x0: number,
  z0: number,
  storeys: number,
  minArea: number,
): MassBlock[] {
  type Run = { j0: number; j1: number };
  const runs: Run[][] = [];
  for (let i = 0; i < nx; i += 1) {
    const col: Run[] = [];
    let start = -1;
    for (let j = 0; j <= nz; j += 1) {
      const on = j < nz && filled[i][j];
      if (on && start < 0) start = j;
      if (!on && start >= 0) {
        col.push({ j0: start, j1: j });
        start = -1;
      }
    }
    runs.push(col);
  }

  const used = runs.map((c) => c.map(() => false));
  const blocks: MassBlock[] = [];
  let n = 0;
  for (let i = 0; i < nx; i += 1) {
    for (let r = 0; r < runs[i].length; r += 1) {
      if (used[i][r]) continue;
      const run = runs[i][r];
      let last = i;
      for (let k = i + 1; k < nx; k += 1) {
        const m = runs[k].findIndex(
          (o, oi) => !used[k][oi] && o.j0 === run.j0 && o.j1 === run.j1,
        );
        if (m < 0) break;
        used[k][m] = true;
        last = k;
      }
      used[i][r] = true;
      const bx0 = x0 + i * cell;
      const bx1 = x0 + (last + 1) * cell;
      const bz0 = z0 + run.j0 * cell;
      const bz1 = z0 + run.j1 * cell;
      if ((bx1 - bx0) * (bz1 - bz0) < minArea) continue;
      n += 1;
      blocks.push({
        id: `block-${n}`,
        x0: bx0,
        z0: bz0,
        x1: bx1,
        z1: bz1,
        storeys,
        roof: "gable",
      });
    }
  }
  return blocks;
}

/**
 * The largest dimension the sheet prints, in metres.
 *
 * ── Why the footprint needs a second opinion ─────────────────────
 *
 * Two routes into a footprint -- closed rooms, or flooding the
 * walls -- gave two different answers on the same real drawing:
 * 5.4 by 7.4 one way, 6.5 by 9.0 the other. Both looked like
 * buildings. Both passed every test. Neither matched the figure
 * printed on the sheet, which read 10945.
 *
 * Nothing in the geometry can settle that, because both answers
 * are internally consistent; what settles it is the drawing
 * itself, which carries overall dimensions precisely so a reader
 * does not have to scale off it. So the biggest figure printed is
 * compared with the biggest the trace produced, and a disagreement
 * is shown rather than resolved. Picking a winner would be
 * guessing with extra steps.
 */
export function largestPrintedDimensionM(texts: { value: string }[]): number | null {
  let best = 0;
  for (const t of texts) {
    const m = /^(\d{3,5})$/.exec(t.value.trim());
    if (!m) continue;
    const metres = Number(m[1]) / 1000;
    // Over 30 m is a site dimension, not a building.
    if (metres > 1 && metres < 30 && metres > best) best = metres;
  }
  return best || null;
}

/* ── Openings, from the plan rather than from a habit ─────────────
 *
 * The elevations space windows evenly along a face: the right
 * number, the right size, in the wrong places. On a proposed
 * drawing that is honest enough -- nobody has decided yet, and
 * they get moved. On an *existing* elevation it is a fiction, and
 * a damaging one: the whole point of an existing drawing is that
 * it is the house that is standing, and an officer comparing it
 * with a photograph will find the windows in different places.
 *
 * A plan knows where they are. It does not know how high they
 * are -- a plan is a horizontal cut and a sill height is not in
 * it -- so the position and width come from the drawing and the
 * heights from convention, which is the honest division. Said out
 * loud here so that nobody later mistakes the sills for survey.
 */

export type PlanOpening = {
  /** Both ends of the gap, in the footprint's coordinates. */
  a: { x: number; z: number };
  b: { x: number; z: number };
  kind?: "door" | "window";
};

export type FaceOpening = {
  u0: number;
  u1: number;
  sillM: number;
  headM: number;
  kind: "casement" | "door";
};

/**
 * The openings that sit on one face of the building.
 *
 * `side` and the u axis follow the massing model exactly -- see
 * the paragraph at the top of massing.ts -- because an opening
 * placed by one convention and a wall drawn by another is a window
 * in the wrong half of the house.
 */
export function faceOpeningsFromPlan(
  blocks: MassBlock[],
  openings: PlanOpening[],
  side: MassSide,
  opts: {
    /** 0 is the ground floor. */
    floor?: number;
    storeyHeightM?: number;
    fflM?: number;
    /** How far off the face an opening may sit and still count. */
    tolM?: number;
  } = {},
): FaceOpening[] {
  if (!blocks.length || !openings.length) return [];
  const floor = opts.floor ?? 0;
  const storey = opts.storeyHeightM ?? 2.5;
  const ffl = opts.fflM ?? 0.4;
  const tol = opts.tolM ?? 0.45;

  const w = Math.max(...blocks.map((b) => b.x1));
  const d = Math.max(...blocks.map((b) => b.z1));
  const minX = Math.min(...blocks.map((b) => b.x0));
  const minZ = Math.min(...blocks.map((b) => b.z0));

  const out: FaceOpening[] = [];
  for (const o of openings) {
    const horizontal = Math.abs(o.b.z - o.a.z) < Math.abs(o.b.x - o.a.x);
    const midX = (o.a.x + o.b.x) / 2;
    const midZ = (o.a.z + o.b.z) / 2;

    let u0: number;
    let u1: number;
    if (side === "front" || side === "rear") {
      // A front or rear opening lies along the face, so it runs
      // across x, and sits at the near or far z.
      if (!horizontal) continue;
      const onFace =
        side === "front"
          ? Math.abs(midZ - minZ) < tol
          : Math.abs(midZ - d) < tol;
      if (!onFace) continue;
      const lo = Math.min(o.a.x, o.b.x);
      const hi = Math.max(o.a.x, o.b.x);
      u0 = side === "front" ? lo : w - hi;
      u1 = side === "front" ? hi : w - lo;
    } else {
      if (horizontal) continue;
      const onFace =
        side === "left"
          ? Math.abs(midX - minX) < tol
          : Math.abs(midX - w) < tol;
      if (!onFace) continue;
      const lo = Math.min(o.a.z, o.b.z);
      const hi = Math.max(o.a.z, o.b.z);
      // Looking at the west flank the front of the house is on the
      // right; at the east flank it is on the left.
      u0 = side === "left" ? d - hi : lo;
      u1 = side === "left" ? d - lo : hi;
    }

    /*
     * The heights are convention, not survey. A door reaches the
     * floor and a window sits at 900, both heading at 2100 -- the
     * figures this office draws when nobody has measured. A plan
     * cannot tell you otherwise, and pretending it can is how a
     * drawing comes to look measured when it is not.
     */
    const base = floor * storey + ffl;
    const isDoor = o.kind === "door" || (floor === 0 && u1 - u0 > 1.6);
    out.push({
      u0,
      u1,
      sillM: isDoor ? base : base + 0.9,
      headM: base + 2.1,
      kind: isDoor ? "door" : "casement",
    });
  }
  return out.sort((a, b) => a.u0 - b.u0);
}

/* ── Which way the plan faces ─────────────────────────────────────
 *
 * The footprint comes back as traced, and somebody has to say
 * which edge is the front, because a drawing can be any way up and
 * north can be any direction. That was a button: turn a quarter,
 * look, turn again.
 *
 * It is also a question with evidence in it. A British house keeps
 * its hall, its porch and its front door at the front, and a floor
 * plan nearly always labels them -- which makes "which way does
 * this face" a matter of reading the drawing rather than guessing
 * at proportions. The proportion guess is the one I took out
 * earlier for putting the front door of every terrace on the party
 * wall; this is the opposite sort of answer, because when the
 * words are not there it says so instead of inventing one.
 */

export type PlanText = {
  /** In the footprint's own metres. */
  at: { x: number; z: number };
  value: string;
};

/** Words that sit at the front of a house, and words that do not. */
const FRONT_WORDS =
  /\b(hall|hallway|entrance|porch|lobby|vestibule|front|street|road|drive|driveway|pavement|footpath)\b/i;
const BACK_WORDS = /\b(garden|rear|patio|terrace|yard|lawn|decking)\b/i;

export type FrontGuess = {
  /** Quarter turns anticlockwise to bring the front to the front. */
  turns: number;
  /** What the guess rests on, for the page to show. */
  because: string;
  confident: boolean;
};

/**
 * How far to turn the footprint so its front faces front.
 *
 * Returns zero turns and `confident: false` when the plan gives
 * nothing to go on, which is the honest answer and leaves the
 * button doing what it did. A wrong turn made silently is worse
 * than no turn at all: the elevations come out named for the wrong
 * faces, and every one of them is plausible.
 */
export function frontFaceFromPlan(
  blocks: MassBlock[],
  texts: PlanText[],
): FrontGuess {
  const none = { turns: 0, because: "nothing on the plan says", confident: false };
  if (!blocks.length || !texts.length) return none;

  const x0 = Math.min(...blocks.map((b) => b.x0));
  const x1 = Math.max(...blocks.map((b) => b.x1));
  const z0 = Math.min(...blocks.map((b) => b.z0));
  const z1 = Math.max(...blocks.map((b) => b.z1));
  const w = x1 - x0;
  const d = z1 - z0;
  if (w <= 0 || d <= 0) return none;

  /*
   * Score each edge. A front word near an edge argues for it, and
   * a back word near an edge argues for the opposite one -- which
   * is the natural reading and not a trick: "garden" written
   * across the bottom of a plan says the front is at the top just
   * as plainly as "hall" would say it directly. On many plans the
   * garden is the only label there is.
   *
   * Only words close to an edge count. A hall in the middle of a
   * deep plan says nothing about which end it opens onto, and
   * counting it would turn the house on the strength of a word
   * that was never about direction.
   */
  const edge = { front: 0, rear: 0, left: 0, right: 0 };
  const band = Math.max(1.5, Math.min(w, d) * 0.35);

  for (const t of texts) {
    const front = FRONT_WORDS.test(t.value);
    const back = BACK_WORDS.test(t.value);
    if (!front && !back) continue;
    const dx0 = t.at.x - x0;
    const dx1 = x1 - t.at.x;
    const dz0 = t.at.z - z0;
    const dz1 = z1 - t.at.z;
    // Outside the building, or far from any edge: ignore.
    const nearest = Math.min(dx0, dx1, dz0, dz1);
    if (nearest < -band || nearest > band) continue;

    /* A back word credits the far side, not a penalty on its own. */
    const side =
      nearest === dz0
        ? front
          ? "front"
          : "rear"
        : nearest === dz1
          ? front
            ? "rear"
            : "front"
          : nearest === dx0
            ? front
              ? "left"
              : "right"
            : front
              ? "right"
              : "left";
    edge[side] += 1;
  }

  const ranked: [string, number, number][] = [
    ["front", edge.front, 0],
    ["rear", edge.rear, 2],
    ["left", edge.left, 1],
    ["right", edge.right, 3],
  ];
  ranked.sort((a, b) => b[1] - a[1]);

  const [name, score, turns] = ranked[0];
  if (score <= 0) return none;
  // A tie is not evidence.
  if (ranked[1][1] === score) {
    return { turns: 0, because: "the plan points two ways at once", confident: false };
  }
  return {
    turns,
    because: `the ${name} of the plan is labelled as the front`,
    confident: score >= 2,
  };
}
