/**
 * A single-stroke font, so a label is geometry and not a font request.
 *
 * ── Why a drawing should not ask for a font ───────────────────────
 *
 * The SVG exporter wrote each label as an SVG <text> element naming
 * a font family. That is correct SVG and it renders in a browser.
 * It also means the words only exist if whatever opens the file can
 * find a font, lay out a text run, and honour the fill — and the
 * places these drawings end up are exactly the ones that cannot:
 * CAD importers, the converters behind "insert picture", viewers
 * that substitute a font and lose the metrics, anything rasterising
 * on a machine with a different font set. The drawing arrives with
 * every line in place and not one word on it, which is the one
 * failure that makes a set useless rather than imperfect.
 *
 * Stroking the letters removes the dependency. A label becomes the
 * same kind of object as a wall: line segments at known coordinates.
 * It cannot be substituted, reflowed or dropped, it scales with the
 * drawing, and it prints the same everywhere.
 *
 * This is also what CAD has always done. Single-stroke shape fonts
 * are what drawing offices used on pen plotters and what AutoCAD's
 * txt.shx still is, so the output looks more like a drawing than
 * typeset text did.
 *
 * ── The grid ──────────────────────────────────────────────────────
 *
 * Glyphs are drawn on a grid 4 wide by 7 tall with the baseline at
 * y = 0, x-height 4 and descenders to -2. One grid unit is a tenth
 * of the nominal text height, which puts the cap height at 0.7 of
 * it — the same proportion as the monospace font this replaces, so
 * existing drawings keep their spacing.
 */

/** Polylines on the glyph grid. */
type Glyph = [number, number][][];

const UNITS_PER_EM = 10;
/**
 * Monospaced, like the font it replaces, with room between letters.
 *
 * A glyph is 4 units wide, so at 5.2 the gap between one letter and
 * the next was 1.2 units — about a fifth of a character. Drawn with
 * a round-capped pen roughly 0.55 units thick that gap closes to
 * almost nothing, and a dense string set small, like the email
 * address in the title block, bunches into a solid bar. 5.9 leaves
 * nearly half a character of air, which is what the address needs
 * to be read at 3 mm on a plot.
 */
const ADVANCE = 5.9;

