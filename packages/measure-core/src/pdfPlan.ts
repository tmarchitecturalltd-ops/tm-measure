import { splitRoomsByWalls, polygonAreaXZ } from "./splitRooms.ts";
/**
 * Reading a client's PDF plan as geometry.
 *
 * Most jobs arrive as a drawing somebody else made: an estate agent's
 * floor plan, a previous architect's set, or -- as in the file this
 * was written against -- a client's own measured sketch issued for
 * quotation. Those PDFs are usually vector: the walls are real lines,
 * not pixels. Tracing them by hand is half an hour of clicking to
 * recover information the file already contains.
 *
 * So this takes the text of a page's content stream and gives back
 * wall centrelines in metres, which is what the rest of measure-core
 * already works in: splitRoomsByWalls turns centrelines into rooms,
 * and everything downstream -- plans, elevations, the proposal -- is
 * unchanged.
 *
 * ── What it does not do ───────────────────────────────────────────
 *
 * It does not read scanned plans. A scan is an image, there is no
 * geometry in it, and no amount of parsing will invent any; those
 * have to be traced. It does not guarantee the scale either -- see
 * calibrateScale, which says how confident it is and expects the
 * caller to offer a manual override when it is not.
 */

export type PdfPt = { x: number; y: number };
export type PdfLine = { a: PdfPt; b: PdfPt };
export type PdfText = { at: PdfPt; value: string };
export type PdfPage = { lines: PdfLine[]; texts: PdfText[] };

type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function apply(m: Matrix, x: number, y: number): PdfPt {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/**
 * The lines and text of one page, in PDF user space (points).
 *
 * A content stream is postfix: operands accumulate until an operator
 * consumes them. Only the handful of operators that carry geometry
 * are interpreted -- m, l, re, c (as a chord), and the q/Q/cm stack
 * that positions them. Curves are reduced to their chord on purpose:
 * a door swing is an arc, and for finding walls its chord is a better
 * answer than twenty tiny segments.
 */
export function parseContentStream(stream: string): PdfPage {
  const lines: PdfLine[] = [];
  const texts: PdfText[] = [];

  const tokens = stream.match(/\((?:\\.|[^\\)])*\)|<[^>]*>|[^\s]+/g) ?? [];
  let ctm: Matrix = IDENTITY;
  const stack: Matrix[] = [];
  let nums: number[] = [];
  let cur: PdfPt | null = null;
  let start: PdfPt | null = null;
  let pendingText: PdfPt | null = null;

  for (const t of tokens) {
    const n = Number(t);
    if (!Number.isNaN(n) && t !== "" && /^[-+.\d]/.test(t)) {
      nums.push(n);
      continue;
    }

    if (t.startsWith("(")) {
      // A string literal. Its position is whatever Tm last set.
      const value = t
        .slice(1, -1)
        .replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)))
        .replace(/\\(.)/g, "$1");
      if (pendingText) texts.push({ at: pendingText, value });
      continue;
    }

    switch (t) {
      case "q":
        stack.push(ctm);
        break;
      case "Q":
        ctm = stack.pop() ?? IDENTITY;
        break;
      case "cm":
        if (nums.length >= 6) {
          ctm = multiply(ctm, nums.slice(-6) as Matrix);
        }
        break;
      case "m":
        if (nums.length >= 2) {
          cur = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
          start = cur;
        }
        break;
      case "l":
        if (nums.length >= 2 && cur) {
          const p = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
          lines.push({ a: cur, b: p });
          cur = p;
        }
        break;
      case "c":
        // Bezier: keep the chord. See the note above.
        if (nums.length >= 6 && cur) {
          const p = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
          lines.push({ a: cur, b: p });
          cur = p;
        }
        break;
      case "v":
      case "y":
        if (nums.length >= 4 && cur) {
          const p = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
          lines.push({ a: cur, b: p });
          cur = p;
        }
        break;
      case "h":
        if (cur && start) {
          lines.push({ a: cur, b: start });
          cur = start;
        }
        break;
      case "re":
        if (nums.length >= 4) {
          const [x, y, w, h] = nums.slice(-4);
          const c0 = apply(ctm, x, y);
          const c1 = apply(ctm, x + w, y);
          const c2 = apply(ctm, x + w, y + h);
          const c3 = apply(ctm, x, y + h);
          lines.push(
            { a: c0, b: c1 },
            { a: c1, b: c2 },
            { a: c2, b: c3 },
            { a: c3, b: c0 },
          );
        }
        break;
      case "Tm":
        if (nums.length >= 6) {
          pendingText = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
        }
        break;
      case "Td":
      case "TD":
        if (nums.length >= 2) {
          pendingText = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
        }
        break;
      default:
        break;
    }
    nums = [];
  }

  return { lines, texts };
}

