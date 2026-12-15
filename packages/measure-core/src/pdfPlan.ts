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
export type PdfPage = {
  lines: PdfLine[];
  texts: PdfText[];
  /**
   * Closed subpaths, as point loops.
   *
   * Kept separately from the flattened lines because a wall is often
   * one of these: this exporter draws every wall as a closed
   * rectangle, and knowing that four lines belong to one shape is
   * the difference between finding the wall and finding four lines.
   */
  paths: PdfPt[][];
  /**
   * How many images the sheet paints.
   *
   * A drawing exported as a picture -- scanned, or tiled into
   * JPEGs by the CAD package on the way out -- has no linework to
   * trace, however much it looks like a plan on screen. Without
   * this the tracer finds the handful of vectors that survived
   * (dimension lines, a north point, the title-block rules),
   * measures those, and reports a 4 by 1 m building. Knowing a
   * sheet is a picture is what lets the refusal name the real
   * reason instead of blaming the geometry.
   */
  images?: number;
};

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
  const paths: PdfPt[][] = [];
  let sub: PdfPt[] = [];
  const closeSub = (closed: boolean) => {
    if (closed && sub.length >= 3) paths.push(sub);
    sub = [];
  };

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
          closeSub(false);
          cur = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
          start = cur;
          sub = [cur];
        }
        break;
      case "l":
        if (nums.length >= 2 && cur) {
          const p = apply(ctm, nums[nums.length - 2], nums[nums.length - 1]);
          lines.push({ a: cur, b: p });
          sub.push(p);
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
          closeSub(true);
          sub = [start];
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
          paths.push([c0, c1, c2, c3]);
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

  // A path left open at the end of the stream is still a shape if
  // its ends meet; painting operators close it implicitly.
  if (sub.length >= 3) {
    const first = sub[0];
    const last = sub[sub.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 0.5) paths.push(sub);
  }

  return { lines, texts, paths };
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
  /** How the figure was arrived at. */
  source?: "stated" | "measured";
  /**
   * Set when the sheet's own scale note and the printed dimensions
   * disagree, which usually means the drawing was reprinted at
   * another size and still carries its original note.
   */
  disagrees?: boolean;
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
/**
 * The scale the drawing says it is.
 *
 * ── Why this comes first now ──────────────────────────────────────
 *
 * The scale used to be inferred: find the printed dimensions, match
 * each to a line near it, and take the figure they agree on. That
 * is clever, and on a real set of drawings it was confidently
 * wrong. A client's drawing package for 65 Beverstone Road states
 * "1:50" on every sheet; the inference read 29.6 points per metre
 * on the existing ground floor, which is almost exactly half the
 * truth, and reported itself confident with sixteen dimensions
 * agreeing. Everything downstream inherited it, which is why that
 * sheet found no rooms at all in a hundred and fifty-one walls.
 *
 * Sixteen dimensions agreeing on half the right answer is not a
 * fluke to be tuned away: a dimension line spanning two bays, or a
 * figure sitting between a pair of arrows, matches a segment of
 * half its length just as neatly as the right one.
 *
 * Meanwhile the sheet says what it is, in words, in the title
 * block. A PDF point is an absolute unit -- a seventy-second of an
 * inch -- so a stated 1:50 is 56.69 points per metre exactly, with
 * nothing to infer. The inference stays as a cross-check and for
 * sheets that say nothing.
 *
 * It can still be wrong: a drawing printed "fit to A3" from an A1
 * sheet carries its original scale note and is no longer at it. So
 * the stated scale is checked against the inference, and where
 * they disagree by more than a tenth the drawing is reported as
 * uncertain rather than quietly believed.
 */
export function scaleFromText(page: PdfPage): number | null {
  const scales: number[] = [];
  for (const t of page.texts) {
    /* "1:50", "1 : 100", "Scale 1:50". Not "1:50 / 1:100", which
     * is a sheet carrying two scales and cannot settle either. */
    const all = [...t.value.matchAll(/\b1\s*[:：]\s*(\d{1,4})\b/g)].map((m) =>
      Number(m[1]),
    );
    if (all.length === 1) scales.push(all[0]);
  }
  if (!scales.length) return null;

  /* The commonest, and on a tie the larger drawing -- a sheet
   * mentioning both 1:50 and 1:100 is usually mostly the former
   * with a location plan in the corner. */
  const counts = new Map<number, number>();
  for (const s of scales) counts.set(s, (counts.get(s) ?? 0) + 1);
  let best = 0;
  let bestN = 0;
  for (const [s, n] of counts) {
    if (n > bestN || (n === bestN && s < best)) {
      best = s;
      bestN = n;
    }
  }
  if (![20, 25, 50, 100, 200, 500, 1250, 2500].includes(best)) return null;
  // 1 m at 1:s is 1000/s mm, and a point is 25.4/72 mm.
  return (1000 / best) * (72 / 25.4);
}

export function calibrateScale(page: PdfPage): Calibration | null {
  const stated = scaleFromText(page);

  /*
   * A stated scale with nothing to check it against is still a
   * scale. The inference gives up in three places below -- no
   * dimension text, nothing near enough to match, no cluster --
   * and a sheet with a clean title block and no figures printed on
   * it hits all three, which is the case this was added for.
   *
   * It is tried first and overruled below only where the printed
   * dimensions actually disagree with it.
   */
  const asStated = (): Calibration | null =>
    stated
      ? {
          ptPerM: stated,
          agreed: 0,
          spread: 0,
          nearestScale: Math.round(1000 / ((stated / 72) * 25.4)),
          confident: true,
          source: "stated",
        }
      : null;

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
  if (labels.length < 1) return asStated();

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
  if (!candidates.length) return asStated();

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
  if (cluster.length < 2) return asStated();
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

  const measuredOk = distinctLabels >= 3 && cluster.length >= 4 && spread < 0.04;

  if (stated) {
    /* Within a tenth is agreement; beyond it one of the two is
     * describing a different piece of paper. */
    const disagrees = Math.abs(stated - ptPerM) / stated > 0.1;
    return {
      ptPerM: stated,
      agreed: cluster.length,
      spread,
      nearestScale: Math.round(1000 / ((stated / 72) * 25.4)),
      /* Believed unless the dimensions on the sheet say otherwise.
       * A reprint at another size keeps its original scale note,
       * and the figures printed on it are the ones that were
       * measured from the building. */
      confident: !disagrees,
      source: "stated",
      disagrees,
    };
  }

  return {
    ptPerM,
    agreed: cluster.length,
    spread,
    nearestScale,
    confident: measuredOk,
    source: "measured",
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

/**
 * Walls, from the rectangles they are drawn as.
 *
 * Generic parallel-line pairing was the first attempt and it failed
 * on a real drawing in an instructive way: it found every little box
 * at a door or window -- those are rectangles too, and small ones are
 * easy to pair -- while missing the long wall runs either side, and
 * finding several of them twice. Nothing it detected was a wall, so
 * no room could close.
 *
 * This exporter, like most, draws a wall as a closed rectangle. Read
 * the rectangles and the ambiguity disappears: the long axis is the
 * wall, the short side is its thickness, and a shape that is not a
 * long thin rectangle is not considered at all.
 */
export function detectWallRects(
  page: PdfPage,
  ptPerM: number,
  opts: { minThicknessM?: number; maxThicknessM?: number; minLengthM?: number; maxLengthM?: number } = {},
): DetectedWall[] {
  const minT = (opts.minThicknessM ?? 0.06) * ptPerM;
  const maxT = (opts.maxThicknessM ?? 0.45) * ptPerM;
  const minL = (opts.minLengthM ?? 0.5) * ptPerM;
  const maxL = (opts.maxLengthM ?? 25) * ptPerM;

  const out: DetectedWall[] = [];

  for (const path of page.paths) {
    // Drop a repeated closing point, then require four corners.
    const pts = path.slice();
    if (
      pts.length > 1 &&
      Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.5
    ) {
      pts.pop();
    }
    if (pts.length !== 4) continue;

    const side = (i: number) => ({
      a: pts[i],
      b: pts[(i + 1) % 4],
      len: Math.hypot(pts[(i + 1) % 4].x - pts[i].x, pts[(i + 1) % 4].y - pts[i].y),
    });
    const s = [side(0), side(1), side(2), side(3)];

    // Opposite sides equal, adjacent sides square: a rectangle.
    const nearly = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 0.08 + 0.5;
    if (!nearly(s[0].len, s[2].len) || !nearly(s[1].len, s[3].len)) continue;
    const dot =
      ((s[0].b.x - s[0].a.x) * (s[1].b.x - s[1].a.x) +
        (s[0].b.y - s[0].a.y) * (s[1].b.y - s[1].a.y)) /
      ((s[0].len || 1) * (s[1].len || 1));
    if (Math.abs(dot) > 0.08) continue;

    const long = s[0].len >= s[1].len ? s[0] : s[1];
    const short = s[0].len >= s[1].len ? s[1] : s[0];
    if (long.len < minL || long.len > maxL) continue;
    if (short.len < minT || short.len > maxT) continue;
    // A wall is longer than it is thick. A square pier is not a wall.
    if (long.len < short.len * 1.6) continue;

    // The centreline: the long side, moved in by half the thickness.
    const ux = (long.b.x - long.a.x) / long.len;
    const uy = (long.b.y - long.a.y) / long.len;
    const inward = { x: short.b.x - short.a.x, y: short.b.y - short.a.y };
    const sign =
      inward.x * -uy + inward.y * ux > 0 ? 1 : -1;
    const half = short.len / 2;
    const ox = -uy * half * sign;
    const oy = ux * half * sign;

    out.push({
      a: { x: long.a.x + ox, y: long.a.y + oy },
      b: { x: long.b.x + ox, y: long.b.y + oy },
      thicknessM: short.len / ptPerM,
    });
  }

  return out;
}

/**
 * Whichever reading of the drawing finds more wall.
 *
 * Rectangles are how most exporters draw walls, but not all: some
 * write two separate face lines and no closed shape. Rather than ask
 * which kind of file this is, run both and keep the one that found
 * more total wall length -- the wrong reading of a drawing finds
 * scraps, the right one finds the building.
 */
export function detectWallsBest(
  page: PdfPage,
  ptPerM: number,
): { walls: DetectedWall[]; how: "rectangles" | "line pairs" } {
  const rects = detectWallRects(page, ptPerM);
  const pairs = detectWalls(page, ptPerM);
  const total = (w: DetectedWall[]) =>
    w.reduce((s, x) => s + Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y), 0);
  return total(rects) >= total(pairs)
    ? { walls: rects, how: "rectangles" }
    : { walls: pairs, how: "line pairs" };
}

/**
 * Walls from any closed polygon, however many corners it has.
 *
 * The four-corner rule found the small boxes at doors and windows
 * and skipped the long runs, because this exporter draws the
 * external and party walls as a single polygon tracing right round
 * the house -- twenty or thirty corners, not four.
 *
 * So instead of recognising whole shapes, walk the sides. For each
 * side long enough to be a wall, look for the side opposite: the one
 * running parallel, within a wall's thickness, overlapping along its
 * length. That is the other face of the same wall whether the
 * polygon is a rectangle, an L, or the whole perimeter.
 *
 * Working within one polygon at a time is what makes this safe. Two
 * sides of the same shape that face each other across 250 mm are a
 * wall; two unrelated lines that happen to be 250 mm apart, which is
 * what tripped up the first attempt, never get compared.
 */
export function detectWallsInPaths(
  page: PdfPage,
  ptPerM: number,
  opts: { minThicknessM?: number; maxThicknessM?: number; minLengthM?: number; maxLengthM?: number } = {},
): DetectedWall[] {
  const minT = (opts.minThicknessM ?? 0.06) * ptPerM;
  const maxT = (opts.maxThicknessM ?? 0.45) * ptPerM;
  const minL = (opts.minLengthM ?? 0.5) * ptPerM;
  const maxL = (opts.maxLengthM ?? 25) * ptPerM;

  const out: DetectedWall[] = [];

  for (const path of page.paths) {
    const pts = path.slice();
    if (
      pts.length > 1 &&
      Math.hypot(
        pts[0].x - pts[pts.length - 1].x,
        pts[0].y - pts[pts.length - 1].y,
      ) < 0.5
    ) {
      pts.pop();
    }
    if (pts.length < 4) continue;

    const sides = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return { a: p, b: q, len: Math.hypot(q.x - p.x, q.y - p.y) };
    });

    const taken = new Set<number>();
    // Longest side first, for the same reason as before: the
    // strongest evidence should claim its partner before a stub can.
    const order = sides
      .map((s, i) => i)
      .filter((i) => sides[i].len >= minL && sides[i].len <= maxL)
      .sort((a, b) => sides[b].len - sides[a].len);

    for (const i of order) {
      if (taken.has(i)) continue;
      const A = sides[i];
      const ux = (A.b.x - A.a.x) / A.len;
      const uy = (A.b.y - A.a.y) / A.len;

      let best = -1;
      let bestScore = -Infinity;
      let bestGap = 0;
      for (const j of order) {
        if (j === i || taken.has(j)) continue;
        const B = sides[j];
        const vx = (B.b.x - B.a.x) / B.len;
        const vy = (B.b.y - B.a.y) / B.len;
        // Parallel, either direction: the far face of a wall runs
        // back the other way round the polygon.
        if (Math.abs(ux * vx + uy * vy) < 0.995) continue;

        const gap = Math.abs((B.a.x - A.a.x) * -uy + (B.a.y - A.a.y) * ux);
        if (gap < minT || gap > maxT) continue;

        const s0 = (B.a.x - A.a.x) * ux + (B.a.y - A.a.y) * uy;
        const s1 = (B.b.x - A.a.x) * ux + (B.b.y - A.a.y) * uy;
        const overlap =
          Math.min(A.len, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1));
        if (overlap < minL * 0.5) continue;

        const score = overlap - gap;
        if (score > bestScore) {
          bestScore = score;
          best = j;
          bestGap = gap;
        }
      }

      if (best < 0) continue;
      const B = sides[best];
      taken.add(i);
      taken.add(best);

      // Centreline over the run the two faces share, so a wall stops
      // where it stops rather than running past its own corner.
      const s0 = (B.a.x - A.a.x) * ux + (B.a.y - A.a.y) * uy;
      const s1 = (B.b.x - A.a.x) * ux + (B.b.y - A.a.y) * uy;
      const from = Math.max(0, Math.min(s0, s1));
      const to = Math.min(A.len, Math.max(s0, s1));

      const sign = (B.a.x - A.a.x) * -uy + (B.a.y - A.a.y) * ux > 0 ? 1 : -1;
      const ox = -uy * (bestGap / 2) * sign;
      const oy = ux * (bestGap / 2) * sign;

      out.push({
        a: { x: A.a.x + ux * from + ox, y: A.a.y + uy * from + oy },
        b: { x: A.a.x + ux * to + ox, y: A.a.y + uy * to + oy },
        thicknessM: bestGap / ptPerM,
      });
    }
  }

  return out;
}

