/**
 * A drawing set from a client's PDF, with nobody clicking anything.
 *
 * The import page began as a tracing tool: detection proposed walls
 * and the architect confirmed them. That was the honest answer to
 * imperfect detection, and it was the wrong product -- the person
 * using it does not want to draw, he wants a file to open in CAD and
 * adjust there, where his own tools are.
 *
 * So this takes whatever the extractor found and commits to it. Every
 * detected wall is drawn. The envelope is the outline of them all.
 * Elevations come off that envelope with a storey height and a roof
 * that are stated as assumptions. Nothing waits for confirmation,
 * nothing is withheld because it might be wrong, and everything that
 * is a guess says so on the sheet.
 *
 * It will sometimes miss an internal wall. That is a worse drawing
 * than a surveyed one and a far better starting point than an empty
 * file, which is what the alternative actually delivered.
 */

import type { Pt } from "./splitRooms.ts";
import {
  ASSUMED_ROOF,
  DPC_ABOVE_GROUND_MM,
  NB_NOTE,
} from "./elevationDetail.ts";
import {
  buildElevationView,
  elevationLayerRows,
  type ElevSheetOpening,
} from "./elevationSheet.ts";
import { dimensionChain, northPoint, scheduleLines, type ScheduleRow } from "./sheetExtras.ts";
import { buildSection } from "./sectionPlan.ts";
import { fittingsForRoom, scaleBar, drainageSchematic } from "./fittings.ts";
import { shortfallNotes, assembleSheet, type SheetBlock } from "./sheetStandard.ts";
import type { DetectedOpening } from "./pdfPlan.ts";

export type ImportedWall = {
  a: { x: number; z: number };
  b: { x: number; z: number };
  thicknessM: number;
};

export type ImportedInfo = {
  projectName: string;
  address?: string;
  /** How the scale was arrived at, printed so it can be checked. */
  scaleNote: string;
  drawingNumber?: string;
  storeyHeightM?: number;
  gardenFace?: "north" | "south" | "east" | "west";
  /** Override the storey count when it is known. */
  storeys?: number;
  /** Gaps found between collinear walls: doors and windows. */
  openings?: DetectedOpening[];
  /** Labels lifted off the client's own drawing. */
  roomLabels?: { at: { x: number; z: number }; text: string }[];
  /** The other plans on the sheet, drawn beside the main one. */
  otherPlans?: ImportedWall[][];
};

const pair = (code: number, value: string | number) => code + "\n" + value;
const toMm = (p: Pt) => ({ x: p.x * 1000, y: -p.z * 1000 });

