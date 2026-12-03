/**
 * Elevations that look like elevations.
 *
 * Ours were outlines: a box for the house, a box for each window, a
 * line on the ground. Charlie's gallery set is a different thing —
 * brick coursing across every wall, tile hatching down every roof
 * slope, windows with frames, mullions and cills, doors with panels,
 * chimneys with pots, overall dimensions in red and the practice's
 * NB note in the corner.
 *
 * That difference is not decoration. A planning officer looks at an
 * elevation to see what the street will see, and a flat rectangle
 * with four smaller rectangles in it does not tell them whether the
 * thing is brick or render, tiled or flat, or where the openings
 * actually sit in the wall.
 *
 * ── Hatching, honestly ────────────────────────────────────────────
 *
 * The coursing drawn here is representational: courses at 75 mm,
 * stretcher bond, tiles at 265 mm gauge. It says "brick" and "tile"
 * at a glance, which is what an elevation is for. It is not a
 * setting-out drawing and nobody should count the courses on it.
 */

export type DPt = { x: number; y: number };
export type DLine = { a: DPt; b: DPt; layer: "line" | "hatch" | "dim" | "note" };

/*
 * Coursing at 300 mm, not 75.
 *
 * A brick course is 75 mm and drawing every one of them is exactly
 * what the first attempt did: 7,000 lines on one sheet, and at 1:100
 * the elevations came out as solid blocks of ink. Charlie's gallery
 * sheets band the brickwork rather than count it -- the drawing has
 * to say "brick" at arm's length, not survive being counted.
 *
 * Every fourth course, and no perpends, reads as masonry and leaves
 * the openings visible, which is the whole point of the elevation.
 */
const COURSE_MM = 300;
/** Tile gauge — the exposed part of a plain tile. */
const TILE_GAUGE_MM = 400;
const TILE_WIDTH_MM = 500;

const mm = (v: number) => v / 1000;

/**
 * Brick coursing across a rectangle of wall.
 *
 * Stretcher bond: horizontal courses, with the perpend joints on
 * alternate courses offset by half a brick. Clipped to the
 * rectangle, so it stops where the wall stops rather than running
 * under the windows.
 */
export function brickHatch(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  holes: { x0: number; y0: number; x1: number; y1: number }[] = [],
): DLine[] {
  const out: DLine[] = [];
  const course = mm(COURSE_MM);
  const brick = mm(225);

  const clear = (px: number, py: number) =>
    !holes.some((h) => px > h.x0 && px < h.x1 && py > h.y0 && py < h.y1);

  let row = 0;
  for (let y = y0; y <= y1 + 1e-9; y += course, row += 1) {
    // The course line itself, broken around openings.
    let runStart: number | null = null;
    for (let x = x0; x <= x1 + 1e-9; x += 0.05) {
      const ok = clear(x, y + course / 2) && clear(x, y - course / 2);
      if (ok && runStart === null) runStart = x;
      if ((!ok || x + 0.05 > x1) && runStart !== null) {
        if (x - runStart > 0.08) {
          out.push({ a: { x: runStart, y }, b: { x, y }, layer: "hatch" });
        }
        runStart = null;
      }
    }
    // Perpends every other band only, as a texture rather than a
    // bond pattern: enough to read as brick, few enough to see
    // through.
    if (row % 2 === 0) {
      const offset = brick / 2;
      for (let x = x0 + offset; x <= x1; x += brick * 4) {
        if (!clear(x, y + course / 2)) continue;
        out.push({
          a: { x, y },
          b: { x, y: Math.min(y + course, y1) },
          layer: "hatch",
        });
      }
    }
  }
  return out;
}

/**
 * Plain tiling down a roof slope, drawn as a parallelogram of
 * courses between the eaves line and the ridge.
 */