const len = (l: PdfLine) => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
const mid = (l: PdfLine) => ({
  x: (l.a.x + l.b.x) / 2,
  y: (l.a.y + l.b.y) / 2,
});
const angle = (l: PdfLine) =>
  ((Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x) * 180) / Math.PI + 180) % 180;

export type Calibration = {
  /** PDF points per metre. */
  ptPerM: number;
  /** How many printed dimensions agreed on it. */
  agreed: number;
  /** Spread of the agreeing samples, as a fraction. Lower is better. */
  spread: number;
  /** Nearest conventional drawing scale, for display: 50 means 1:50. */
  nearestScale: number;
  confident: boolean;
};

/**
 * Work out the scale from the dimensions printed on the drawing.
 *
 * A dimension label sits on, or just off, its own dimension line, and
 * the line's length in points divided by the metres in the label is
 * the scale. Any one pairing can be wrong -- labels sit near walls
 * and furniture too -- so every label proposes a candidate and the
 * answer is the value a majority cluster around. One label agreeing
 * with nothing is noise; five agreeing within a few per cent is the
 * scale.
 *
 * The clustering matters more than the matching. An earlier version
 * took the nearest line to each label and the answers ranged from 2.6
 * to 54.6 points per metre on a real drawing -- a median of that is
 * meaningless. Requiring agreement throws the nonsense away instead
 * of averaging it in.
 */
export function calibrateScale(page: PdfPage): Calibration | null {
  const labels: { at: PdfPt; metres: number }[] = [];
  for (const t of page.texts) {
    // "5.24 m", "13.19m", "5.24 m" with a trailing glyph for the arrow.
    const v = t.value.trim();

    /*
     * Bare millimetres are the dimensions that matter.
     *
     * "5.24 m" reads like a dimension and mostly is not: on this
     * drawing those sit inside the rooms as part of the room label
     * ("CONSERVATORY 5.24 m"), nowhere near a dimension line, and
     * matching them to the nearest line produced a scale 46% out --
     * which then rejected every real wall as too thick and detected
     * the stubs between them instead.
     *
     * A bare 3-to-5 digit number is what a dimension line is
     * annotated with in millimetres: 2120, 2470, 2550. Those do sit
     * on their own line, which is exactly what the matcher needs.
     */
    const mm = /^(\d{3,5})$/.exec(v);
    if (mm) {
      const metres = Number(mm[1]) / 1000;
      if (metres > 0.3 && metres < 60) labels.push({ at: t.at, metres });
      continue;
    }

    const m = /^(\d+(?:\.\d+)?)\s*m\b/.exec(v);
    if (m) {
      const metres = Number(m[1]);
      if (metres > 0.3 && metres < 60) labels.push({ at: t.at, metres });
    }
  }
  if (labels.length < 1) return null;

  /*
   * Candidates: every line within reach of a label, not just the
   * closest one. A dimension line can be a little way off its text,
   * and the cluster below is what rejects the wrong ones.
   */
  const candidates: number[] = [];
  const fromLabel: number[] = [];
  for (const [li, label] of labels.entries()) {
    for (const l of page.lines) {
      const L = len(l);
      if (L < 15) continue;
      const m = mid(l);
      const d = Math.hypot(m.x - label.at.x, m.y - label.at.y);
      if (d > Math.max(40, L * 0.35)) continue;
      candidates.push(L / label.metres);
      fromLabel.push(li);
    }
  }
  if (!candidates.length) return null;

  // The densest cluster, within 4% -- tighter than drawing error,
  // looser than floating point.
  const order = candidates
    .map((v, i) => i)
    .sort((a, b) => candidates[a] - candidates[b]);
  const sorted = order.map((i) => candidates[i]);
  let best = { from: 0, to: 0, count: 0 };
  for (let i = 0; i < sorted.length; i += 1) {
    let j = i;
    while (j < sorted.length && sorted[j] <= sorted[i] * 1.04) j += 1;
    if (j - i > best.count) best = { from: i, to: j, count: j - i };
  }
  const cluster = sorted.slice(best.from, best.to);
  if (cluster.length < 2) return null;
  /*
   * How many different dimensions agreed, not how many lines.
   *
   * One label near a dozen lines of similar length can produce a
   * tight cluster that means nothing. Confidence belongs to
   * independent dimensions agreeing with each other.
   */
  const distinctLabels = new Set(
    order.slice(best.from, best.to).map((i) => fromLabel[i]),
  ).size;

  const ptPerM = cluster.reduce((s, v) => s + v, 0) / cluster.length;
  const spread = (cluster[cluster.length - 1] - cluster[0]) / ptPerM;

  // 1 m at 1:N is 1000/N mm, and a point is 25.4/72 mm.
  const scale = 1000 / ((ptPerM / 72) * 25.4);
  const conventional = [20, 25, 50, 100, 200, 500];
  const nearestScale = conventional.reduce((b, s) =>
    Math.abs(s - scale) < Math.abs(b - scale) ? s : b,
  );

  return {
    ptPerM,
    agreed: cluster.length,
    spread,
    nearestScale,
    confident: distinctLabels >= 3 && cluster.length >= 4 && spread < 0.04,
  };
}