function line(layer: string, a: Pt, b: Pt): string {
  const A = toMm(a);
  const B = toMm(b);
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, A.x.toFixed(2)),
    pair(20, A.y.toFixed(2)),
    pair(30, "0.0"),
    pair(11, B.x.toFixed(2)),
    pair(21, B.y.toFixed(2)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(layer: string, at: Pt, heightMm: number, value: string): string {
  const P = toMm(at);
  return [
    pair(0, "TEXT"),
    pair(8, layer),
    pair(10, P.x.toFixed(2)),
    pair(20, P.y.toFixed(2)),
    pair(30, "0.0"),
    pair(40, heightMm.toFixed(2)),
    pair(1, value.replace(/\n/g, " ")),
  ].join("\n");
}

/**
 * One drawing's worth of walls, out of a sheet that holds several.
 *
 * A client's sheet usually carries the ground and first floors side
 * by side, sometimes a roof plan too. Taken together their walls
 * span the whole page, so the envelope came out as a lopsided
 * polygon across both plans and the elevations were drawn forty
 * metres wide with ten windows in them.
 *
 * Grouping walls that are within a few metres of each other
 * separates the plans again, and the biggest group is the one worth
 * drawing. The sheet picker already lets Charlie choose a different
 * page; this chooses between drawings on the same page.
 */
/**
 * Split a sheet into its separate plans, by the gap between them.
 *
 * Grouping walls that touch each other seemed the obvious way and
 * it under-reads badly: a floor plan is not one connected run of
 * walls, it is dozens of fragments, so the first floor came back as
 * a handful of lines while most of it was left behind in smaller
 * groups.
 *
 * Drawings on a sheet are separated by white space, not by
 * connectivity. Finding the widest vertical gap and cutting there
 * takes the whole of each plan, fragments and all.
 */
export function splitPlansByGap(
  walls: ImportedWall[],
  minGapM = 2.5,
): ImportedWall[][] {
  if (walls.length < 4) return [walls];
  const items = walls
    .map((w) => ({ w, x: (w.a.x + w.b.x) / 2 }))
    .sort((a, b) => a.x - b.x);

  const groups: ImportedWall[][] = [];
  let current: ImportedWall[] = [items[0].w];
  for (let i = 1; i < items.length; i += 1) {
    if (items[i].x - items[i - 1].x > minGapM) {
      groups.push(current);
      current = [];
    }
    current.push(items[i].w);
  }
  groups.push(current);

  // Only groups big enough to be a drawing; the rest is furniture.
  return groups
    .filter((g) => g.length >= 8)
    .sort((a, b) => b.length - a.length);
}

/** How many separate plans are drawn on the sheet. */
export function countClusters(walls: ImportedWall[], reachM = 3): number {
  if (walls.length < 2) return 1;
  const near = (a: ImportedWall, b: ImportedWall) =>
    [
      [a.a, b.a],
      [a.a, b.b],
      [a.b, b.a],
      [a.b, b.b],
    ].some(([p, q]) => Math.hypot(p.x - q.x, p.z - q.z) < reachM);

  const seen = new Set<number>();
  const sizes: number[] = [];
  let groups = 0;
  for (let i = 0; i < walls.length; i += 1) {
    if (seen.has(i)) continue;
    const group = [i];
    seen.add(i);
    for (let k = 0; k < group.length; k += 1) {
      for (let j = 0; j < walls.length; j += 1) {
        if (seen.has(j)) continue;
        if (near(walls[group[k]], walls[j])) {
          group.push(j);
          seen.add(j);
        }
      }
    }
    sizes.push(group.length);
  }
  /*
   * Only groups of comparable size count as floors.
   *
   * Counting every group of five walls made a two-storey terrace
   * come out as three storeys, because a title block and a stray
   * run of detail lines each looked like a plan. A floor plan is
   * within half the size of the biggest one; anything much smaller
   * is furniture.
   */
  const biggest = Math.max(...sizes, 0);
  groups = sizes.filter((n) => n >= Math.max(8, biggest * 0.5)).length;
  return Math.max(1, groups);
}

export function largestCluster(
  walls: ImportedWall[],
  reachM = 3,
): ImportedWall[] {
  if (walls.length < 2) return walls;
  const near = (a: ImportedWall, b: ImportedWall) => {
    const pts: [Pt, Pt][] = [
      [a.a, b.a],
      [a.a, b.b],
      [a.b, b.a],
      [a.b, b.b],
    ];
    return pts.some(([p, q]) => Math.hypot(p.x - q.x, p.z - q.z) < reachM);
  };

  const seen = new Set<number>();
  let best: ImportedWall[] = [];
  for (let i = 0; i < walls.length; i += 1) {
    if (seen.has(i)) continue;
    const group = [i];
    seen.add(i);
    for (let k = 0; k < group.length; k += 1) {
      for (let j = 0; j < walls.length; j += 1) {
        if (seen.has(j)) continue;
        if (near(walls[group[k]], walls[j])) {
          group.push(j);
          seen.add(j);
        }
      }
    }
    if (group.length > best.length) best = group.map((n) => walls[n]);
  }
  return best;
}

/**
 * The envelope of the building, as a convex hull of the walls.
 *
 * A hull is not the true footprint -- it squares off a side return
 * and swallows a recess. It is, though, always closed, which the
 * detected walls are not, and an elevation needs a continuous
 * outline more than it needs a perfect one. The drawing says the
 * envelope is approximate.
 */
export function wallHull(walls: ImportedWall[]): Pt[] {
  const pts: Pt[] = walls.flatMap((w) => [w.a, w.b]);
  if (pts.length < 3) return [];
  const sorted = [...pts].sort((p, q) => p.x - q.x || p.z - q.z);
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);

  const lower: Pt[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return [...lower, ...upper];
}

/**
 * Move finished entity rows, in millimetres.
 *
 * The elevation generator draws in its own frame so that it does not
 * have to know where on the sheet it will end up; this is how the
 * sheet puts it there. Only the coordinate codes are touched, so
 * text heights and layer names come through untouched.
 */
function shiftRows(rows: string[], dxMm: number, dyMm: number): string[] {
  return rows.map((row) => {
    const parts = row.split("\n");
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const code = Number(parts[i]);
      const value = Number(parts[i + 1]);
      if (!Number.isFinite(value)) continue;
      if (code === 10 || code === 11) parts[i + 1] = (value + dxMm).toFixed(2);
      else if (code === 20 || code === 21) parts[i + 1] = (value + dyMm).toFixed(2);
    }
    return parts.join("\n");
  });
}