export function tileHatch(
  eavesLeft: DPt,
  eavesRight: DPt,
  ridgeLeft: DPt,
  ridgeRight: DPt,
): DLine[] {
  const out: DLine[] = [];
  const height = Math.min(ridgeLeft.y, ridgeRight.y) - eavesLeft.y;
  if (height <= 0) return out;
  const gauge = mm(TILE_GAUGE_MM);
  const rows = Math.max(1, Math.floor(height / gauge));

  for (let r = 1; r <= rows; r += 1) {
    const t = (r * gauge) / height;
    const a = {
      x: eavesLeft.x + (ridgeLeft.x - eavesLeft.x) * t,
      y: eavesLeft.y + (ridgeLeft.y - eavesLeft.y) * t,
    };
    const b = {
      x: eavesRight.x + (ridgeRight.x - eavesRight.x) * t,
      y: eavesRight.y + (ridgeRight.y - eavesRight.y) * t,
    };
    out.push({ a, b, layer: "hatch" });

    // Vertical joints, staggered course to course.
    const width = Math.hypot(b.x - a.x, b.y - a.y);
    const step = mm(TILE_WIDTH_MM);
    const stagger = r % 2 === 0 ? step / 2 : 0;
    for (let d = stagger; d < width; d += step) {
      const f = d / width;
      const p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      const prevT = ((r - 1) * gauge) / height;
      const pa = {
        x: eavesLeft.x + (ridgeLeft.x - eavesLeft.x) * prevT,
        y: eavesLeft.y + (ridgeLeft.y - eavesLeft.y) * prevT,
      };
      const pb = {
        x: eavesRight.x + (ridgeRight.x - eavesRight.x) * prevT,
        y: eavesRight.y + (ridgeRight.y - eavesRight.y) * prevT,
      };
      const q = {
        x: pa.x + (pb.x - pa.x) * f,
        y: pa.y + (pb.y - pa.y) * f,
      };
      out.push({ a: p, b: q, layer: "hatch" });
    }
  }
  return out;
}

/**
 * A window: frame, sash subdivision and a cill that projects.
 *
 * Mullions every 700 mm or so, which is roughly where a real window
 * puts them and keeps a 3 m bifold from being drawn as one sheet of
 * glass.
 */
export function windowDetail(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  opts: { transomAt?: number; cill?: boolean } = {},
): DLine[] {
  /*
   * Drawn as a window is built, not as a box with lines in it.
   *
   * On Charlie's screen each light is its own sash: an outer frame,
   * then a separate box inside it per casement, with a real gap
   * between them. A single mullion line between two panes reads as
   * a picture of a window; two sash boxes read as a window.
   */
  const out: DLine[] = [];
  const box = (a: number, b: number, c: number, d: number) => {
    out.push(
      { a: { x: a, y: b }, b: { x: c, y: b }, layer: "line" },
      { a: { x: c, y: b }, b: { x: c, y: d }, layer: "line" },
      { a: { x: c, y: d }, b: { x: a, y: d }, layer: "line" },
      { a: { x: a, y: d }, b: { x: a, y: b }, layer: "line" },
    );
  };

  const outer = mm(70);
  const sash = mm(45);

  // Opening, and the frame set into it.
  box(x0, y0, x1, y1);
  box(x0 + outer, y0 + outer, x1 - outer, y1 - outer);

  const innerX0 = x0 + outer;
  const innerX1 = x1 - outer;
  const innerY0 = y0 + outer;
  const innerY1 = y1 - outer;

  // A head transom where the window is tall enough to have one.
  const head = opts.transomAt ?? (innerY1 - innerY0 > 1.5 ? innerY1 - mm(400) : null);
  if (head && head > innerY0 && head < innerY1) {
    out.push(
      { a: { x: innerX0, y: head }, b: { x: innerX1, y: head }, layer: "line" },
      {
        a: { x: innerX0, y: head - sash },
        b: { x: innerX1, y: head - sash },
        layer: "line",
      },
    );
  }
  const sashTop = head && head > innerY0 && head < innerY1 ? head - sash : innerY1;

  // One sash per light, each with its own frame.
  const width = innerX1 - innerX0;
  const lights = Math.max(1, Math.round(width / 0.65));
  for (let i = 0; i < lights; i += 1) {
    const a = innerX0 + (width * i) / lights;
    const b = innerX0 + (width * (i + 1)) / lights;
    box(a + sash / 2, innerY0 + sash / 2, b - sash / 2, sashTop - sash / 2);
  }

  if (opts.cill !== false) {
    // Cill with a return each end, projecting past the reveal.
    const over = mm(80);
    const depth = mm(70);
    out.push(
      { a: { x: x0 - over, y: y0 }, b: { x: x1 + over, y: y0 }, layer: "line" },
      {
        a: { x: x0 - over, y: y0 - depth },
        b: { x: x1 + over, y: y0 - depth },
        layer: "line",
      },
      {
        a: { x: x0 - over, y: y0 },
        b: { x: x0 - over, y: y0 - depth },
        layer: "line",
      },
      {
        a: { x: x1 + over, y: y0 },
        b: { x: x1 + over, y: y0 - depth },
        layer: "line",
      },
    );
    // Lintel over, the same projection.
    out.push(
      {
        a: { x: x0 - over, y: y1 },
        b: { x: x1 + over, y: y1 },
        layer: "line",
      },
      {
        a: { x: x0 - over, y: y1 + depth },
        b: { x: x1 + over, y: y1 + depth },
        layer: "line",
      },
      { a: { x: x0 - over, y: y1 }, b: { x: x0 - over, y: y1 + depth }, layer: "line" },
      { a: { x: x1 + over, y: y1 }, b: { x: x1 + over, y: y1 + depth }, layer: "line" },
    );
  }

  return out;
}