export type DetectedOpening = {
  /** Centre of the gap, in metres. */
  at: { x: number; z: number };
  widthM: number;
  /** Which way the wall runs, degrees 0-180. */
  angleDeg: number;
  kind: "door" | "window";
};

/**
 * Openings, as the gaps between collinear wall segments.
 *
 * A drawing does not draw a door: it stops the wall, draws a swing
 * and starts the wall again. So the opening is the hole, and the
 * hole is what can be measured -- two segments on the same line with
 * clear air between them.
 *
 * Width decides what it is. Up to 1.1 m is a door, wider is a
 * window or a pair of doors; that is the same rule a draughtsman
 * applies at a glance and it is right far more often than not.
 */
export function detectOpenings(
  wallsM: { a: { x: number; z: number }; b: { x: number; z: number } }[],
  opts: { minM?: number; maxM?: number } = {},
): DetectedOpening[] {
  const minGap = opts.minM ?? 0.6;
  const maxGap = opts.maxM ?? 3.2;
  const out: DetectedOpening[] = [];

  for (let i = 0; i < wallsM.length; i += 1) {
    for (let j = i + 1; j < wallsM.length; j += 1) {
      const A = wallsM[i];
      const B = wallsM[j];
      const angA = Math.atan2(A.b.z - A.a.z, A.b.x - A.a.x);
      const angB = Math.atan2(B.b.z - B.a.z, B.b.x - B.a.x);
      const diff = Math.abs(((angA - angB) * 180) / Math.PI) % 180;
      if (Math.min(diff, 180 - diff) > 2) continue;

      const ux = Math.cos(angA);
      const uz = Math.sin(angA);
      // Same line, not merely parallel.
      const off = Math.abs((B.a.x - A.a.x) * -uz + (B.a.z - A.a.z) * ux);
      if (off > 0.12) continue;

      // The nearest pair of ends, and the clear distance between.
      let best: { gap: number; p: { x: number; z: number }; q: { x: number; z: number } } | null = null;
      for (const p of [A.a, A.b]) {
        for (const q of [B.a, B.b]) {
          const gap = Math.hypot(p.x - q.x, p.z - q.z);
          if (!best || gap < best.gap) best = { gap, p, q };
        }
      }
      if (!best || best.gap < minGap || best.gap > maxGap) continue;

      out.push({
        at: { x: (best.p.x + best.q.x) / 2, z: (best.p.z + best.q.z) / 2 },
        widthM: Number(best.gap.toFixed(2)),
        angleDeg: ((angA * 180) / Math.PI + 180) % 180,
        kind: best.gap <= 1.1 ? "door" : "window",
      });
    }
  }

  // One opening per place: the same gap is found from both sides.
  const kept: DetectedOpening[] = [];
  for (const o of out) {
    if (kept.some((k) => Math.hypot(k.at.x - o.at.x, k.at.z - o.at.z) < 0.4)) continue;
    kept.push(o);
  }
  return kept;
}

/**
 * Room names, taken from the labels already on the client's drawing.
 *
 * They wrote "KITCHEN/DINING" on it; retyping that is work nobody
 * should do. Only labels inside the plan's own extent are taken, so
 * the title block and the notes column stay out of it.
 */
export function roomLabels(
  page: PdfPage,
  ptPerM: number,
  bounds: { x0: number; z0: number; x1: number; z1: number },
): { at: { x: number; z: number }; text: string }[] {
  const out: { at: { x: number; z: number }; text: string }[] = [];
  for (const t of page.texts) {
    const v = t.value.replace(/[\u0000-\u001f]/g, "").trim();
    if (!v || v.length < 3 || v.length > 24) continue;
    // A room label is a word, not a dimension.
    if (/^\d/.test(v)) continue;
    if (!/^[A-Za-z][A-Za-z /&'-]*$/.test(v)) continue;
    const at = { x: t.at.x / ptPerM, z: -t.at.y / ptPerM };
    if (at.x < bounds.x0 || at.x > bounds.x1) continue;
    if (at.z < bounds.z0 || at.z > bounds.z1) continue;
    out.push({ at, text: v.toUpperCase() });
  }
  return out;
}