export type DetectedWall = { a: PdfPt; b: PdfPt; thicknessM: number };

/**
 * Wall centrelines, from pairs of parallel lines.
 *
 * A wall on a plan is drawn as its two faces. So: find lines that are
 * parallel, close enough together to be a wall rather than a room,
 * and overlapping along their length -- the two sides of one wall.
 * The centreline between them is what we want, and the gap is the
 * thickness, which is worth keeping: 100 mm is a stud, 300 mm is a
 * cavity, and that distinction reaches the drawing.
 *
 * Everything else on the page -- furniture, hatching, text leaders,
 * dimension lines, door swings -- fails one of those three tests and
 * is discarded. It is a blunt rule and it will occasionally pair two
 * sides of a kitchen unit. Those come out as short walls and are
 * dropped by the length floor.
 */
export function detectWalls(
  page: PdfPage,
  ptPerM: number,
  opts: {
    minThicknessM?: number;
    maxThicknessM?: number;
    minLengthM?: number;
    maxLengthM?: number;
  } = {},
): DetectedWall[] {
  const minT = (opts.minThicknessM ?? 0.075) * ptPerM;
  const maxT = (opts.maxThicknessM ?? 0.35) * ptPerM;
  const minL = (opts.minLengthM ?? 0.6) * ptPerM;
  /*
   * Nothing in a house is 38 m long.
   *
   * The first run on a real sheet returned two 38.23 m "walls": the
   * drawing border, which is a pair of parallel lines a sheet margin
   * apart and passes every other test. A ceiling on length removes
   * the border, the title block and the section cut lines in one go.
   */
  const maxL = (opts.maxLengthM ?? 20) * ptPerM;

  /*
   * Longest first.
   *
   * Pairing walked the lines in the order the PDF wrote them, which
   * meant a 0.6 m hatch tick could claim a wall face as its partner
   * before the wall's own opposite face got a look. On a real sheet
   * the result was a drawing covered in short red stubs lying across
   * the openings, while the long walls either side went undetected.
   *
   * Taking the longest line first makes the strongest evidence win:
   * a 5 m face pairs with the 5 m face opposite, and the ticks are
   * left with nothing to pair with, which is correct.
   */
  const long = page.lines
    .filter((l) => len(l) >= minL && len(l) <= maxL)
    .sort((a, b) => len(b) - len(a));
  const used = new Set<number>();
  const out: DetectedWall[] = [];

  for (let i = 0; i < long.length; i += 1) {
    if (used.has(i)) continue;
    const A = long[i];
    const angA = angle(A);
    const dx = (A.b.x - A.a.x) / len(A);
    const dy = (A.b.y - A.a.y) / len(A);

    let partner = -1;
    let partnerGap = -Infinity; // best score; see the note below
    let partnerDistance = 0;
    for (let j = i + 1; j < long.length; j += 1) {
      if (used.has(j)) continue;
      const B = long[j];
      const diff = Math.abs(angA - angle(B));
      if (Math.min(diff, 180 - diff) > 2) continue;

      // Perpendicular distance from A's line to B's midpoint.
      const m = mid(B);
      const gap = Math.abs((m.x - A.a.x) * -dy + (m.y - A.a.y) * dx);
      if (gap < minT || gap > maxT) continue;

      // They must actually run alongside each other, not merely be
      // parallel somewhere else on the sheet.
      const sA0 = 0;
      const sA1 = len(A);
      const sB0 = (B.a.x - A.a.x) * dx + (B.a.y - A.a.y) * dy;
      const sB1 = (B.b.x - A.a.x) * dx + (B.b.y - A.a.y) * dy;
      const overlap =
        Math.min(sA1, Math.max(sB0, sB1)) - Math.max(sA0, Math.min(sB0, sB1));
      if (overlap < minL * 0.6) continue;

      /*
       * The closest face, not the first.
       *
       * A hatched wall has lines inside it, and the nearest parallel
       * line to a face is often one of those rather than the face
       * opposite -- which produced two half-thickness centrelines
       * per wall, drawn one above the other. Preferring the pair
       * with the longest shared run picks the real pair: hatching is
       * short, the opposite face runs the whole wall.
       */
      const score = overlap - gap;
      if (score > partnerGap) {
        partner = j;
        partnerGap = score;
      }
    }

    if (partner < 0) continue;
    const B = long[partner];
    {
      const mB = mid(B);
      partnerDistance = Math.abs((mB.x - A.a.x) * -dy + (mB.y - A.a.y) * dx);
    }
    used.add(i);
    used.add(partner);

    // The centreline runs between the two faces, over the length the
    // two share -- not the union, which would run a wall past the
    // corner it stops at.
    const half = partnerDistance / 2;
    const side =
      (mid(B).x - A.a.x) * -dy + (mid(B).y - A.a.y) * dx > 0 ? 1 : -1;
    const shift = { x: -dy * half * side, y: dx * half * side };
    out.push({
      a: { x: A.a.x + shift.x, y: A.a.y + shift.y },
      b: { x: A.b.x + shift.x, y: A.b.y + shift.y },
      thicknessM: partnerDistance / ptPerM,
    });
  }

  /*
   * A house has a few wall thicknesses, not twenty-five.
   *
   * The raw pairs came back with thicknesses from 75 to 340 mm in
   * 5 mm steps, which is not a building -- it is furniture, stair
   * nosings and hatching being read as walls. Real construction
   * repeats: a cavity wall, a party wall, a stud, and that is most
   * of it. So the thicknesses are clustered and only the ones that
   * recur are kept.
   *
   * The threshold is deliberately low. A terrace may have exactly
   * one internal partition, and two occurrences is enough to say a
   * thickness was built rather than drawn by accident.
   */
  const buckets = new Map<number, DetectedWall[]>();
  for (const w of out) {
    const key = Math.round((w.thicknessM * 1000) / 25) * 25;
    const list = buckets.get(key) ?? [];
    list.push(w);
    buckets.set(key, list);
  }
  const common = [...buckets.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 4)
    .flatMap(([, list]) => list);

  return common.length ? common : out;
}