/** A panelled door, with its frame and two panels. */
export function doorDetail(x0: number, y0: number, x1: number, y1: number): DLine[] {
  const out: DLine[] = [];
  const f = mm(60);
  const box = (a: number, b: number, c: number, d: number) =>
    out.push(
      { a: { x: a, y: b }, b: { x: c, y: b }, layer: "line" },
      { a: { x: c, y: b }, b: { x: c, y: d }, layer: "line" },
      { a: { x: c, y: d }, b: { x: a, y: d }, layer: "line" },
      { a: { x: a, y: d }, b: { x: a, y: b }, layer: "line" },
    );
  box(x0, y0, x1, y1);
  box(x0 + f, y0 + f, x1 - f, y1 - f);
  const midY = y0 + (y1 - y0) * 0.55;
  box(x0 + 3 * f, y0 + 3 * f, x1 - 3 * f, midY - f);
  box(x0 + 3 * f, midY + f, x1 - 3 * f, y1 - 3 * f);
  return out;
}

/** A chimney stack with its pot, hatched as brick. */
export function chimneyDetail(
  x0: number,
  baseY: number,
  width: number,
  height: number,
): DLine[] {
  const x1 = x0 + width;
  const topY = baseY + height;
  const out: DLine[] = [
    { a: { x: x0, y: baseY }, b: { x: x0, y: topY }, layer: "line" },
    { a: { x: x1, y: baseY }, b: { x: x1, y: topY }, layer: "line" },
    { a: { x: x0, y: topY }, b: { x: x1, y: topY }, layer: "line" },
    // Corbelled course near the top, as on the gallery sheets.
    {
      a: { x: x0 - mm(50), y: topY - mm(300) },
      b: { x: x1 + mm(50), y: topY - mm(300) },
      layer: "line",
    },
  ];
  out.push(...brickHatch(x0, baseY, x1, topY - mm(300)));

  // Pot, centred.
  const pw = Math.min(mm(300), width * 0.4);
  const px = x0 + (width - pw) / 2;
  out.push(
    { a: { x: px, y: topY }, b: { x: px, y: topY + mm(450) }, layer: "line" },
    {
      a: { x: px + pw, y: topY },
      b: { x: px + pw, y: topY + mm(450) },
      layer: "line",
    },
    {
      a: { x: px, y: topY + mm(450) },
      b: { x: px + pw, y: topY + mm(450) },
      layer: "line",
    },
  );
  return out;
}

/**
 * The practice's NB note, as it appears on every gallery sheet.
 *
 * Worth carrying over verbatim in substance: it is the sentence that
 * makes clear a drawing from someone else's measurements is not a
 * measured survey, which is exactly what ours are.
 */
export const NB_NOTE = [
  "NB:",
  "ALTHOUGH EVERY EFFORT IS MADE TO ENSURE",
  "THE ACCURACY OF THESE PLANS,",
  "THE MEASUREMENTS ARE NOT GUARANTEED.",
  "ONE SHOULD RETAKE MEASUREMENTS AGAIN.",
  "THE PLANS HAVE BEEN DRAWN AS PER WHAT WAS",
  "VISIBLE UPON A SITE VISIT. THE INTEGRITY OF LOAD",
  "BEARINGS SHOULD BE CHECKED",
];


/**
 * A roof over the existing house, marked as the assumption it is.
 *
 * The survey measures rooms, not roofs: nobody scans a loft with a
 * phone, and a customer is not asked the pitch. So every existing
 * elevation came out as a flat-topped box, which is not what the
 * street sees and not what a planning officer will accept.
 *
 * Drawing a roof from the house form is a better answer than
 * drawing none, provided the drawing says so. 35 degrees is the
 * common UK pitch and what Charlie's gallery houses sit at; gabled
 * where the house is terraced or semi-detached, hipped where it is
 * detached, because that is how they are usually built.
 */
