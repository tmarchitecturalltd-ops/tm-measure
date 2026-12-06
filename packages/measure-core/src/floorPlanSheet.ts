/**
 * A floor plan drawn the way the elevations are drawn.
 *
 * Same bargain as elevationSheet.ts: the lineweight hierarchy
 * carries meaning, every figure on the sheet is parametric, and
 * nothing says "assumed" on the face of the drawing.
 *
 * ── What a plan has to say that an elevation does not ─────────────
 *
 * A wall in plan is cut through, so it has two faces and a hatch
 * between them, and it is the heaviest thing on the sheet. An
 * opening is a gap in that hatch with a frame in it and, for a
 * door, an arc showing which way it swings and into which room —
 * the two things a Part M check and a furniture layout both need.
 * A room is not a shape, it is a name and an area in square metres,
 * because that is what a planning officer counts and what a client
 * reads first. And the plan is the only drawing with a north point
 * on it, which is what makes every other drawing's orientation
 * mean something.
 *
 * ── Existing, demolished, proposed ────────────────────────────────
 *
 * Shown in line type, which is the convention: solid for what is
 * there, dashed for what comes down, and hatched heavier for what
 * is new. A reader can tell the three apart from across a table
 * without reading a key, which is the test.
 */

import { rowsBounds, shiftRows, titleBlockRows, type ElevSheetInfo } from "./elevationTitleBlock.ts";
import {
  roomArea,
  type FloorPlan,
  type FpOpening,
  type FpWall,
  type Pt2,
  type WorkStatus,
} from "./floorPlanModel.ts";

export type PlanLayer =
  | "A-WALL-EXTR"
  | "A-WALL-INTR"
  | "A-WALL-DEMO"
  | "A-WALL-NEW"
  | "A-DOOR"
  | "A-GLAZ"
  | "A-FLOR-STRS"
  | "A-FLOR-FIXT"
  | "A-ANNO-DIMS"
  | "A-ANNO-TEXT"
  | "A-ANNO-HATC";

/** Layer, colour, and lineweight in hundredths of a millimetre. */
export const PLAN_LAYERS: {
  name: PlanLayer;
  colour: number;
  lineweightMm: number;
}[] = [
  { name: "A-WALL-EXTR", colour: 7, lineweightMm: 0.5 },
  { name: "A-WALL-INTR", colour: 7, lineweightMm: 0.5 },
  { name: "A-WALL-DEMO", colour: 8, lineweightMm: 0.25 },
  { name: "A-WALL-NEW", colour: 1, lineweightMm: 0.5 },
  { name: "A-DOOR", colour: 7, lineweightMm: 0.25 },
  { name: "A-GLAZ", colour: 7, lineweightMm: 0.25 },
  { name: "A-FLOR-STRS", colour: 7, lineweightMm: 0.25 },
  { name: "A-FLOR-FIXT", colour: 8, lineweightMm: 0.13 },
  { name: "A-ANNO-DIMS", colour: 3, lineweightMm: 0.13 },
  { name: "A-ANNO-TEXT", colour: 1, lineweightMm: 0.13 },
  { name: "A-ANNO-HATC", colour: 8, lineweightMm: 0.13 },
];

/** The layer table entries, with lineweights, for a DXF header. */
export function planLayerRows(): string[] {
  const out: string[] = [];
  for (const l of PLAN_LAYERS) {
    out.push(
      pair(0, "LAYER"),
      pair(2, l.name),
      pair(70, 0),
      pair(62, l.colour),
      pair(6, "CONTINUOUS"),
      pair(370, Math.round(l.lineweightMm * 100)),
    );
  }
  return out;
}

type Row = string;
const pair = (code: number, value: string | number) => code + "\n" + value;

/** The smallest text on a plan, in millimetres. Same floor as the
 *  elevations, for the same reason: 1.5 mm on an A3 print. */
const MIN_TEXT = 150;
const CHAR_W = (MIN_TEXT / 1000) * 0.59;

