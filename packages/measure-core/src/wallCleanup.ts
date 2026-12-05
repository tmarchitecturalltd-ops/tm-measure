/**
 * Turning traced segments into a wall network.
 *
 * ── What the tracer gives us, and why it is not a plan ────────────
 *
 * The PDF extractor finds every pair of parallel lines on the page
 * that could be a wall. On a real client sheet that is the walls,
 * and also: the sheet border, the title-block grid, the underline
 * beneath every room name, the leader lines of the dimension
 * annotation, and the edges of the furniture somebody drew in the
 * lounge. All of them are parallel line pairs of plausible
 * thickness. None of them is a wall.
 *
 * Three things tell the difference, and none of them is thickness:
 *
 *   1. Where it is. The border and the title block are outside the
 *      drawing, which is the dense cluster in the middle of the
 *      sheet, and can be cut on position alone.
 *   2. What it touches. A wall meets other walls at its ends. A
 *      room-name underline and a sofa touch nothing.
 *   3. What it lines up with. A wall interrupted by a door is two
 *      segments on one line that should be one run with an opening
 *      in it, and joining them is what makes the opening
 *      detectable at all.
 *
 * ── Why thickness is kept for last ───────────────────────────────
 *
 * Once the network is clean, thickness says what kind of wall each
 * run is: 270–330 is an external cavity or solid wall, 100–150 is
 * a partition. Doing that first, on the raw trace, classified half
 * the title block as external walls.
 */

export type TracedWall = {
  a: { x: number; z: number };
  b: { x: number; z: number };
  thicknessM: number;
};

export type ClassifiedWall = TracedWall & {
  external: boolean;
};

const len = (w: TracedWall) => Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z);
const mid = (w: TracedWall) => ({
  x: (w.a.x + w.b.x) / 2,
  z: (w.a.z + w.b.z) / 2,
});

/**
 * Drop whatever is outside the drawing itself.
 *
 * The drawing is where the walls are: a dense cluster somewhere on
 * the sheet, with a border round the page and a title block in one
 * corner, both far from it. Taking the middle 90% of the segments
 * by position gives the cluster, and anything outside that box
 * plus a margin is furniture of the sheet rather than of the
 * house.
 *
 * Deliberately not a fixed margin from the page edge: client
 * sheets put the title block along the bottom, down the right, or
 * on a second page, and a rule tuned to one of those is wrong for
 * the others.
 */
export function dropSheetFurniture(
  walls: TracedWall[],
  opts: { spreadFactor?: number; marginM?: number } = {},
): TracedWall[] {
  if (walls.length < 8) return walls;
  const factor = opts.spreadFactor ?? 5;
  const margin = opts.marginM ?? 1.5;

  const median = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  /*
   * How far out is too far, by median deviation.
   *
   * The first attempt kept a fixed middle percentage of the
   * segments, which does nothing on a small trace: with thirteen
   * segments, trimming the outer five per cent rounds to trimming
   * none, and every border line survived. It is also the wrong
   * question — what matters is not how many segments are outliers
   * but how far out they are.
   *
   * The median deviation from the median is a spread that the
   * outliers themselves barely move, which is the property needed
   * here: a title block is a handful of segments a long way from
   * a building made of dozens. Five of those plus a margin keeps
   * the whole house and nothing else.
   */
  const limit = (values: number[]) => {
    const m = median(values);
    const spread = Math.max(median(values.map((v) => Math.abs(v - m))), 0.5);
    return { m, d: factor * spread + margin };
  };

  const xs = limit(walls.map((w) => mid(w).x));
  const zs = limit(walls.map((w) => mid(w).z));

  return walls.filter((w) => {
    const c = mid(w);
    return Math.abs(c.x - xs.m) <= xs.d && Math.abs(c.z - zs.m) <= zs.d;
  });
}

/** Does either end of `w` come within `tol` of any end of `other`? */
function touches(w: TracedWall, other: TracedWall, tol: number): boolean {
  const ends: [number, number][] = [
    [w.a.x, w.a.z],
    [w.b.x, w.b.z],
  ];
  const theirs: [number, number][] = [
    [other.a.x, other.a.z],
    [other.b.x, other.b.z],
  ];
  for (const [ax, az] of ends) {
    for (const [bx, bz] of theirs) {
      if (Math.hypot(ax - bx, az - bz) <= tol) return true;
    }
    // An end landing partway along the other wall counts: that is
    // a T-junction, which is how most partitions meet.
    const dx = other.b.x - other.a.x;
    const dz = other.b.z - other.a.z;
    const l2 = dx * dx + dz * dz;
    if (l2 > 1e-9) {
      const t = Math.max(
        0,
        Math.min(1, ((ax - other.a.x) * dx + (az - other.a.z) * dz) / l2),
      );
      const px = other.a.x + dx * t;
      const pz = other.a.z + dz * t;
      if (Math.hypot(ax - px, az - pz) <= tol) return true;
    }
  }
  return false;
}

/**
 * Drop short segments that touch nothing.
 *
 * A room-name underline, a dimension tick and the edge of a drawn
 * sofa are all short, all floating, and all indistinguishable from
 * a wall by thickness. A wall of that length exists — a pier
 * between two openings — but it is joined to something at both
 * ends, which is the test used here.
 *
 * Long segments are kept whatever they touch: a detached garage
 * wall is real, and a false negative on a wall costs more than a
 * false positive on a tick.
 */