export const ASSUMED_ROOF = {
  // 35, on Harry's instruction: the practice assumes it on every
  // pitched roof it has not measured.
  pitchDeg: 35,
  eavesOverhangM: 0.2,
  /** Stack width and how far it stands above the ridge. */
  chimneyWidthM: 0.9,
  chimneyAboveRidgeM: 0.9,
};

export type ExistingRoof = {
  lines: DLine[];
  ridgeY: number;
  note: string;
};

export function existingRoof(
  u0: number,
  u1: number,
  eavesY: number,
  form: "mid-terrace" | "end-terrace" | "semi" | "detached" | "bungalow" | "flat" | "maisonette",
  opts: { chimney?: boolean; seenFromTheSide?: boolean } = {},
): ExistingRoof {
  const lines: DLine[] = [];
  const width = u1 - u0;
  const hipped = form === "detached" || form === "bungalow";
  const rise = (width / 2) * Math.tan((ASSUMED_ROOF.pitchDeg * Math.PI) / 180);
  const ridgeY = eavesY + rise;
  const o = ASSUMED_ROOF.eavesOverhangM;

  // Eaves line, overhanging both sides as a real roof does.
  lines.push({
    a: { x: u0 - o, y: eavesY },
    b: { x: u1 + o, y: eavesY },
    layer: "line",
  });

  // Fascia and soffit before the slopes, so the roof sits on a
  // line rather than floating off the top of the wall.
  lines.push(...eavesDetail(u0, u1, eavesY));

  if (hipped) {
    // Hips come in by a quarter of the width each side.
    const inset = width * 0.25;
    const l = { x: u0 + inset, y: ridgeY };
    const r = { x: u1 - inset, y: ridgeY };
    lines.push(
      { a: { x: u0 - o, y: eavesY }, b: l, layer: "line" },
      { a: l, b: r, layer: "line" },
      { a: r, b: { x: u1 + o, y: eavesY }, layer: "line" },
      ...ridgeDetail({ x: (l.x + r.x) / 2, y: ridgeY }, l.x, r.x),
    );

  } else {
    const apex = { x: (u0 + u1) / 2, y: ridgeY };
    lines.push(
      { a: { x: u0 - o, y: eavesY }, b: apex, layer: "line" },
      { a: apex, b: { x: u1 + o, y: eavesY }, layer: "line" },
      ...ridgeDetail(apex, apex.x - 0.25, apex.x + 0.25),
    );

  }

  if (opts.chimney !== false && form !== "flat" && form !== "maisonette") {
    /*
     * On the party wall, where a terrace or semi puts it.
     *
     * A chimney in the middle of a gable is a detached house's
     * chimney. Putting it at the shared edge is right far more
     * often than it is wrong, and it is marked assumed either way.
     */
    const w = ASSUMED_ROOF.chimneyWidthM;
    const at =
      form === "mid-terrace" || form === "end-terrace" || form === "semi"
        ? u1 - w - 0.2
        : (u0 + u1) / 2 - w / 2;
    lines.push(
      ...chimneyWithPots(
        at,
        eavesY - 0.4,
        w,
        ridgeY - eavesY + ASSUMED_ROOF.chimneyAboveRidgeM + 0.4,
        2,
      ),
    );
  }

  return {
    lines,
    ridgeY,
    note: `Roof and chimney shown indicatively: ${ASSUMED_ROOF.pitchDeg}° pitch ${
      hipped ? "hipped" : "gabled"
    }, assumed — not surveyed. Confirm on site before submission.`,
  };
}

/*
 * ── What a drawn elevation actually has on it ─────────────────────
 *
 * Charlie's own CAD, on screen, settled the question: the elevations
 * are line drawings, not hatched ones. No brick coursing at all.
 * What makes them read as a house is the architectural detail --
 * quoins stepping up the corners and down the window jambs, a double
 * line at the eaves for the fascia, a plinth band at the base, glazing
 * bars in the door, chimneys with two or three pots.
 *
 * So the coursing above is kept for the odd case that wants it and
 * is off by default, and these go on instead.
 */