/**
 * The detected walls in metres, y flipped, ready for splitRoomsByWalls.
 *
 * PDF space is y-up with the origin bottom-left; the rest of
 * measure-core works in x/z with z increasing away from the viewer.
 * Converting here keeps that knowledge in one place.
 */
export function wallsToMetres(
  walls: DetectedWall[],
  ptPerM: number,
): { a: { x: number; z: number }; b: { x: number; z: number }; thicknessM: number }[] {
  return walls.map((w) => ({
    a: { x: w.a.x / ptPerM, z: -w.a.y / ptPerM },
    b: { x: w.b.x / ptPerM, z: -w.b.y / ptPerM },
    thicknessM: w.thicknessM,
  }));
}

/**
 * Detected walls, as rooms the rest of the pipeline understands.
 *
 * splitRoomsByWalls was written for RoomPlan's wall centrelines and
 * takes exactly the same input, so a PDF's walls go through the same
 * door as a scan's. The rooms come back as polygons; naming them is
 * the architect's job, so they arrive as "Room 1", "Room 2" and are
 * renamed on screen.
 */
/**
 * Join wall segments that a doorway split in two.
 *
 * A wall with a door in it is drawn as two pieces with a gap, and on
 * a real sheet that gap is 0.8–1.0 m -- far wider than the 0.3 m
 * corner snap the room finder uses. Left alone, every room has holes
 * in its boundary and no room is found at all: the first run on a
 * real plan produced 75 walls and zero rooms.
 *
 * So collinear neighbours are bridged before rooms are looked for. A
 * doorway is a hole in a wall, not the end of it; the wall is one
 * wall, and the opening is drawn separately.
 */
