/**
 * Wall outlines traced off a floor plan image.
 *
 * ── What this is for, and what it is not ────────────────────
 *
 * A vector PDF converts exactly: the lines come out of the CAD
 * file that drew them. This is the other case -- an estate
 * agent's plan, a scan, anything where the drawing is pixels --
 * and it is a careful guess, not a conversion. Every line it
 * produces lands within a pixel or two of the truth, which at
 * plan scale is tens of millimetres. The output is a starting
 * point to draw over, not a survey.
 *
 * ── Why a floor plan traces well when a photograph does not ──
 *
 * Walls on these plans are solid black. Rooms are pale fills,
 * furniture is thin grey, text is small. So walls can be picked
 * out by two properties that need no judgement: they are DARK,
 * and they are BIG. Threshold on the first, filter on the
 * second, and the room labels, the stair treads and the heart
 * icon fall away without anyone deciding what they were.
 *
 * That is the whole trick, and it is why this works here and
 * would not work on a photograph of a house.
 */

export type RasterImage = {
  width: number;
  height: number;
  /** RGBA, four bytes a pixel, as a canvas gives it. */
  data: Uint8ClampedArray | Uint8Array;
};

export type TraceOptions = {
  /** 0-255. Below this a pixel counts as wall. */
  darkness?: number;
  /** Components smaller than this many pixels are not walls. */
  minAreaPx?: number;
  /** Nor is anything whose longest side is shorter than this. */
  minSpanPx?: number;
  /** Corner tolerance for simplification, in pixels. */
  tolerancePx?: number;
  /**
   * Snap a segment to horizontal or vertical when it is within
   * this many degrees of one.
   *
   * Nearly every wall on a domestic plan is orthogonal, and a
   * traced edge is always a degree or two off because it is
   * following a staircase of pixels. Left alone, every wall in
   * the DXF is very slightly skew -- which looks fine and makes
   * the file useless to snap to.
   */
  snapDeg?: number;
};

type Pt = { x: number; y: number };

/** Dark enough to be a wall, as a flat bitmap. */
export function wallMask(img: RasterImage, darkness = 100): Uint8Array {
  const { width, height, data } = img;
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) {
    /* Luminance, not an average: a saturated colour can be dark
     * by average and bright to the eye, and the pale room fills
     * on these plans are exactly that case. */
    const lum = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
    const alpha = data[p + 3];
    out[i] = alpha > 128 && lum < darkness ? 1 : 0;
  }
  return out;
}

/**
 * Connected runs of wall pixels, with the small ones dropped.
 *
 * Text is the reason this exists. A room label is dark, so it
 * survives the threshold; it is also tiny, so it does not
 * survive this. No rule about what letters look like is needed.
 */
export function components(
  mask: Uint8Array,
  width: number,
  height: number,
  minAreaPx: number,
  /**
   * How long a run has to be, in pixels, to count as a wall.
   *
   * Area alone does not separate a wall from a word. The
   * heading on the Lychgate plan -- MANCHESTER M34 2DW, bold
   * capitals -- has letters of several hundred pixels each, so
   * they cleared the area filter and were traced as carefully
   * as the building was.
   *
   * A wall is LONG. A letter is compact however heavy it is.
   * Measuring the longer side of the bounding box separates
   * them without any rule about the shape of letters, which is
   * the same move as dark-and-big and for the same reason.
   */
  minSpanPx = 0,
): Uint8Array {
  const label = new Int32Array(mask.length).fill(0);
  const keep = new Uint8Array(mask.length);
  const stack: number[] = [];
  let next = 1;
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || label[start]) continue;
    const id = next++;
    const cells: number[] = [];
    let minX = width, maxX = 0, minY = height, maxY = 0;
    stack.push(start);
    label[start] = id;
    while (stack.length) {
      const i = stack.pop()!;
      cells.push(i);
      const x = i % width;
      const y = (i - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      /* Four-connected, not eight. Diagonally touching pixels
       * are how a letter welds itself to a wall it is sitting
       * near, and one such bridge drags the whole label back in. */
      if (x > 0 && mask[i - 1] && !label[i - 1]) { label[i - 1] = id; stack.push(i - 1); }
      if (x + 1 < width && mask[i + 1] && !label[i + 1]) { label[i + 1] = id; stack.push(i + 1); }
      if (y > 0 && mask[i - width] && !label[i - width]) { label[i - width] = id; stack.push(i - width); }
      if (y + 1 < height && mask[i + width] && !label[i + width]) { label[i + width] = id; stack.push(i + width); }
    }
    const span = Math.max(maxX - minX, maxY - minY);
    if (cells.length >= minAreaPx && span >= minSpanPx) {
      for (const c of cells) keep[c] = 1;
    }
  }
  return keep;
}