/** Quoin blocks up a vertical edge: the stepped corner stones. */
export function quoins(
  x: number,
  y0: number,
  y1: number,
  opts: { side?: "left" | "right"; blockMm?: number; projectMm?: number } = {},
): DLine[] {
  const out: DLine[] = [];
  const block = mm(opts.blockMm ?? 300);
  const proj = mm(opts.projectMm ?? 110) * (opts.side === "right" ? -1 : 1);

  let i = 0;
  for (let y = y0; y + block <= y1 + 1e-9; y += block, i += 1) {
    // Alternate courses stand proud; the others sit back, which is
    // what gives a quoin its stepped edge.
    if (i % 2 === 1) continue;
    out.push(
      { a: { x, y }, b: { x: x - proj, y }, layer: "line" },
      { a: { x: x - proj, y }, b: { x: x - proj, y: y + block }, layer: "line" },
      { a: { x: x - proj, y: y + block }, b: { x, y: y + block }, layer: "line" },
    );
  }
  return out;
}

/*
 * Eaves and ridge, to Charlie's standing figures.
 *
 * He gave them as a list: gutter 100 wide by 65 deep, eaves 200,
 * fascia 200, ridge 100. They are what the practice assumes on
 * anything it has not measured, so they belong here as named
 * constants rather than being typed into each job.
 */
export const EAVES = {
  overhangMm: 200,
  fasciaDepthMm: 200,
  gutterWidthMm: 100,
  gutterDepthMm: 65,
  ridgeMm: 100,
};

/** Eaves: soffit, fascia, and the gutter hung off it. */
export function eavesDetail(u0: number, u1: number, y: number): DLine[] {
  const o = mm(EAVES.overhangMm);
  const fascia = mm(EAVES.fasciaDepthMm);
  const gw = mm(EAVES.gutterWidthMm);
  const gd = mm(EAVES.gutterDepthMm);

  const out: DLine[] = [
    { a: { x: u0 - o, y }, b: { x: u1 + o, y }, layer: "line" },
    { a: { x: u0 - o, y: y + fascia }, b: { x: u1 + o, y: y + fascia }, layer: "line" },
    { a: { x: u0 - o, y }, b: { x: u0 - o, y: y + fascia }, layer: "line" },
    { a: { x: u1 + o, y }, b: { x: u1 + o, y: y + fascia }, layer: "line" },
  ];

  /*
   * The gutter, hung on the fascia and seen in section at each end
   * of the run -- which is what an elevation actually shows.
   */
  const gTop = y + fascia - mm(20);
  for (const x of [u0 - o, u1 + o]) {
    const dir = x < (u0 + u1) / 2 ? -1 : 1;
    out.push(
      { a: { x, y: gTop }, b: { x: x + gw * dir, y: gTop }, layer: "line" },
      { a: { x: x + gw * dir, y: gTop }, b: { x: x + gw * dir, y: gTop - gd }, layer: "line" },
      { a: { x: x + gw * dir, y: gTop - gd }, b: { x, y: gTop - gd }, layer: "line" },
    );
  }
  out.push({
    a: { x: u0 - o, y: gTop - gd },
    b: { x: u1 + o, y: gTop - gd },
    layer: "line",
  });

  return out;
}

/** A ridge capping, 100 mm deep, over the apex. */
export function ridgeDetail(apex: DPt, u0: number, u1: number): DLine[] {
  const r = mm(EAVES.ridgeMm);
  return [
    { a: { x: u0, y: apex.y + r }, b: { x: u1, y: apex.y + r }, layer: "line" },
    { a: { x: u0, y: apex.y }, b: { x: u0, y: apex.y + r }, layer: "line" },
    { a: { x: u1, y: apex.y }, b: { x: u1, y: apex.y + r }, layer: "line" },
  ];
}

/**
 * A plinth band at the base of the wall, with the DPC line in it.
 *
 * The practice assumes the damp proof course sits 250 mm above
 * finished ground level, and on an elevation that is a line the
 * builder sets the first course off.
 */
export const DPC_ABOVE_GROUND_MM = 250;

export function plinth(u0: number, u1: number, groundY: number): DLine[] {
  const h = mm(450);
  const p = mm(60);
  return [
    { a: { x: u0 - p, y: groundY }, b: { x: u1 + p, y: groundY }, layer: "line" },
    {
      a: { x: u0 - p, y: groundY + h },
      b: { x: u1 + p, y: groundY + h },
      layer: "line",
    },
    { a: { x: u0 - p, y: groundY }, b: { x: u0 - p, y: groundY + h }, layer: "line" },
    { a: { x: u1 + p, y: groundY }, b: { x: u1 + p, y: groundY + h }, layer: "line" },
    {
      a: { x: u0 - p, y: groundY + mm(DPC_ABOVE_GROUND_MM) },
      b: { x: u1 + p, y: groundY + mm(DPC_ABOVE_GROUND_MM) },
      layer: "line",
    },
  ];
}