export function dropFloatingTicks(
  walls: TracedWall[],
  opts: { shortM?: number; tolM?: number } = {},
): TracedWall[] {
  const short = opts.shortM ?? 1.2;
  const tol = opts.tolM ?? 0.25;
  return walls.filter((w, i) => {
    if (len(w) >= short) return true;
    return walls.some((other, j) => j !== i && touches(w, other, tol));
  });
}

/**
 * Join segments that lie on one line into continuous runs.
 *
 * A wall with a door in it traces as two segments on the same
 * line with a gap between them. Left separate they are two short
 * walls, the opening between them is invisible, and the dimension
 * chain has nothing to measure from. Joined, the run is the wall
 * and the gaps are the openings — which is both what the drawing
 * standard wants and what makes the openings findable.
 *
 * The gap limit matters: 2.6 m joins across a pair of patio doors
 * and still refuses to join two walls either side of a corridor.
 */
export function joinCollinear(
  walls: TracedWall[],
  opts: { maxGapM?: number; tolM?: number } = {},
): TracedWall[] {
  const maxGap = opts.maxGapM ?? 2.6;
  const tol = opts.tolM ?? 0.12;
  const out: TracedWall[] = walls.map((w) => ({ ...w }));

  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        const a = out[i];
        const b = out[j];
        if (Math.abs(a.thicknessM - b.thicknessM) > 0.08) continue;

        const adx = a.b.x - a.a.x;
        const adz = a.b.z - a.a.z;
        const al = Math.hypot(adx, adz) || 1;
        const ux = adx / al;
        const uz = adz / al;

        // Parallel?
        const bdx = b.b.x - b.a.x;
        const bdz = b.b.z - b.a.z;
        const bl = Math.hypot(bdx, bdz) || 1;
        if (Math.abs((bdx / bl) * uz - (bdz / bl) * ux) > 0.08) continue;

        // On the same line? Perpendicular offset of b's midpoint.
        const m = mid(b);
        const off = Math.abs((m.x - a.a.x) * uz - (m.z - a.a.z) * ux);
        if (off > tol) continue;

        // Overlapping or separated by less than a door's width?
        const proj = (p: { x: number; z: number }) =>
          (p.x - a.a.x) * ux + (p.z - a.a.z) * uz;
        const aRange = [0, al].sort((p, q) => p - q);
        const bRange = [proj(b.a), proj(b.b)].sort((p, q) => p - q);
        const gap = Math.max(bRange[0] - aRange[1], aRange[0] - bRange[1]);
        if (gap > maxGap) continue;

        const lo = Math.min(aRange[0], bRange[0]);
        const hi = Math.max(aRange[1], bRange[1]);
        out[i] = {
          a: { x: a.a.x + ux * lo, z: a.a.z + uz * lo },
          b: { x: a.a.x + ux * hi, z: a.a.z + uz * hi },
          thicknessM: Math.max(a.thicknessM, b.thicknessM),
        };
        out.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  return out;
}

/**
 * External or partition, by thickness.
 *
 * The practice's own figures: a cavity wall is 300, a solid
 * Victorian wall 270, a partition 100 and a load-bearing one 150.
 * Traced thicknesses never land exactly on those, so the split is
 * at 200 — comfortably above any partition and below any external
 * wall — rather than at a tolerance round each figure.
 */
export function classifyWalls(walls: TracedWall[]): ClassifiedWall[] {
  return walls.map((w) => ({ ...w, external: w.thicknessM >= 0.2 }));
}

/**
 * The whole cleanup, in the order the steps have to run.
 *
 * Position first, because the title block otherwise skews the
 * cluster that position is measured against. Then the floating
 * ticks, because a tick adjacent to a border line would have
 * looked connected. Then the joins, which need the strays gone to
 * avoid joining a wall to a dimension line. Classification last,
 * when every run is a real wall of its final length.
 */
export function cleanTracedWalls(
  walls: TracedWall[],
  opts: {
    spreadFactor?: number;
    marginM?: number;
    shortM?: number;
    maxGapM?: number;
  } = {},
): ClassifiedWall[] {
  const inside = dropSheetFurniture(walls, opts);
  const connected = dropFloatingTicks(inside, opts);
  const runs = joinCollinear(connected, opts);
  return classifyWalls(runs);
}

/**
 * Split a sheet's walls into one set per plan drawn on it.
 *
 * A client's sheet nearly always has the ground and first floors
 * side by side. Separating them on the white space between is
 * more reliable than clustering by connectivity, because the two
 * plans are not connected to each other and the gap between them
 * is the one thing the draughtsman guaranteed.
 */
export function splitStoreys(
  walls: ClassifiedWall[],
  opts: { minGapM?: number } = {},
): ClassifiedWall[][] {
  const minGap = opts.minGapM ?? 2.5;
  if (walls.length < 4) return [walls];

  const spans = walls
    .map((w) => ({ w, lo: Math.min(w.a.x, w.b.x), hi: Math.max(w.a.x, w.b.x) }))
    .sort((a, b) => a.lo - b.lo);

  const groups: ClassifiedWall[][] = [];
  let current: ClassifiedWall[] = [];
  let reach = -Infinity;
  for (const s of spans) {
    if (current.length && s.lo - reach > minGap) {
      groups.push(current);
      current = [];
      reach = -Infinity;
    }
    current.push(s.w);
    reach = Math.max(reach, s.hi);
  }
  if (current.length) groups.push(current);
  // Anything tiny is a stray group, not a storey.
  return groups.filter((g) => g.length >= 4);
}