/** Plan x/z in metres to DXF x/y in millimetres, y up the page. */
function line(layer: string, a: Pt2, b: Pt2): Row {
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, (a.x * 1000).toFixed(1)),
    pair(20, (-a.z * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(11, (b.x * 1000).toFixed(1)),
    pair(21, (-b.z * 1000).toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(layer: string, at: Pt2, heightMm: number, value: string): Row {
  return [
    pair(0, "TEXT"),
    pair(8, layer),
    pair(10, (at.x * 1000).toFixed(1)),
    pair(20, (-at.z * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(40, heightMm.toFixed(1)),
    pair(1, value.replace(/\n/g, " ")),
  ].join("\n");
}

/** Dashes drawn as dashes; R12 linetypes are not worth the risk. */
function dashed(layer: string, a: Pt2, b: Pt2, dashM = 0.15): Row[] {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return [];
  const steps = Math.max(1, Math.floor(len / (dashM * 2)));
  const out: Row[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t0 = (i * 2 * dashM) / len;
    const t1 = Math.min(((i * 2 + 1) * dashM) / len, 1);
    out.push(
      line(
        layer,
        { x: a.x + dx * t0, z: a.z + dz * t0 },
        { x: a.x + dx * t1, z: a.z + dz * t1 },
      ),
    );
  }
  return out;
}

function arc(layer: string, c: Pt2, r: number, from: number, to: number): Row[] {
  const out: Row[] = [];
  const steps = Math.max(6, Math.round((Math.abs(to - from) / Math.PI) * 24));
  for (let i = 0; i < steps; i += 1) {
    const t0 = from + ((to - from) * i) / steps;
    const t1 = from + ((to - from) * (i + 1)) / steps;
    out.push(
      line(
        layer,
        { x: c.x + Math.cos(t0) * r, z: c.z + Math.sin(t0) * r },
        { x: c.x + Math.cos(t1) * r, z: c.z + Math.sin(t1) * r },
      ),
    );
  }
  return out;
}

/* ── Walls ──────────────────────────────────────────────────────── */

type WallGeom = {
  /** Unit vector along the wall. */
  ux: number;
  uz: number;
  /** Unit vector across it, to the left of a→b. */
  nx: number;
  nz: number;
  lengthM: number;
};

function wallGeom(w: FpWall): WallGeom {
  const dx = w.b.x - w.a.x;
  const dz = w.b.z - w.a.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  return { ux, uz, nx: -uz, nz: ux, lengthM: len };
}

const along = (w: FpWall, g: WallGeom, d: number, off: number): Pt2 => ({
  x: w.a.x + g.ux * d + g.nx * off,
  z: w.a.z + g.uz * d + g.nz * off,
});

function layerFor(w: FpWall): PlanLayer {
  if (w.status === "demolished") return "A-WALL-DEMO";
  if (w.status === "proposed") return "A-WALL-NEW";
  return w.external ? "A-WALL-EXTR" : "A-WALL-INTR";
}

/**
 * The gaps an opening leaves in a wall, as runs along it.
 *
 * A wall is drawn as its two faces with the openings taken out,
 * which is the same interval subtraction the brick coursing uses
 * on the elevations and for the same reason: stepping along and
 * stopping at the first blocked sample leaves stubs in the reveal.
 */
function solidRuns(w: FpWall, index: number, openings: FpOpening[], len: number) {
  let runs: [number, number][] = [[0, len]];
  for (const o of openings) {
    if (o.wall !== index || o.status === "demolished") continue;
    const next: [number, number][] = [];
    for (const [a, b] of runs) {
      if (o.atM + o.widthM <= a || o.atM >= b) {
        next.push([a, b]);
        continue;
      }
      if (o.atM > a) next.push([a, o.atM]);
      if (o.atM + o.widthM < b) next.push([o.atM + o.widthM, b]);
    }
    runs = next;
  }
  return runs;
}

/** Masonry hatch between the faces, at 45°, clipped to the run. */
function wallHatch(
  w: FpWall,
  g: WallGeom,
  from: number,
  to: number,
  layer: string,
): Row[] {
  const out: Row[] = [];
  const step = 0.18;
  for (let d = from + step; d < to; d += step) {
    out.push(
      line(
        layer,
        along(w, g, d, -w.thicknessM / 2),
        along(w, g, Math.min(d + w.thicknessM, to), w.thicknessM / 2),
      ),
    );
  }
  return out;
}

function drawWall(
  w: FpWall,
  index: number,
  openings: FpOpening[],
  /* The hatch through a cut wall is draughting, not structure:
   * the two faces say where the wall is, and the 45-degree
   * poché says what it is made of, which only the drawing a
   * builder works from needs to say. */
  hatched = true,
): Row[] {
  const g = wallGeom(w);
  const half = w.thicknessM / 2;
  const layer = layerFor(w);
  const out: Row[] = [];
  const runs = solidRuns(w, index, openings, g.lengthM);

  for (const [a, b] of runs) {
    const corners = [
      along(w, g, a, -half),
      along(w, g, b, -half),
      along(w, g, b, half),
      along(w, g, a, half),
    ];
    if (w.status === "demolished") {
      // Dashed on all four sides, and no hatch: it is not there.
      for (let i = 0; i < 4; i += 1) {
        out.push(...dashed(layer, corners[i], corners[(i + 1) % 4]));
      }
      continue;
    }
    for (let i = 0; i < 4; i += 1) {
      out.push(line(layer, corners[i], corners[(i + 1) % 4]));
    }
    out.push(
      ...(hatched
        ? wallHatch(w, g, a, b, w.status === "proposed" ? "A-WALL-NEW" : "A-ANNO-HATC")
        : []),
    );
  }
  return out;
}

/* ── Openings ───────────────────────────────────────────────────── */

function drawOpening(o: FpOpening, w: FpWall): Row[] {
  const g = wallGeom(w);
  const half = w.thicknessM / 2;
  const out: Row[] = [];
  const near = o.atM;
  const far = o.atM + o.widthM;

  if (o.status === "demolished") {
    out.push(
      ...dashed("A-WALL-DEMO", along(w, g, near, -half), along(w, g, far, -half)),
      ...dashed("A-WALL-DEMO", along(w, g, near, half), along(w, g, far, half)),
    );
    return out;
  }

  // Both reveals, closing the wall off at the opening.
  out.push(
    line("A-DOOR", along(w, g, near, -half), along(w, g, near, half)),
    line("A-DOOR", along(w, g, far, -half), along(w, g, far, half)),
  );

  if (o.kind === "window") {
    /*
     * A window in plan: the cill line across the opening and the
     * glazing on the centre line. Two lines, because that is what
     * distinguishes it from a hole at a glance.
     */
    out.push(
      line("A-GLAZ", along(w, g, near, -half), along(w, g, far, -half)),
      line("A-GLAZ", along(w, g, near, half), along(w, g, far, half)),
      line("A-GLAZ", along(w, g, near, 0), along(w, g, far, 0)),
    );
    return out;
  }

  if (o.kind === "opening") {
    // A structural opening: nothing in it, just the piers either
    // side, already drawn, and the head shown dashed over.
    out.push(...dashed("A-DOOR", along(w, g, near, 0), along(w, g, far, 0), 0.2));
    return out;
  }

  if (o.kind === "sliding" || o.kind === "bifold") {
    const panels = o.kind === "bifold" ? 4 : 2;
    for (let i = 0; i <= panels; i += 1) {
      const d = near + (o.widthM * i) / panels;
      out.push(line("A-GLAZ", along(w, g, d, -0.04), along(w, g, d, 0.04)));
    }
    out.push(line("A-GLAZ", along(w, g, near, 0), along(w, g, far, 0)));
    return out;
  }

  /*
   * A door: the leaf drawn open at ninety degrees, with the arc it
   * sweeps. Which jamb it is hung on and which room it opens into
   * are both shown, because a door that swings the wrong way is a
   * drawing error nobody can see from a schedule.
   */
  const side = o.swingInto === "left" ? 1 : -1;
  const hinge = o.hand === "left" ? near : far;
  const leafDir = o.hand === "left" ? 1 : -1;
  const hingePt = along(w, g, hinge, 0);
  const openPt = {
    x: hingePt.x + g.nx * side * o.widthM,
    z: hingePt.z + g.nz * side * o.widthM,
  };
  out.push(line("A-DOOR", hingePt, openPt));

  const a0 = Math.atan2(g.nz * side, g.nx * side);
  const a1 = Math.atan2(g.uz * leafDir, g.ux * leafDir);
  let sweep = a1 - a0;
  while (sweep > Math.PI) sweep -= Math.PI * 2;
  while (sweep < -Math.PI) sweep += Math.PI * 2;
  out.push(...arc("A-ANNO-HATC", hingePt, o.widthM, a0, a0 + sweep));
  return out;
}

/* ── Stairs ─────────────────────────────────────────────────────── */

/*
 * The flight's label scales with the rest of the drawing.
 *
 * It was fixed at the base size, so on a sheet where every other
 * label grew a quarter the UP sat noticeably smaller — and it is
 * the one that says whether the stair goes up or down.
 */
function drawStairs(s: FloorPlan["stairs"][number], tScale = 1): Row[] {
  const out: Row[] = [];
  const vertical = s.direction === "up-north" || s.direction === "up-south";
  const w = vertical ? s.widthM : s.lengthM;
  const d = vertical ? s.lengthM : s.widthM;
  const x1 = s.x0 + w;
  const z1 = s.z0 + d;

  // Stringers.
  out.push(
    line("A-FLOR-STRS", { x: s.x0, z: s.z0 }, { x: x1, z: s.z0 }),
    line("A-FLOR-STRS", { x: s.x0, z: z1 }, { x: x1, z: z1 }),
    line("A-FLOR-STRS", { x: s.x0, z: s.z0 }, { x: s.x0, z: z1 }),
    line("A-FLOR-STRS", { x: x1, z: s.z0 }, { x: x1, z: z1 }),
  );
  // Treads.
  for (let i = 1; i < s.treads; i += 1) {
    const t = i / s.treads;
    if (vertical) {
      const z = s.z0 + d * t;
      out.push(line("A-FLOR-STRS", { x: s.x0, z }, { x: x1, z }));
    } else {
      const x = s.x0 + w * t;
      out.push(line("A-FLOR-STRS", { x, z: s.z0 }, { x, z: z1 }));
    }
  }

  /*
   * The direction arrow and UP, which is the whole point of
   * drawing the treads: a flight with no arrow could be going
   * either way, and on a first floor plan that is the difference
   * between a landing and a drop.
   */
  const cx = (s.x0 + x1) / 2;
  const cz = (s.z0 + z1) / 2;
  const up = s.direction === "up-north" ? -1 : 1;
  /*
   * The arrow runs the length of the flight, and the label sits
   * on the first tread rather than against the stringer.
   *
   * Written beside the stair it landed on the partition wall and
   * on the room label beyond it. On the flight itself, at the end
   * you start from, it is unambiguous and has the full width of
   * the stair to sit in. DN on the upper floor, because it is the
   * same flight seen from the top.
   */
  const label = s.label ?? "UP";
  if (vertical) {
    const tail = { x: cx, z: cz - up * d * 0.34 };
    const head = { x: cx, z: cz + up * d * 0.34 };
    out.push(
      line("A-ANNO-HATC", tail, head),
      line("A-ANNO-HATC", head, { x: head.x - 0.11, z: head.z - up * 0.2 }),
      line("A-ANNO-HATC", head, { x: head.x + 0.11, z: head.z - up * 0.2 }),
      text(
        "A-ANNO-TEXT",
        { x: cx - CHAR_W, z: tail.z - up * 0.26 },
        MIN_TEXT,
        label,
      ),
    );
  } else {
    const dir = s.direction === "up-east" ? 1 : -1;
    const tail = { x: cx - dir * w * 0.34, z: cz };
    const head = { x: cx + dir * w * 0.34, z: cz };
    out.push(
      line("A-ANNO-HATC", tail, head),
      line("A-ANNO-HATC", head, { x: head.x - dir * 0.2, z: head.z - 0.11 }),
      line("A-ANNO-HATC", head, { x: head.x - dir * 0.2, z: head.z + 0.11 }),
      text("A-ANNO-TEXT", { x: tail.x - dir * 0.34, z: cz - 0.1 }, MIN_TEXT * tScale, label),
    );
  }
  return out;
}

/* ── Fittings ───────────────────────────────────────────────────── */

function box(layer: string, x0: number, z0: number, x1: number, z1: number): Row[] {
  return [
    line(layer, { x: x0, z: z0 }, { x: x1, z: z0 }),
    line(layer, { x: x1, z: z0 }, { x: x1, z: z1 }),
    line(layer, { x: x1, z: z1 }, { x: x0, z: z1 }),
    line(layer, { x: x0, z: z1 }, { x: x0, z: z0 }),
  ];
}

function circle(layer: string, c: Pt2, r: number): Row[] {
  return arc(layer, c, r, 0, Math.PI * 2);
}

/** Sanitaryware and kitchen units, chosen from the room's name. */
function drawFittings(name: string, x0: number, z0: number, x1: number, z1: number): Row[] {
  const L = "A-FLOR-FIXT";
  const out: Row[] = [];
  const n = name.toUpperCase();

  if (/BATH/.test(n)) {
    out.push(...box(L, x0 + 0.05, z1 - 0.75, x0 + 1.75, z1 - 0.05));
    out.push(...box(L, x0 + 0.13, z1 - 0.67, x0 + 1.67, z1 - 0.13));
    // WC and basin along the far wall.
    out.push(...box(L, x1 - 0.5, z0 + 0.1, x1 - 0.05, z0 + 0.3));
    out.push(...circle(L, { x: x1 - 0.27, z: z0 + 0.52 }, 0.19));
    out.push(...box(L, x1 - 1.2, z0 + 0.05, x1 - 0.65, z0 + 0.45));
    out.push(...circle(L, { x: x1 - 0.92, z: z0 + 0.25 }, 0.16));
  } else if (/KITCHEN|UTILITY/.test(n)) {
    // A run of units along the back wall, with the sink in it.
    out.push(...box(L, x0 + 0.05, z0 + 0.05, x1 - 0.05, z0 + 0.65));
    out.push(...box(L, x0 + 0.9, z0 + 0.12, x0 + 1.8, z0 + 0.58));
    out.push(...circle(L, { x: x0 + 1.35, z: z0 + 0.35 }, 0.06));
    // Hob, four rings.
    for (const [dx, dz] of [
      [2.3, 0.22],
      [2.6, 0.22],
      [2.3, 0.48],
      [2.6, 0.48],
    ]) {
      if (x0 + dx < x1 - 0.1) out.push(...circle(L, { x: x0 + dx, z: z0 + dz }, 0.08));
    }
  } else if (/WC|CLOAK/.test(n)) {
    out.push(...box(L, x0 + 0.1, z0 + 0.1, x0 + 0.55, z0 + 0.3));
    out.push(...circle(L, { x: x0 + 0.32, z: z0 + 0.52 }, 0.19));
  }
  return out;
}

/* ── The view ───────────────────────────────────────────────────── */

export type PlanViewOptions = {
  /** False on a combined sheet, where the title block says it. */
  scaleNote?: string | false;
  /** Nobody measured this building; see ElevationSpec.provisional. */
  provisional?: boolean;
  /**
   * How much drawing the drawing carries.
   *
   * ── Why the plans ignored this until now ────────────────────
   *
   * The level reached the elevations and stopped. Ask for a plain
   * pack and you got plain elevations bound to a fully worked-up
   * set of plans -- two drawing styles in one issue, which reads
   * as carelessness because that is what it is.
   *
   * The split is the same one the elevations make, adapted to what
   * a plan has: the building and its figures are always drawn,
   * because a plan with no dimensions is not a plan and the gates
   * are right to insist. What varies is the draughting -- the
   * masonry hatch through every wall, the internal room sizes
   * under each area, the leadered notes. Those are the difference
   * between a drawing to look at and a drawing to build from.
   */
  detailLevel?: "plain" | "modern" | "detailed";
  /** Labels scale up when several plans share a sheet. */
  textScale?: number;
};

/**
 * One plan, in its own frame, with everything the standard asks.
 *
 * Returns the extent so a sheet can place it without guessing,
 * which is the same measure-then-place arrangement the elevations
 * use — and for the same reason, which is that every attempt to
 * position drawings by arithmetic has ended in overlap.
 */
export function buildFloorPlanView(
  plan: FloorPlan,
  opts: PlanViewOptions = {},
): { rows: Row[]; width: number; height: number } {
  const tScale = opts.textScale ?? 1;
  const detail = opts.detailLevel ?? "plain";
  const T = (h: number) => h * tScale;
  const charW = CHAR_W * tScale;
  const out: Row[] = [];

  for (let i = 0; i < plan.walls.length; i += 1) {
    out.push(
      ...drawWall(plan.walls[i], i, plan.openings, detail === "detailed"),
    );
  }
  for (const o of plan.openings) {
    const w = plan.walls[o.wall];
    if (w) out.push(...drawOpening(o, w));
  }
  for (const s of plan.stairs) out.push(...drawStairs(s, tScale));

  /*
   * Room names with their areas under them.
   *
   * The area is what a planning officer counts and what a client
   * reads first, and working it out by scaling off the plan is
   * how two people get two numbers. It is printed to one decimal
   * because that is the precision the figure deserves.
   */
  for (const r of plan.rooms) {
    if (r.status === "demolished") continue;
    const cx = (r.x0 + r.x1) / 2;
    /*
     * The name goes in the middle of the room, unless the stair
     * is in the middle of the room.
     *
     * A hall is mostly stair, so "HALL / 10.3 m2 / 1848 x 5600"
     * landed across the treads and the UP arrow, and all four
     * were unreadable. Where a flight overlaps the centre the
     * block moves to whichever end of the room is clear.
     */
    let cz = (r.z0 + r.z1) / 2;
    const fouled = plan.stairs.find(
      (st) => {
        const vert = st.direction === "up-north" || st.direction === "up-south";
        const sw = vert ? st.widthM : st.lengthM;
        const sd = vert ? st.lengthM : st.widthM;
        return (
          cx > st.x0 - 0.2 &&
          cx < st.x0 + sw + 0.2 &&
          cz > st.z0 - 0.6 &&
          cz < st.z0 + sd + 0.6
        );
      },
    );
    if (fouled) {
      const vert = fouled.direction === "up-north" || fouled.direction === "up-south";
      const sd = vert ? fouled.lengthM : fouled.widthM;
      const above = fouled.z0 - r.z0;
      const below = r.z1 - (fouled.z0 + sd);
      cz = above > below ? r.z0 + Math.min(above / 2, 0.5) : r.z1 - Math.min(below / 2, 0.5);
    }
    const area = roomArea(r);
    out.push(
      text("A-ANNO-TEXT", { x: cx - (r.name.length * charW) / 2, z: cz }, T(MIN_TEXT + 20), r.name),
      text(
        "A-ANNO-TEXT",
        { x: cx - 2.5 * charW, z: cz + 0.38 * tScale },
        T(MIN_TEXT),
        `${area.toFixed(1)} m2`,
      ),
      // Internal room dimensions, under the area. Off on the
      // plainest drawing: the name and the area are what a client
      // reads, and three figures stacked in a 2 m cupboard is
      // draughting rather than information.
      ...(detail === "plain"
        ? []
        : [
            text(
              "A-ANNO-DIMS",
              { x: cx - 5 * charW, z: cz + 0.72 * tScale },
              T(MIN_TEXT),
              `${((r.x1 - r.x0) * 1000).toFixed(0)} x ${((r.z1 - r.z0) * 1000).toFixed(0)}`,
            ),
          ]),
    );
    if (r.fittings) out.push(...drawFittings(r.name, r.x0, r.z0, r.x1, r.z1));
  }

  /*
   * Rooflights over, dashed because they are above the cut plane.
   *
   * Anything over the section — a rooflight, a beam, a canopy —
   * is shown dashed, which is the convention that lets a reader
   * tell what is being cut through from what is above them.
   */
  for (const r of plan.rooflights ?? []) {
    const c = [
      { x: r.x0, z: r.z0 },
      { x: r.x1, z: r.z0 },
      { x: r.x1, z: r.z1 },
      { x: r.x0, z: r.z1 },
    ];
    for (let i = 0; i < 4; i += 1) {
      out.push(...dashed("A-ANNO-HATC", c[i], c[(i + 1) % 4], 0.12));
    }
  }

  // Notes with a leader, for steels, rooflights and drainage.
  // These are instructions to a builder, so they belong on the
  // drawing a builder gets and nowhere else.
  for (const n of detail === "detailed" ? (plan.notes ?? []) : []) {
    const to = { x: plan.widthM + 1.2, z: n.at.z };
    out.push(
      line("A-ANNO-TEXT", n.at, to),
      line("A-ANNO-TEXT", to, { x: to.x + 0.4, z: to.z }),
      text("A-ANNO-TEXT", { x: to.x + 0.5, z: to.z - 0.06 }, T(MIN_TEXT), n.text),
    );
  }

  /* ── Dimension chains ────────────────────────────────────────── */

  /*
   * The extent comes from the walls, not from `depthM`.
   *
   * On a plan with a rear extension the new walls run to negative
   * z while the original front wall stays where it was, and
   * `depthM` is the overall of the two. Taking the larger of that
   * and the walls counted the extension twice: a 6.2 m house with
   * a 3.5 m extension was dimensioned 13200 instead of 9700.
   */
  const zBack = Math.min(0, ...plan.walls.map((w) => Math.min(w.a.z, w.b.z)));
  const zFront = Math.max(...plan.walls.map((w) => Math.max(w.a.z, w.b.z)));
  const W = plan.widthM;

  /*
   * Opening by opening across the front, overall under it.
   *
   * Stops closer than 350 mm leave the chain rather than being
   * ticked and left blank, which is the rule the elevations use
   * and exists so that what is printed always sums to the total.
   */
  const frontOpenings = plan.openings
    .filter((o) => o.wall === 0 && o.status !== "demolished")
    .flatMap((o) => [o.atM, o.atM + o.widthM]);
  const stops: number[] = [];
  for (const x of [0, ...frontOpenings, W].sort((a, b) => a - b)) {
    if (x < 0 || x > W) continue;
    if (stops.length && x - stops[stops.length - 1] < 0.35) {
      if (x === W) stops[stops.length - 1] = W;
      continue;
    }
    stops.push(x);
  }
  if (stops[0] !== 0) stops.unshift(0);
  if (stops[stops.length - 1] !== W) stops.push(W);

  const dimZ = zFront + 0.9;
  out.push(line("A-ANNO-DIMS", { x: 0, z: dimZ }, { x: W, z: dimZ }));
  for (const x of stops) {
    out.push(line("A-ANNO-DIMS", { x, z: dimZ - 0.12 }, { x, z: dimZ + 0.12 }));
  }
  for (let i = 0; i < stops.length - 1; i += 1) {
    const span = stops[i + 1] - stops[i];
    out.push(
      text(
        "A-ANNO-DIMS",
        { x: (stops[i] + stops[i + 1]) / 2 - span * 0.2, z: dimZ - 0.12 },
        T(MIN_TEXT),
        (span * 1000).toFixed(0),
      ),
    );
  }
  out.push(
    line("A-ANNO-DIMS", { x: 0, z: dimZ + 0.65 }, { x: W, z: dimZ + 0.65 }),
    line("A-ANNO-DIMS", { x: 0, z: dimZ + 0.53 }, { x: 0, z: dimZ + 0.77 }),
    line("A-ANNO-DIMS", { x: W, z: dimZ + 0.53 }, { x: W, z: dimZ + 0.77 }),
    text(
      "A-ANNO-DIMS",
      { x: W / 2 - 7 * charW, z: dimZ + 0.53 },
      T(MIN_TEXT + 20),
      `${(W * 1000).toFixed(0)} overall`,
    ),
  );

  /*
   * ── The depth, in turn and overall ──────────────────────────
   *
   * There was only an overall figure down the side, so the depth
   * of an extension, or of the rooms behind the front wall, could
   * only be scaled off. The chain runs through the lines that
   * actually set the building out — the faces of the external
   * walls and the partitions that cross the depth — and the same
   * rule applies as everywhere else: a stop within 350 mm of the
   * one before it leaves the chain rather than being ticked and
   * left blank, so what is printed sums to the total.
   */
  const depth = zFront - zBack;
  const chainX = W + (plan.notes?.length ? 9.2 : 1.1);
  const dimX = chainX + 1.5;

  const crossings = plan.walls
    .filter((w) => w.status !== "demolished" && Math.abs(w.a.z - w.b.z) < 0.01)
    .flatMap((w) => [w.a.z - w.thicknessM / 2, w.a.z + w.thicknessM / 2]);
  const zStops: number[] = [];
  for (const z of [zBack, ...crossings, zFront].sort((a, b) => a - b)) {
    if (z < zBack - 0.001 || z > zFront + 0.001) continue;
    if (zStops.length && z - zStops[zStops.length - 1] < 0.35) {
      if (Math.abs(z - zFront) < 0.001) zStops[zStops.length - 1] = zFront;
      continue;
    }
    zStops.push(z);
  }
  if (Math.abs(zStops[0] - zBack) > 0.001) zStops.unshift(zBack);
  if (Math.abs(zStops[zStops.length - 1] - zFront) > 0.001) zStops.push(zFront);

  out.push(line("A-ANNO-DIMS", { x: chainX, z: zBack }, { x: chainX, z: zFront }));
  for (const z of zStops) {
    out.push(line("A-ANNO-DIMS", { x: chainX - 0.12, z }, { x: chainX + 0.12, z }));
  }
  for (let i = 0; i < zStops.length - 1; i += 1) {
    const span = zStops[i + 1] - zStops[i];
    out.push(
      text(
        "A-ANNO-DIMS",
        { x: chainX + 0.18, z: (zStops[i] + zStops[i + 1]) / 2 },
        T(MIN_TEXT),
        (span * 1000).toFixed(0),
      ),
    );
  }

  out.push(
    line("A-ANNO-DIMS", { x: dimX, z: zBack }, { x: dimX, z: zFront }),
    line("A-ANNO-DIMS", { x: dimX - 0.12, z: zBack }, { x: dimX + 0.12, z: zBack }),
    line("A-ANNO-DIMS", { x: dimX - 0.12, z: zFront }, { x: dimX + 0.12, z: zFront }),
    text(
      "A-ANNO-DIMS",
      { x: dimX + 0.2, z: (zBack + zFront) / 2 },
      T(MIN_TEXT + 20),
      `${(depth * 1000).toFixed(0)} overall`,
    ),
  );

  /* ── North point ─────────────────────────────────────────────── */

  const nx = dimX + 1.6;
  const nz = zBack - 1.0;
  out.push(
    line("A-ANNO-DIMS", { x: nx, z: nz + 0.75 }, { x: nx, z: nz - 0.75 }),
    line("A-ANNO-DIMS", { x: nx, z: nz - 0.75 }, { x: nx - 0.25, z: nz - 0.2 }),
    line("A-ANNO-DIMS", { x: nx, z: nz - 0.75 }, { x: nx + 0.25, z: nz - 0.2 }),
    line("A-ANNO-DIMS", { x: nx - 0.25, z: nz - 0.2 }, { x: nx + 0.25, z: nz - 0.2 }),
    text("A-ANNO-TEXT", { x: nx - 0.1, z: nz - 0.95 }, T(MIN_TEXT + 60), "N"),
  );

  /* ── Title, scale and bar ────────────────────────────────────── */

  const titleZ = dimZ + 1.9;
  out.push(text("A-ANNO-TEXT", { x: 0, z: titleZ }, T(260), plan.name.toUpperCase()));
  if (opts.provisional) {
    out.push(
      text(
        "A-ANNO-TEXT",
        { x: 0, z: titleZ + 0.95 },
        T(260),
        "PRELIMINARY - ROOM LAYOUT INDICATIVE, NOT SURVEYED",
      ),
    );
  }
  if (opts.scaleNote !== false) {
    out.push(
      text("A-ANNO-DIMS", { x: 0, z: titleZ + 0.45 }, T(MIN_TEXT + 20), opts.scaleNote ?? "1:100 @ A3"),
    );
  }
  /*
   * The same rule the elevations carry: SCALE over a round
   * length that fits the building, with the figure under it.
   * A plan and an elevation of one job used to carry two
   * different conventions, which is one thing too many for a
   * reader to have to notice.
   */
  const barZ = titleZ + 1.0;
  const bar = [1, 2, 5, 10, 20, 50].reduce(
    (best, m) => (m <= Math.max(1, W) ? m : best),
    1,
  );
  const step = bar >= 20 ? 5 : 1;
  const charT = (MIN_TEXT / 1000) * 0.59 * tScale;
  out.push(
    text("A-ANNO-TEXT", { x: bar / 2 - 2.5 * charT, z: barZ - 0.45 }, T(MIN_TEXT), "SCALE"),
    line("A-ANNO-DIMS", { x: 0, z: barZ }, { x: bar, z: barZ }),
  );
  for (let i = 0; i <= bar; i += step) {
    const tall = i % (step * 5) === 0;
    out.push(
      line("A-ANNO-DIMS", { x: i, z: barZ - (tall ? 0.2 : 0.11) }, { x: i, z: barZ + (tall ? 0.2 : 0.11) }),
    );
  }
  out.push(
    line("A-ANNO-DIMS", { x: 0, z: barZ }, { x: 0.3, z: barZ - 0.13 }),
    line("A-ANNO-DIMS", { x: 0, z: barZ }, { x: 0.3, z: barZ + 0.13 }),
    line("A-ANNO-DIMS", { x: bar, z: barZ }, { x: bar - 0.3, z: barZ - 0.13 }),
    line("A-ANNO-DIMS", { x: bar, z: barZ }, { x: bar - 0.3, z: barZ + 0.13 }),
    text("A-ANNO-DIMS", { x: bar / 2 - 2.5 * charT, z: barZ + 0.5 }, T(MIN_TEXT), `${bar * 1000}`),
  );

  return {
    rows: out,
    width: dimX + 14,
    height: barZ - zBack + 2.5,
  };
}

/**
 * Several plans on one sheet, with a border and a title block.
 *
 * Laid out in a row and placed by their measured extents, which
 * is the arrangement the elevation sheet uses. Plans are wider
 * than they are tall once the notes are out to the right, so they
 * go side by side rather than two by two, and the sheet grows to
 * suit — the scale note says what it is true at and whoever plots
 * it sets the paper.
 *
 * The views drop their own scale note, because the title block
 * states it once, and letter up a quarter, because a plan reduced
 * onto a sheet with two others is read from the same distance as
 * one on its own.
 */
export function buildPlanSheet(plans: FloorPlan[], info: ElevSheetInfo): string {
  const views = plans.map((p) =>
    buildFloorPlanView(p, { scaleNote: false, textScale: 1.25 }),
  );
  const boxes = views.map((v) => rowsBounds(v.rows));
  const gap = 3500;
  const margin = 2500;

  const body: string[] = [];
  let cursor = margin;
  let tallest = 0;
  views.forEach((v, i) => {
    const b = boxes[i];
    body.push(...shiftRows(v.rows, cursor - b.x0, -margin - b.y1));
    cursor += b.x1 - b.x0 + gap;
    tallest = Math.max(tallest, b.y1 - b.y0);
  });

  const block = titleBlockRows(info, 0, 0);
  const width = Math.max(cursor - gap + margin, block.width + margin * 2);
  const height = margin * 2 + tallest + block.height + gap;

  const border = [
    line2("A-ANNO-TTLB", 0, 0, width, 0),
    line2("A-ANNO-TTLB", width, 0, width, -height),
    line2("A-ANNO-TTLB", width, -height, 0, -height),
    line2("A-ANNO-TTLB", 0, -height, 0, 0),
    line2("A-ANNO-TTLB", 600, -600, width - 600, -600),
    line2("A-ANNO-TTLB", width - 600, -600, width - 600, -height + 600),
    line2("A-ANNO-TTLB", width - 600, -height + 600, 600, -height + 600),
    line2("A-ANNO-TTLB", 600, -height + 600, 600, -600),
  ];

  const layers = planLayerRows();
  const titleLayer = [
    pair(0, "LAYER"),
    pair(2, "A-ANNO-TTLB"),
    pair(70, 0),
    pair(62, 7),
    pair(6, "CONTINUOUS"),
    pair(370, 35),
  ];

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
      `70\n${layers.filter((r) => r === "0\nLAYER").length + 1}`,
      ...layers,
      ...titleLayer,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...border,
      ...body,
      ...shiftRows(block.rows, width - 900, -height + 900),
      "0\nENDSEC",
      "0\nEOF",
    ].join("\n") + "\n"
  );
}

/** A line already in millimetres, for the sheet's own furniture. */
function line2(layer: string, x0: number, y0: number, x1: number, y1: number): Row {
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, x0.toFixed(1)),
    pair(20, y0.toFixed(1)),
    pair(30, "0.0"),
    pair(11, x1.toFixed(1)),
    pair(21, y1.toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

/** One plan as a complete DXF, layers and all. */
export function floorPlanDxf(plan: FloorPlan, opts: PlanViewOptions = {}): string {
  const { rows } = buildFloorPlanView(plan, opts);
  const layers = planLayerRows();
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
      `70\n${count}`,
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