const G: Record<string, Glyph> = {
  " ": [],
  "0": [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 1]]],
  "1": [[[1, 5], [2, 7], [2, 0]], [[0, 0], [4, 0]]],
  "2": [[[0, 6], [1, 7], [3, 7], [4, 6], [4, 5], [0, 1], [0, 0], [4, 0]]],
  "3": [[[0, 7], [4, 7], [2, 4]], [[2, 4], [3, 4], [4, 3], [4, 1], [3, 0], [1, 0], [0, 1]]],
  "4": [[[3, 0], [3, 7], [0, 2], [4, 2]]],
  "5": [[[4, 7], [0, 7], [0, 4], [3, 4], [4, 3], [4, 1], [3, 0], [1, 0], [0, 1]]],
  "6": [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3]]],
  "7": [[[0, 7], [4, 7], [1, 0]]],
  "8": [[[1, 4], [0, 5], [0, 6], [1, 7], [3, 7], [4, 6], [4, 5], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4]]],
  "9": [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 4], [1, 3], [3, 3], [4, 4]]],

  A: [[[0, 0], [2, 7], [4, 0]], [[0.8, 2.6], [3.2, 2.6]]],
  B: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 5], [3, 4], [0, 4]], [[3, 4], [4, 3], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0], [3, 0], [4, 1]]],
  D: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 1], [3, 0], [0, 0]]],
  E: [[[4, 7], [0, 7], [0, 0], [4, 0]], [[0, 4], [3, 4]]],
  F: [[[4, 7], [0, 7], [0, 0]], [[0, 4], [3, 4]]],
  G: [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [2, 3]]],
  H: [[[0, 0], [0, 7]], [[4, 0], [4, 7]], [[0, 4], [4, 4]]],
  I: [[[1, 0], [3, 0]], [[2, 0], [2, 7]], [[1, 7], [3, 7]]],
  J: [[[4, 7], [4, 1], [3, 0], [1, 0], [0, 1]]],
  K: [[[0, 0], [0, 7]], [[4, 7], [0, 3]], [[1.4, 4.1], [4, 0]]],
  L: [[[0, 7], [0, 0], [4, 0]]],
  M: [[[0, 0], [0, 7], [2, 4], [4, 7], [4, 0]]],
  N: [[[0, 0], [0, 7], [4, 0], [4, 7]]],
  O: [[[1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0]]],
  P: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 5], [3, 4], [0, 4]]],
  Q: [[[1, 0], [3, 0], [4, 1], [4, 6], [3, 7], [1, 7], [0, 6], [0, 1], [1, 0]], [[2.5, 1.6], [4.2, -0.2]]],
  R: [[[0, 0], [0, 7], [3, 7], [4, 6], [4, 5], [3, 4], [0, 4]], [[2, 4], [4, 0]]],
  S: [[[4, 6], [3, 7], [1, 7], [0, 6], [0, 5], [1, 4], [3, 4], [4, 3], [4, 1], [3, 0], [1, 0], [0, 1]]],
  T: [[[0, 7], [4, 7]], [[2, 7], [2, 0]]],
  U: [[[0, 7], [0, 1], [1, 0], [3, 0], [4, 1], [4, 7]]],
  V: [[[0, 7], [2, 0], [4, 7]]],
  W: [[[0, 7], [1, 0], [2, 3.5], [3, 0], [4, 7]]],
  X: [[[0, 0], [4, 7]], [[0, 7], [4, 0]]],
  Y: [[[0, 7], [2, 4], [4, 7]], [[2, 4], [2, 0]]],
  Z: [[[0, 7], [4, 7], [0, 0], [4, 0]]],

  a: [[[4, 4], [4, 0]], [[1, 4], [3, 4], [4, 3]], [[4, 1], [3, 2], [1, 2], [0, 1], [1, 0], [3, 0], [4, 1]]],
  b: [[[0, 7], [0, 0]], [[0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3]]],
  c: [[[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
  d: [[[4, 7], [4, 0]], [[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
  e: [[[0, 2], [4, 2], [4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
  f: [[[1, 0], [1, 6], [2, 7], [3.4, 7]], [[0, 4], [3, 4]]],
  g: [[[4, 4], [4, -1], [3, -2], [1, -2], [0, -1]], [[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
  h: [[[0, 7], [0, 0]], [[0, 3], [1, 4], [3, 4], [4, 3], [4, 0]]],
  i: [[[2, 4], [2, 0]], [[2, 5.5], [2, 6.2]], [[1, 0], [3, 0]]],
  j: [[[3, 4], [3, -1], [2, -2], [1, -2], [0, -1]], [[3, 5.5], [3, 6.2]]],
  k: [[[0, 7], [0, 0]], [[3.4, 4], [0, 1.4]], [[1.3, 2.4], [4, 0]]],
  l: [[[1, 7], [1, 1], [2, 0]]],
  m: [[[0, 4], [0, 0]], [[0, 3], [0.8, 4], [1.4, 4], [2, 3], [2, 0]], [[2, 3], [2.6, 4], [3.4, 4], [4, 3], [4, 0]]],
  n: [[[0, 4], [0, 0]], [[0, 3], [1, 4], [3, 4], [4, 3], [4, 0]]],
  o: [[[1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0]]],
  p: [[[0, 4], [0, -2]], [[0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3]]],
  q: [[[4, 4], [4, -2]], [[4, 3], [3, 4], [1, 4], [0, 3], [0, 1], [1, 0], [3, 0], [4, 1]]],
  r: [[[0, 4], [0, 0]], [[0, 3], [1, 4], [3, 4]]],
  s: [[[4, 3], [3, 4], [1, 4], [0, 3.3], [1, 2.2], [3, 1.8], [4, 1], [3, 0], [1, 0], [0, 1]]],
  t: [[[1, 7], [1, 1], [2, 0], [3, 0]], [[0, 4], [3, 4]]],
  u: [[[0, 4], [0, 1], [1, 0], [3, 0], [4, 1]], [[4, 4], [4, 0]]],
  v: [[[0, 4], [2, 0], [4, 4]]],
  w: [[[0, 4], [1, 0], [2, 2.4], [3, 0], [4, 4]]],
  x: [[[0, 0], [4, 4]], [[0, 4], [4, 0]]],
  y: [[[0, 4], [2, 0]], [[4, 4], [1, -2]]],
  z: [[[0, 4], [4, 4], [0, 0], [4, 0]]],

  ".": [[[1.7, 0], [2.3, 0]]],
  ",": [[[2.3, 0.4], [1.6, -0.9]]],
  ":": [[[2, 1], [2, 1.5]], [[2, 3], [2, 3.5]]],
  ";": [[[2, 3], [2, 3.5]], [[2.3, 0.4], [1.6, -0.9]]],
  "+": [[[0.5, 3], [3.5, 3]], [[2, 1.5], [2, 4.5]]],
  "-": [[[0.5, 3], [3.5, 3]]],
  "—": [[[0, 3], [4.8, 3]]],
  "–": [[[0.2, 3], [4, 3]]],
  "/": [[[0, 0], [4, 7]]],
  "\\": [[[0, 7], [4, 0]]],
  "(": [[[3, 7], [1, 5], [1, 2], [3, 0]]],
  ")": [[[1, 7], [3, 5], [3, 2], [1, 0]]],
  "[": [[[3, 7], [1, 7], [1, 0], [3, 0]]],
  "]": [[[1, 7], [3, 7], [3, 0], [1, 0]]],
  "×": [[[0.8, 1.6], [3.2, 4.4]], [[0.8, 4.4], [3.2, 1.6]]],
  "=": [[[0.5, 2.2], [3.5, 2.2]], [[0.5, 3.8], [3.5, 3.8]]],
  /*
   * The at-sign, drawn with fewer strokes than it had.
   *
   * It was a fourteen-point path crowding an inner bowl against
   * an outer ring, and in an email address set at 3 mm the two
   * merged into a blob between the words either side of it. An
   * open ring with a short tail and a plain bowl reads at that
   * size and is still unmistakably an at-sign.
   */
  "@": [
    [[3.6, 1.2], [2.4, 1.2], [2.0, 2.0], [2.4, 2.9], [3.4, 2.9], [3.6, 2.0], [3.6, 1.2]],
    [[3.6, 1.2], [4.0, 1.6], [4.0, 4.4], [3.2, 5.4], [1.2, 5.4], [0.2, 4.2], [0.2, 2.0], [1.2, 0.6], [3.0, 0.6]],
  ],
  "%": [[[0, 0], [4, 7]], [[0.3, 5.4], [1.5, 5.4], [1.5, 7], [0.3, 7], [0.3, 5.4]], [[2.5, 0], [3.7, 0], [3.7, 1.6], [2.5, 1.6], [2.5, 0]]],
  "'": [[[2, 6], [2, 7]]],
  '"': [[[1.4, 6], [1.4, 7]], [[2.6, 6], [2.6, 7]]],
  "!": [[[2, 2], [2, 7]], [[2, 0], [2, 0.5]]],
  "?": [[[0, 6], [1, 7], [3, 7], [4, 6], [4, 5], [2, 3.5], [2, 2]], [[2, 0], [2, 0.5]]],
  "&": [[[4, 0], [1, 4], [1, 6], [2, 7], [3, 6], [3, 5], [0, 2], [0, 1], [1, 0], [2.5, 0], [4, 2]]],
  "#": [[[1.2, 0], [1.8, 7]], [[2.6, 0], [3.2, 7]], [[0.3, 2], [4, 2]], [[0.5, 5], [4.2, 5]]],
};

/*
 * The degree sign, drawn rather than listed.
 *
 * It is a small ring and writing a dozen points for it by hand in
 * the table above would be noise; everything else there is a few
 * strokes long.
 */
G["°"] = [
  Array.from({ length: 13 }, (_, i) => {
    const t = (i / 12) * Math.PI * 2;
    return [2 + Math.cos(t) * 0.85, 5.9 + Math.sin(t) * 0.85] as [number, number];
  }),
];

/** Glyphs the table has, for anything that wants to check first. */
export function hasGlyph(ch: string): boolean {
  return ch in G;
}

/** Width of a string at the given text height, in drawing units. */
export function strokeTextWidth(value: string, heightMm: number): number {
  return value.length * ADVANCE * (heightMm / UNITS_PER_EM);
}

export type StrokeSegment = {
  points: [number, number][];
};

/**
 * A string as polylines, laid out from its left-hand end at (x, y).
 *
 * y is the baseline and grows upward, matching how the rest of the
 * drawing is built; the caller flips it if its own axis runs the
 * other way. Characters the table does not have are skipped rather
 * than drawn as a box: a missing accent should not put a rectangle
 * in the middle of a specification note.
 */
export function strokeText(
  value: string,
  x: number,
  y: number,
  heightMm: number,
): StrokeSegment[] {
  const u = heightMm / UNITS_PER_EM;
  const out: StrokeSegment[] = [];
  let penX = x;
  for (const ch of value) {
    const glyph = G[ch] ?? G[ch.toUpperCase()];
    if (glyph) {
      for (const poly of glyph) {
        out.push({
          points: poly.map(([gx, gy]) => [penX + gx * u, y + gy * u]),
        });
      }
    }
    penX += ADVANCE * u;
  }
  return out;
}