/**
 * The outline of every filled region, walked clockwise.
 *
 * Moore boundary tracing: start at a pixel with empty space to
 * its left, then keep the wall on one hand and walk. It returns
 * the OUTLINE of the wall, so a wall comes back as its two faces
 * and its ends -- which is what a wall is in CAD, rather than a
 * centreline somebody would have to thicken.
 */
export function outlines(
  mask: Uint8Array,
  width: number,
  height: number,
): Pt[][] {
  const seen = new Uint8Array(mask.length);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : mask[y * width + x];
  const loops: Pt[][] = [];
  // Clockwise from east, as Moore's neighbourhood is usually walked.
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!at(x, y) || seen[y * width + x] || at(x - 1, y)) continue;
      const loop: Pt[] = [];
      let cx = x, cy = y, dir = 6; // came from the north
      const sx = x, sy = y;
      let guard = 0;
      do {
        loop.push({ x: cx, y: cy });
        seen[cy * width + cx] = 1;
        let found = false;
        for (let k = 0; k < 8; k += 1) {
          const d = (dir + 6 + k) % 8;
          const nx = cx + dirs[d][0];
          const ny = cy + dirs[d][1];
          if (at(nx, ny)) { cx = nx; cy = ny; dir = d; found = true; break; }
        }
        if (!found) break;
      } while ((cx !== sx || cy !== sy) && ++guard < width * height);
      if (loop.length > 8) loops.push(loop);
    }
  }
  return loops;
}

/** Douglas-Peucker: the corners, without the staircase between them. */
export function simplify(points: Pt[], tolerance: number): Pt[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let worst = 0, idx = -1;
    const p = points[a], q = points[b];
    const dx = q.x - p.x, dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i += 1) {
      const d = Math.abs(dy * (points[i].x - p.x) - dx * (points[i].y - p.y)) / len;
      if (d > worst) { worst = d; idx = i; }
    }
    if (worst > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * Pull a nearly-straight run onto the axis it is nearly on.
 *
 * A traced edge is always a degree or two off, because it is
 * following a staircase of pixels. Left alone every wall is
 * slightly skew: it looks right and will not snap, which is
 * worse than looking wrong.
 */
export function squareUp(points: Pt[], snapDeg: number): Pt[] {
  const out = points.map((p) => ({ ...p }));
  if (out.length < 2) return out;
  /*
   * Round the loop, not along the list.
   *
   * Walking 1..n-1 leaves the closing segment -- last point back
   * to first -- untouched, and that is the one corner of every
   * outline that stayed diagonal. It passed a test written on
   * the open segments and failed on the one nobody looked at.
   */
  for (let k = 1; k <= out.length; k += 1) {
    const a = out[(k - 1) % out.length];
    const b = out[k % out.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    if (!dx && !dy) continue;
    const deg = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
    if (deg < snapDeg || deg > 180 - snapDeg) b.y = a.y;
    else if (Math.abs(deg - 90) < snapDeg) b.x = a.x;
  }

  /*
   * Then pull the whole loop onto a grid of its own making.
   *
   * Snapping each segment to its predecessor cannot close a
   * loop: by the time the walk comes back round, both ends of
   * the last edge are already pinned, and it keeps whatever
   * one-pixel error accumulated -- which arrives as a 3590 mm
   * edge that is 10 mm out of true. Nothing local can fix that,
   * because the error is a property of the circuit.
   *
   * So the x values are clustered, and the y values, and each
   * point takes its cluster's average. Every wall that was
   * nearly on the same line is then exactly on it, and the loop
   * closes because opposite corners share a coordinate.
   */
  const axis = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    const centres: number[] = [];
    let run = [sorted[0]];
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i] - run[run.length - 1] <= 2) run.push(sorted[i]);
      else { centres.push(run.reduce((a, b) => a + b, 0) / run.length); run = [sorted[i]]; }
    }
    centres.push(run.reduce((a, b) => a + b, 0) / run.length);
    return (v: number) =>
      centres.reduce((best, c) => (Math.abs(c - v) < Math.abs(best - v) ? c : best), centres[0]);
  };
  const snapX = axis(out.map((p) => p.x));
  const snapY = axis(out.map((p) => p.y));
  for (const p of out) { p.x = snapX(p.x); p.y = snapY(p.y); }

  /*
   * And drop the single-pixel steps left behind.
   *
   * A true 45-degree corner pixel survives both the
   * simplification and the snap, and arrives as a one-pixel
   * diagonal between two square walls -- too small to see, big
   * enough to stop the line being horizontal. It is noise from
   * the raster, not a corner of the building.
   */
  const kept: Pt[] = [];
  for (let i = 0; i < out.length; i += 1) {
    const p = out[i];
    const q = kept.length ? kept[kept.length - 1] : out[out.length - 1];
    if (Math.abs(p.x - q.x) < 1.5 && Math.abs(p.y - q.y) < 1.5) continue;
    kept.push(p);
  }
  return kept.length >= 3 ? kept : out;
}