const LAYER = {
  walls: "TM-WALLS",
  outline: "TM-OUTLINE",
  dims: "TM-DIMS",
  notes: "TM-NOTES",
  elev: "TM-ELEV",
  title: "TM-TITLE",
};

/**
 * The whole set: plan, four elevations, dimensions, north point,
 * notes and a title block, from detected walls alone.
 */
export function buildImportedDxf(
  walls: ImportedWall[],
  info: ImportedInfo,
): string {
  const out: string[] = [];
  out.push(pair(0, "SECTION"), pair(2, "HEADER"));
  out.push(pair(9, "$INSUNITS"), pair(70, 4));
  out.push(pair(0, "ENDSEC"));

  const layers: [string, number][] = [
    [LAYER.walls, 7],
    [LAYER.outline, 7],
    [LAYER.elev, 7],
    [LAYER.dims, 3],
    [LAYER.notes, 1],
    [LAYER.title, 7],
  ];
  out.push(pair(0, "SECTION"), pair(2, "TABLES"));
  /*
   * The elevation layers come with their lineweights.
   *
   * Lineweight is how an elevation reads: the silhouette at 0.50,
   * built elements at 0.25, and everything drawn about the building
   * -- hatching, datums, dimensions -- at 0.13. One weight for the
   * whole drawing is what made the old output look like a diagram.
   */
  const elevRows = elevationLayerRows();
  out.push(
    pair(0, "TABLE"),
    pair(2, "LAYER"),
    pair(70, layers.length + elevRows.filter((r) => r === "0\nLAYER").length),
  );
  for (const [name, colour] of layers) {
    out.push(
      pair(0, "LAYER"),
      pair(2, name),
      pair(70, 0),
      pair(62, colour),
      pair(6, "CONTINUOUS"),
    );
  }
  out.push(...elevRows);
  out.push(pair(0, "ENDTAB"), pair(0, "ENDSEC"));
  out.push(pair(0, "SECTION"), pair(2, "ENTITIES"));

  if (!walls.length) {
    out.push(pair(0, "ENDSEC"), pair(0, "EOF"));
    return out.join("\n") + "\n";
  }

  /*
   * Take the plan as given, when it has been split already.
   *
   * The caller now separates the sheet's plans by the white space
   * between them, which is far better than clustering -- and this
   * then re-clustered the lot and threw that work away, which is
   * why the first floor stayed a handful of fragments however the
   * split was improved.
   */
  const allWalls = walls;
  if (!info.otherPlans?.length) walls = largestCluster(walls);

  // ── Plan ────────────────────────────────────────────────────────
  for (const w of walls) {
    out.push(line(LAYER.walls, w.a, w.b));
  }

  /*
   * A square envelope, not a hull.
   *
   * The convex hull cut a diagonal across the bottom-left corner of
   * the plan, because that is what a hull does to a recess. Houses
   * do not have diagonal corners, and a draughtsman seeing one on a
   * drawing reads it as a fact. The bounding rectangle loses the
   * recess instead, which is wrong in a way that looks wrong -- and
   * the notes say the envelope is approximate.
   */
  const hull: Pt[] = [];

  const xs = walls.flatMap((w) => [w.a.x, w.b.x]);
  const zs = walls.flatMap((w) => [w.a.z, w.b.z]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);

  const envelope: Pt[] = [
    { x: minX, z: minZ },
    { x: maxX, z: minZ },
    { x: maxX, z: maxZ },
    { x: minX, z: maxZ },
  ];
  for (let i = 0; i < envelope.length; i += 1) {
    out.push(line(LAYER.outline, envelope[i], envelope[(i + 1) % envelope.length]));
  }
  void hull;

  /*
   * Openings, drawn where the client's drawing left a gap.
   *
   * The elevations used to space windows evenly because nothing
   * knew where the real ones were. The gaps between collinear walls
   * are exactly where they are, and a door gets its swing.
   */
  const openings = (info.openings ?? []).filter(
    (o) =>
      o.at.x >= minX - 0.5 &&
      o.at.x <= maxX + 0.5 &&
      o.at.z >= minZ - 0.5 &&
      o.at.z <= maxZ + 0.5,
  );
  const schedule: ScheduleRow[] = [];
  let doorNo = 1;
  let windowNo = 1;
  for (const o of openings) {
    const a = (o.angleDeg * Math.PI) / 180;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    const half = o.widthM / 2;
    const p0 = { x: o.at.x - ux * half, z: o.at.z - uz * half };
    const p1 = { x: o.at.x + ux * half, z: o.at.z + uz * half };
    out.push(line(LAYER.walls, p0, p1));

    const ref = o.kind === "door" ? `D${doorNo++}` : `W${windowNo++}`;
    out.push(text(LAYER.dims, { x: o.at.x + 0.1, z: o.at.z - 0.1 }, 110, ref));
    schedule.push({
      ref,
      kind: o.kind === "door" ? "Door" : "Window",
      widthMm: Math.round(o.widthM * 1000),
      heightMm: o.kind === "door" ? 2040 : 1200,
      elevation: "See plan",
      note: "Traced from the client's drawing",
    });

    if (o.kind === "door") {
      // A quarter-circle swing off one jamb, as a plan shows it.
      const steps = 8;
      for (let i = 0; i < steps; i += 1) {
        const t0 = (Math.PI / 2) * (i / steps);
        const t1 = (Math.PI / 2) * ((i + 1) / steps);
        const arc = (t: number) => ({
          x: p0.x + ux * Math.cos(t) * o.widthM - uz * Math.sin(t) * o.widthM,
          z: p0.z + uz * Math.cos(t) * o.widthM + ux * Math.sin(t) * o.widthM,
        });
        out.push(line(LAYER.walls, arc(t0), arc(t1)));
      }
    }
  }

  /*
   * Room names, and the fittings those names imply.
   *
   * The practice's own building-regs sheets draw the sanitaryware,
   * the detectors and the extract symbols, because those are what
   * Building Control signs off. The room's own label is enough to
   * know a bathroom needs a WC, a basin, a bath and an extract.
   */
  for (const l of info.roomLabels ?? []) {
    if (l.at.x < minX || l.at.x > maxX || l.at.z < minZ || l.at.z > maxZ) continue;
    out.push(text(LAYER.outline, l.at, 160, l.text));

    for (const f of fittingsForRoom(l.text, { x: l.at.x, z: l.at.z + 1.2 })) {
      for (const fl of f.lines) out.push(line(LAYER.walls, fl.a, fl.b));
      out.push(text(LAYER.notes, { x: f.at.x + 0.25, z: f.at.z }, 100, f.label));
    }
  }

  out.push(
    text(LAYER.outline, { x: minX, z: minZ - 1.4 }, 260, "EXISTING GROUND FLOOR PLAN"),
  );

  /*
   * The other plans on the sheet, drawn beside this one.
   *
   * A client's set has the first floor next to the ground floor and
   * we were throwing it away. Same drawing, one band to the right.
   */
  let sideX = maxX + 6;
  let drawnRight = maxX;
  for (const [n, other] of (info.otherPlans ?? []).entries()) {
    if (other.length < 8) continue;
    const oxs = other.flatMap((w) => [w.a.x, w.b.x]);
    const ozs = other.flatMap((w) => [w.a.z, w.b.z]);
    const dx = sideX - Math.min(...oxs);
    const dz = minZ - Math.min(...ozs);
    for (const w of other) {
      out.push(
        line(LAYER.walls, { x: w.a.x + dx, z: w.a.z + dz }, { x: w.b.x + dx, z: w.b.z + dz }),
      );
    }
    out.push(
      text(
        LAYER.outline,
        { x: sideX, z: minZ - 1.4 },
        260,
        n === 0 ? "EXISTING FIRST FLOOR PLAN" : `EXISTING PLAN ${n + 2}`,
      ),
    );
    sideX += Math.max(...oxs) - Math.min(...oxs) + 6;
    drawnRight = Math.max(drawnRight, sideX);
  }

  // Dimension chains off the wall ends, which are the set-out points.
  const across = dimensionChain(xs, "x", maxZ, 1.0);
  const down = dimensionChain(zs, "z", maxX, 1.0);
  for (const d of [...across.lines, ...down.lines]) out.push(line(LAYER.dims, d.a, d.b));
  for (const t of [...across.texts, ...down.texts]) {
    out.push(text(LAYER.dims, t.at, t.heightMm, t.text));
  }

  const north = northPoint(
    { x: maxX + 4, z: minZ - 1 },
    0.8,
    info.gardenFace ?? "south",
  );
  for (const l of north.lines) out.push(line(LAYER.dims, l.a, l.b));
  for (const t of north.texts) out.push(text(LAYER.dims, t.at, t.heightMm, t.text));

  // ── Elevations ──────────────────────────────────────────────────
  /*
   * Four faces off the envelope.
   *
   * Without rooms there are no measured openings, so the windows
   * drawn are indicative: one per three metres of frontage, at the
   * usual cill and head heights. That is plainly a guess and the
   * sheet says so -- but a blank wall would be a guess too, and a
   * less useful one.
   */
  /*
   * Storeys, counted from the plans on the sheet.
   *
   * Every elevation came out as a bungalow because the height was a
   * single default. A client's sheet nearly always draws one plan
   * per floor side by side, so the number of separate plans is the
   * number of storeys -- a better guess than one, and it is marked
   * as a guess like the rest.
   */
  const storeyCount = Math.min(info.storeys ?? countClusters(allWalls), 3);
  const storey = info.storeyHeightM ?? 2.5;
  const wallTop = storey * storeyCount;
  const widthX = maxX - minX;
  const widthZ = maxZ - minZ;
  // Below the plan and its dimension chain, not through it.
  let elevY = maxZ + 6;

  /*
   * The faces, each with the orientation a planning officer expects
   * after the drawing name. North is taken as up the sheet, which is
   * what the north point on the plan above already says.
   */
  /*
   * ── One roof, seen from four places ────────────────────────────
   *
   * The ridge runs along the longer axis, as it does on nearly
   * every house, so the gable ends are the shorter faces and the
   * span the roof pitches over is the shorter dimension. Ridge
   * height is worked out once from that span and handed to all
   * four views: when each view derived it from its own width, the
   * front and the side of the same house came out with ridges at
   * different heights, which is not a detail anyone misses.
   */
  const ridgeAlongX = widthX >= widthZ;
  const span = ridgeAlongX ? widthZ : widthX;
  const ridgeM =
    wallTop + (span / 2) * Math.tan((ASSUMED_ROOF.pitchDeg * Math.PI) / 180);

  const faces: {
    name: string;
    orientation: string;
    width: number;
    kind: "front" | "rear" | "side";
    roofView: "gable-end" | "eaves-side";
  }[] = [
    {
      name: "FRONT ELEVATION",
      orientation: "SOUTH",
      width: widthX,
      kind: "front",
      roofView: ridgeAlongX ? "eaves-side" : "gable-end",
    },
    {
      name: "REAR ELEVATION",
      orientation: "NORTH",
      width: widthX,
      kind: "rear",
      roofView: ridgeAlongX ? "eaves-side" : "gable-end",
    },
    {
      name: "LEFT SIDE ELEVATION",
      orientation: "WEST",
      width: widthZ,
      kind: "side",
      roofView: ridgeAlongX ? "gable-end" : "eaves-side",
    },
    {
      name: "RIGHT SIDE ELEVATION",
      orientation: "EAST",
      width: widthZ,
      kind: "side",
      roofView: ridgeAlongX ? "gable-end" : "eaves-side",
    },
  ];

  /* Levels, all parametric rather than described as assumptions. */
  const dpcM = DPC_ABOVE_GROUND_MM / 1000;
  const groundFflM = dpcM + 0.15;

  let cursorX = minX;
  let rowHeight = 0;

  for (const face of faces) {
    const width = face.width;
    const horizontal = face.name.startsWith("FRONT") || face.name.startsWith("REAR");

    /*
     * Openings projected onto the face being drawn.
     *
     * Where the plan found none, the face gets one every three
     * metres so that a side elevation is not a blank rectangle.
     * The front elevation's middle opening becomes the entrance
     * door with its canopy, which is the thing that distinguishes a
     * front elevation from a rear one on a planning submission.
     */
    const onFace = openings.filter((o) =>
      horizontal
        ? Math.abs(Math.sin((o.angleDeg * Math.PI) / 180)) < 0.3
        : Math.abs(Math.cos((o.angleDeg * Math.PI) / 180)) < 0.3,
    );
    const found = onFace.map((o) => ({
      centre: horizontal ? o.at.x - minX : o.at.z - minZ,
      w: Math.min(o.widthM, 2.4),
    }));
    const count = Math.max(1, Math.round(width / 3));
    for (let i = 0; i < count; i += 1) {
      const centre = (width * (i + 0.5)) / count;
      if (!found.some((q) => Math.abs(q.centre - centre) < 1.6)) {
        found.push({ centre, w: 1.2 });
      }
    }

    const specOpenings: ElevSheetOpening[] = [];

    /*
     * ── What makes each face its own drawing ───────────────────
     *
     * The front carries the entrance: a door nearest the middle,
     * with the canopy over it. The rear carries the way out to
     * the garden, which in every house this practice draws is a
     * set of sliding or bifold doors rather than a front door
     * repeated — so the widest ground-floor opening on the rear
     * becomes glazed doors down to floor level. The sides get
     * neither; what they get is the soil vent pipe, because that
     * is where it goes.
     *
     * Without this the rear elevation was the front with the
     * windows in different places, and a planning officer reading
     * a front door onto a garden would be right to ask.
     */
    const centreMost = found.reduce(
      (best, p, i) =>
        Math.abs(p.centre - width / 2) < Math.abs(found[best].centre - width / 2)
          ? i
          : best,
      0,
    );
    const widest = found.reduce((best, p, i) => (p.w > found[best].w ? i : best), 0);
    const doorIndex =
      face.kind === "front" ? centreMost : face.kind === "rear" ? widest : -1;
    const doorKind: ElevSheetOpening["kind"] =
      face.kind === "rear" ? "sliding" : "door";
    // Garden doors are wider than a front door and read as glazing.
    const doorMinWidth = face.kind === "rear" ? 1.8 : 0.9;

    for (let f = 0; f < storeyCount; f += 1) {
      const floor = f * storey;
      found.forEach((p, i) => {
        const isDoor = f === 0 && i === doorIndex;
        const half = (isDoor ? Math.max(p.w, doorMinWidth) : p.w) / 2;
        if (p.centre - half < 0 || p.centre + half > width) return;
        specOpenings.push({
          u0: p.centre - half,
          u1: p.centre + half,
          sillM: isDoor ? floor + groundFflM : floor + groundFflM + 0.9,
          headM: floor + groundFflM + 2.1,
          kind: isDoor ? doorKind : "casement",
          hinge: i % 2 === 0 ? "left" : "right",
        });
      });
    }

    const view = buildElevationView({
      name: face.name,
      orientation: face.orientation,
      widthM: width,
      spanM: span,
      dpcM,
      groundFflM,
      firstFflM: storeyCount > 1 ? storey + groundFflM : undefined,
      eavesM: wallTop,
      ridgeM,
      pitchDeg: ASSUMED_ROOF.pitchDeg,
      roof: "gable",
      roofView: face.roofView,
      openings: specOpenings,
      // Downpipes go on the corners the gutters drain to, which on
      // a gable roof are the eaves sides.
      rwpAt:
        face.roofView === "eaves-side"
          ? [0.3, width - 0.3]
          : [width - 0.3],
      svpAt: face.kind === "side" ? width * 0.75 : undefined,
      flueAt: face.kind === "front" ? width * 0.62 : undefined,
      canopy: face.kind === "front",
    });

    /*
     * Placed by its own measured extent.
     *
     * The views used to be positioned by arithmetic done where they
     * were drawn, which is how elevations ended up overlapping the
     * section. Each one now reports its width and height and the
     * sheet moves it into a clear band.
     */
    out.push(
      ...shiftRows(view.rows, cursorX * 1000, -(elevY + view.height) * 1000),
    );
    rowHeight = Math.max(rowHeight, view.height);
    cursorX += view.width + 2;
    if (cursorX > minX + (widthX + widthZ) * 1.4) {
      cursorX = minX;
      elevY += rowHeight + 6;
      rowHeight = 0;
    }
  }
  if (rowHeight) elevY += rowHeight + 6;

  /*
   * A section, on the same assumptions the rest of the sheet uses.
   *
   * Building Control reads the section, and an imported set without
   * one is half a submission. Depth is the depth of the building,
   * heights are the assumed storey heights, and every figure in it
   * is in the note block as an assumption.
   */
  {
    const sec = buildSection(
      Math.max(2, maxZ - minZ),
      wallTop + (maxX - minX) / 2 * Math.tan((ASSUMED_ROOF.pitchDeg * Math.PI) / 180),
      wallTop,
      "gable",
    );
    const baseY = elevY + storey * storeyCount + 10;
    const sat = (p: Pt): Pt => ({ x: minX + p.x, z: baseY - p.z });
    for (const l of sec.lines) out.push(line(LAYER.elev, sat(l.a), sat(l.b)));
    for (const d of sec.dims) {
      out.push(line(LAYER.dims, sat(d.a), sat(d.b)));
      out.push(
        text(
          LAYER.dims,
          sat({ x: (d.a.x + d.b.x) / 2, z: (d.a.z + d.b.z) / 2 }),
          110,
          d.text,
        ),
      );
    }
    for (const n of sec.notes) {
      out.push(text(LAYER.notes, sat(n.at), 110, n.text));
    }
    out.push(text(LAYER.elev, sat({ x: 0, z: -3 }), 240, "SECTION A-A (ASSUMED BUILD-UP)"));

    /* The schedule, under the section. */
    let sy = baseY + 6;
    for (const row of scheduleLines(schedule)) {
      out.push(text(LAYER.notes, { x: minX, z: sy }, 120, row));
      sy += 0.4;
    }
  }

  /* Scale bar and drainage schematic, as the regs sheets carry. */
  {
    const bar = scaleBar({ x: minX, z: maxZ + 3 }, 10);
    for (const l of bar.lines) out.push(line(LAYER.dims, l.a, l.b));
    for (const t of bar.texts) out.push(text(LAYER.dims, t.at, 160, t.text));

    const drain = drainageSchematic({ x: maxX + 10, z: maxZ + 6 });
    for (const l of drain.lines) out.push(line(LAYER.walls, l.a, l.b));
    for (const t of drain.texts) out.push(text(LAYER.notes, t.at, 110, t.text));
  }

  // ── Notes and title block ───────────────────────────────────────
  /*
   * The written column clears the drawings.
   *
   * It was pinned to the right of the ground floor plan, which was
   * fine until the first floor plan was drawn in exactly that
   * space: the notes and title block ended up printed over it.
   */
  const textX = Math.max(maxX, drawnRight) + 6;
  let ny = minZ - 3;
  const notes = [
    "DRAWN FROM THE CLIENT'S OWN DRAWING",
    `Scale ${info.scaleNote}`,
    "Walls traced from the supplied PDF. Internal walls may be missing",
    "where the original did not draw them as closed shapes.",
    "The envelope is the bounding rectangle of the traced walls, so any",
    "recess or side return is squared off.",
    "Elevations are built from that envelope: storey count, storey height,",
    "roof form, chimney position and all openings are indicative only.",
    "Nothing on this sheet is a measured survey. Check on site before",
    "any submission or construction.",
    "",
    ...NB_NOTE,
  ];
  for (const n of notes) {
    out.push(text(LAYER.notes, { x: textX, z: ny }, 130, n));
    ny += 0.45;
  }

  const tbX = textX;
  let ty = ny + 1;
  for (const row of [
    info.projectName.toUpperCase(),
    info.address ?? "",
    "Existing plan and elevations",
    `${info.drawingNumber ?? "TM-100"}   Rev A   Imported   ${new Date()
      .toISOString()
      .slice(0, 10)}`,
    "TM Architectural Designs Ltd",
  ]) {
    if (!row) continue;
    out.push(text(LAYER.title, { x: tbX, z: ty }, 220, row));
    ty += 0.6;
  }

  /*
   * Check the sheet against the standard, and say so on it.
   *
   * The list of what a complete drawing carries lives in
   * sheetStandard.ts, so every builder is measured against the same
   * one. Anything required and absent is printed on the sheet
   * rather than left to be discovered by whoever opens it.
   */
  {
    const blocks: SheetBlock[] = [
      { id: "plans", rows: [":"] },
      { id: "openings", rows: openings.length ? [":"] : [] },
      { id: "fittings", rows: (info.roomLabels ?? []).length ? [":"] : [] },
      { id: "elevations", rows: [":"] },
      { id: "section", rows: [":"] },
      { id: "dims", rows: [":"] },
      { id: "north", rows: [":"] },
      { id: "schedule", rows: schedule.length ? [":"] : [] },
      { id: "notes", rows: [":"], column: true },
      { id: "title", rows: [":"] },
      { id: "assumptions", rows: [":"] },
    ];
    const { report } = assembleSheet(blocks);
    let sy = ny + 1.5;
    for (const n of shortfallNotes(report)) {
      out.push(text(LAYER.notes, { x: textX, z: sy }, 130, n));
      sy += 0.45;
    }
  }

  out.push(pair(0, "ENDSEC"), pair(0, "EOF"));
  return out.join("\n") + "\n";
}