function bridgeOpenings<T extends { a: { x: number; z: number }; b: { x: number; z: number }; thicknessM: number }>(
  walls: T[],
  maxGapM = 1.6,
): T[] {
  const out = walls.map((w) => ({ ...w }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i += 1) {
      for (let j = i + 1; j < out.length && !merged; j += 1) {
        const A = out[i];
        const B = out[j];
        const dA = Math.atan2(A.b.z - A.a.z, A.b.x - A.a.x);
        const dB = Math.atan2(B.b.z - B.a.z, B.b.x - B.a.x);
        const da = Math.abs(((dA - dB) * 180) / Math.PI) % 180;
        if (Math.min(da, 180 - da) > 2) continue;

        // Perpendicular offset between the two lines must be tiny:
        // parallel is not enough, they must be the same wall.
        const ux = Math.cos(dA);
        const uz = Math.sin(dA);
        const off = Math.abs((B.a.x - A.a.x) * -uz + (B.a.z - A.a.z) * ux);
        if (off > 0.12) continue;

        const ends: [{ x: number; z: number }, { x: number; z: number }][] = [
          [A.a, B.a],
          [A.a, B.b],
          [A.b, B.a],
          [A.b, B.b],
        ];
        let best = Infinity;
        for (const [p, q] of ends) {
          best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z));
        }
        if (best > maxGapM) continue;

        // One line through the four endpoints, longest span wins.
        const pts = [A.a, A.b, B.a, B.b];
        let far: [typeof A.a, typeof A.a] = [pts[0], pts[1]];
        let span = -1;
        for (let p = 0; p < pts.length; p += 1) {
          for (let q = p + 1; q < pts.length; q += 1) {
            const d = Math.hypot(pts[p].x - pts[q].x, pts[p].z - pts[q].z);
            if (d > span) {
              span = d;
              far = [pts[p], pts[q]];
            }
          }
        }
        out[i] = { ...A, a: far[0], b: far[1] };
        out.splice(j, 1);
        merged = true;
      }
    }
  }
  return out;
}

export function roomsFromWalls(
  wallsM: { a: { x: number; z: number }; b: { x: number; z: number }; thicknessM: number }[],
  minAreaM2 = 2,
): { name: string; outline: { x: number; z: number }[]; areaM2: number }[] {
  const lines = bridgeOpenings(wallsM).map((w) => ({
    start: w.a,
    end: w.b,
    thicknessM: w.thicknessM,
  }));
  const faces = splitRoomsByWalls(lines, null, { minAreaM2 });
  if (!faces) return [];
  return faces
    .map((outline) => ({
      name: "",
      outline,
      areaM2: Math.abs(polygonAreaXZ(outline)),
    }))
    .filter((r) => r.areaM2 >= minAreaM2)
    .sort((a, b) => b.areaM2 - a.areaM2)
    .map((r, i) => ({ ...r, name: `Room ${i + 1}` }));
}