export type TracedPlan = {
  /** Closed outlines, in millimetres, y up. */
  loops: { x: number; y: number }[][];
  /** What the trace had to work with, for the page to report. */
  stats: { components: number; loops: number; points: number };
};

/**
 * A floor plan image as wall outlines in millimetres.
 *
 * `mmPerPx` is the one thing no image provides. On an estate
 * agent's plan it can be had honestly: the sheet prints its room
 * sizes, so measure one wall in pixels and the whole image is
 * calibrated.
 */
export function traceWalls(
  img: RasterImage,
  mmPerPx: number,
  opts: TraceOptions = {},
): TracedPlan {
  const darkness = opts.darkness ?? 100;
  const minAreaPx = opts.minAreaPx ?? 400;
  const minSpanPx = opts.minSpanPx ?? 0;
  const tolerance = opts.tolerancePx ?? 1.5;
  const snapDeg = opts.snapDeg ?? 6;

  const mask = wallMask(img, darkness);
  const kept = components(mask, img.width, img.height, minAreaPx, minSpanPx);
  const raw = outlines(kept, img.width, img.height);

  let points = 0;
  const loops = raw.map((loop) => {
    const s = squareUp(simplify(loop, tolerance), snapDeg);
    points += s.length;
    /* y flips: an image counts down the page, a drawing counts
     * up. Getting this wrong mirrors the plan, which survives a
     * glance and fails the first dimension anyone takes off it. */
    return s.map((p) => ({ x: p.x * mmPerPx, y: (img.height - p.y) * mmPerPx }));
  });

  return {
    loops,
    stats: { components: raw.length, loops: loops.length, points },
  };
}

/**
 * Traced outlines as a DXF, on one layer because that is the truth.
 *
 * `stamp` writes a note into the drawing itself. A traced plan
 * looks exactly like surveyed geometry once it is open in CAD,
 * and the one thing that cannot be recovered from the file is
 * that nobody measured it. The note travels with the drawing;
 * a filename does not survive being saved as something else.
 */
export function tracedPlanDxf(plan: TracedPlan, stamp?: string): string {
  const rows: string[] = [];
  const n = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
  for (const loop of plan.loops) {
    for (let i = 0; i < loop.length; i += 1) {
      const a = loop[i];
      const b = loop[(i + 1) % loop.length];
      rows.push(
        "0\nLINE\n8\nA-WALL-TRACED\n10\n" + n(a.x) + "\n20\n" + n(a.y) +
        "\n30\n0\n11\n" + n(b.x) + "\n21\n" + n(b.y) + "\n31\n0",
      );
    }
  }
  if (stamp) {
    let minX = Infinity, maxY = -Infinity;
    for (const loop of plan.loops) for (const p of loop) {
      if (p.x < minX) minX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    if (Number.isFinite(minX)) {
      const h = Math.max(40, (maxY - minY(plan)) / 40);
      rows.push(
        "0\nTEXT\n8\nA-TRACE-NOTE\n10\n" + n(minX) +
        "\n20\n" + n(maxY + h * 1.6) + "\n30\n0\n40\n" + n(h) + "\n1\n" + stamp,
      );
    }
  }
  return [
    "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC",
    "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n2",
    "0\nLAYER\n2\nA-WALL-TRACED\n70\n0\n62\n7\n6\nCONTINUOUS",
    "0\nLAYER\n2\nA-TRACE-NOTE\n70\n0\n62\n1\n6\nCONTINUOUS",
    "0\nENDTAB\n0\nENDSEC",
    "0\nSECTION\n2\nENTITIES",
    ...rows,
    "0\nENDSEC\n0\nEOF",
  ].join("\n") + "\n";
}


/** Lowest point in a traced plan, for placing the note above it. */
function minY(plan: TracedPlan): number {
  let m = Infinity;
  for (const loop of plan.loops) for (const p of loop) if (p.y < m) m = p.y;
  return Number.isFinite(m) ? m : 0;
}