/**
 * A glazed entrance door, with everything a door has.
 *
 * The first version was a frame, a shallow panel and some bars,
 * which at drawing scale read as a barred box. A door on Charlie's
 * sheets has a lintel over it, a threshold under it, a deep enough
 * bottom panel to see, and a mid-rail between panel and glazing.
 */
export function glazedDoor(x0: number, y0: number, x1: number, y1: number): DLine[] {
  /*
   * Four lines fewer than before, and clearer for it.
   *
   * The previous door was an opening inside a frame inside a leaf
   * inside a panel -- four nested rectangles within 140 mm of each
   * other, which at sheet scale is a smudge. A door reads as a
   * door from its frame, its panel and its glazing. That is all
   * this draws now.
   */
  const out: DLine[] = [];
  const f = mm(90);
  const box = (a: number, b: number, c: number, d: number) =>
    out.push(
      { a: { x: a, y: b }, b: { x: c, y: b }, layer: "line" },
      { a: { x: c, y: b }, b: { x: c, y: d }, layer: "line" },
      { a: { x: c, y: d }, b: { x: a, y: d }, layer: "line" },
      { a: { x: a, y: d }, b: { x: a, y: b }, layer: "line" },
    );

  // The opening, and the leaf inside it.
  box(x0, y0, x1, y1);
  box(x0 + f, y0, x1 - f, y1 - f);

  // Solid panel below, glazing above, one rail between.
  const railY = y0 + (y1 - y0) * 0.4;
  box(x0 + 2 * f, y0 + f, x1 - 2 * f, railY);
  out.push({
    a: { x: x0 + f, y: railY + mm(120) },
    b: { x: x1 - f, y: railY + mm(120) },
    layer: "line",
  });
  const lights = 3;
  for (let i = 1; i < lights; i += 1) {
    const x = x0 + f + ((x1 - x0 - 2 * f) * i) / lights;
    out.push({
      a: { x, y: railY + mm(120) },
      b: { x, y: y1 - f },
      layer: "line",
    });
  }

  // Lintel over, projecting, as the windows have.
  const over = mm(90);
  const d = mm(80);
  out.push(
    { a: { x: x0 - over, y: y1 }, b: { x: x1 + over, y: y1 }, layer: "line" },
    { a: { x: x0 - over, y: y1 + d }, b: { x: x1 + over, y: y1 + d }, layer: "line" },
    { a: { x: x0 - over, y: y1 }, b: { x: x0 - over, y: y1 + d }, layer: "line" },
    { a: { x: x1 + over, y: y1 }, b: { x: x1 + over, y: y1 + d }, layer: "line" },
  );

  return out;
}

/** A stack with two or three pots, as a real chimney has. */
export function chimneyWithPots(
  x0: number,
  baseY: number,
  width: number,
  height: number,
  pots = 2,
): DLine[] {
  const x1 = x0 + width;
  const topY = baseY + height;
  const out: DLine[] = [
    { a: { x: x0, y: baseY }, b: { x: x0, y: topY }, layer: "line" },
    { a: { x: x1, y: baseY }, b: { x: x1, y: topY }, layer: "line" },
    { a: { x: x0, y: topY }, b: { x: x1, y: topY }, layer: "line" },
  ];
  // Corbelled cap: two courses stepping out.
  for (const [d, h] of [
    [mm(60), mm(120)],
    [mm(110), mm(240)],
  ]) {
    out.push(
      { a: { x: x0 - d, y: topY - h }, b: { x: x1 + d, y: topY - h }, layer: "line" },
      { a: { x: x0 - d, y: topY - h }, b: { x: x0 - d, y: topY }, layer: "line" },
      { a: { x: x1 + d, y: topY - h }, b: { x: x1 + d, y: topY }, layer: "line" },
    );
  }
  const potW = Math.min(mm(260), (width / pots) * 0.6);
  const gap = (width - pots * potW) / (pots + 1);
  for (let i = 0; i < pots; i += 1) {
    const px = x0 + gap + i * (potW + gap);
    out.push(
      { a: { x: px, y: topY }, b: { x: px, y: topY + mm(520) }, layer: "line" },
      {
        a: { x: px + potW, y: topY },
        b: { x: px + potW, y: topY + mm(520) },
        layer: "line",
      },
      {
        a: { x: px, y: topY + mm(520) },
        b: { x: px + potW, y: topY + mm(520) },
        layer: "line",
      },
    );
  }
  return out;
}
