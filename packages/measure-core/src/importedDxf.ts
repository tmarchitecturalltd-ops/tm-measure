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
  quoins,
  plinth,
  eavesDetail,
  windowDetail,
  chimneyWithPots,
  ASSUMED_ROOF,
  NB_NOTE,
} from "./elevationDetail.ts";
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
  out.push(pair(0, "TABLE"), pair(2, "LAYER"), pair(70, layers.length));
  for (const [name, colour] of layers) {
    out.push(
      pair(0, "LAYER"),
      pair(2, name),
      pair(70, 0),
      pair(62, colour),
      pair(6, "CONTINUOUS"),
    );
  }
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

  const faces: [string, number][] = [
    ["FRONT ELEVATION", widthX],
    ["REAR ELEVATION", widthX],
    ["LEFT SIDE ELEVATION", widthZ],
    ["RIGHT SIDE ELEVATION", widthZ],
  ];

  let cursorX = minX;
  for (const [name, width] of faces) {
    const base = elevY;
    const at = (u: number, y: number): Pt => ({ x: cursorX + u, z: base - y });

    // Wall, quoins, plinth, eaves.
    out.push(
      line(LAYER.elev, at(0, 0), at(width, 0)),
      line(LAYER.elev, at(0, 0), at(0, wallTop)),
      line(LAYER.elev, at(width, 0), at(width, wallTop)),
      line(LAYER.elev, at(0, wallTop), at(width, wallTop)),
    );
    for (const q of [
      ...quoins(0, 0, wallTop, { side: "left" }),
      ...quoins(width, 0, wallTop, { side: "right" }),
      ...plinth(0, width, 0),
      ...eavesDetail(0, width, wallTop),
    ]) {
      out.push(line(LAYER.elev, at(q.a.x, q.a.y), at(q.b.x, q.b.y)));
    }

    // Roof: gabled, at the assumed pitch.
    const rise = (width / 2) * Math.tan((ASSUMED_ROOF.pitchDeg * Math.PI) / 180);
    out.push(
      line(LAYER.elev, at(-0.3, wallTop), at(width / 2, wallTop + rise)),
      line(LAYER.elev, at(width / 2, wallTop + rise), at(width + 0.3, wallTop)),
    );
    /*
     * The chimney on the ridge, not jammed against the right-hand
     * corner.
     *
     * Where the stack really is cannot be read off a floor plan.
     * Hard against one end was a guess that looked like a fact; on
     * the ridge it reads as the indicative mark it is, and the note
     * under every elevation says so.
     */
    for (const c of chimneyWithPots(
      width / 2 - 0.45,
      wallTop + rise * 0.55,
      0.9,
      rise * 0.45 + ASSUMED_ROOF.chimneyAboveRidgeM,
      2,
    )) {
      out.push(line(LAYER.elev, at(c.a.x, c.a.y), at(c.b.x, c.b.y)));
    }

    // Indicative openings.
    /*
     * Windows where the plan says, not evenly spaced.
     *
     * Openings on the face being drawn are projected onto it; only
     * where none were found does it fall back to one every three
     * metres, and the note under the elevation still says the
     * heights are assumed.
     */
    const horizontal = name.startsWith("FRONT") || name.startsWith("REAR");
    const onFace = openings.filter((o) => {
      const along = horizontal
        ? Math.abs(Math.sin((o.angleDeg * Math.PI) / 180)) < 0.3
        : Math.abs(Math.cos((o.angleDeg * Math.PI) / 180)) < 0.3;
      return along;
    });
    const positions = onFace.length
      ? onFace.map((o) => ({
          centre: horizontal ? o.at.x - minX : o.at.z - minZ,
          w: o.widthM,
        }))
      : [];

    const count = Math.max(1, Math.round(width / 3));
    for (let f = 0; f < storeyCount; f += 1) {
      const floorY = f * storey;
      if (f > 0) {
        out.push(line(LAYER.elev, at(0, floorY), at(width, floorY)));
      }
      /*
       * Real openings first, then fill the gaps.
       *
       * Using only the detected openings left whole stretches of
       * wall blank -- a side elevation with two windows bunched at
       * one end and nothing along the rest of it, which looks like
       * a mistake rather than a survey. The found ones are kept
       * where they are and the empty runs get an indicative window
       * every three metres, which is what the note already says.
       */
      const places = [...positions];
      for (let i = 0; i < count; i += 1) {
        const centre = (width * (i + 0.5)) / count;
        const clash = places.some((q) => Math.abs(q.centre - centre) < 1.6);
        if (!clash) places.push({ centre, w: 1.2 });
      }
      for (const place of places) {
        const half = Math.min(place.w, 2.4) / 2;
        if (place.centre - half < 0 || place.centre + half > width) continue;
        for (const d of windowDetail(
          place.centre - half,
          floorY + 0.9,
          place.centre + half,
          floorY + 2.1,
        )) {
          out.push(line(LAYER.elev, at(d.a.x, d.a.y), at(d.b.x, d.b.y)));
        }
      }
    }

    out.push(
      text(LAYER.elev, at(0, -1.1), 220, name),
      text(
        LAYER.dims,
        at(width + 0.4, wallTop / 2),
        120,
        `${storeyCount} storey, ${(wallTop * 1000).toFixed(0)} to eaves (assumed)`,
      ),
      text(
        LAYER.notes,
        at(0, -1.6),
        110,
        "Openings, storey height, roof pitch and chimney indicative — not surveyed.",
      ),
      line(LAYER.dims, at(0, -0.5), at(width, -0.5)),
      text(LAYER.dims, at(width / 2 - 0.5, -0.75), 130, (width * 1000).toFixed(0)),
    );

    cursorX += width + 4;
    if (cursorX > minX + (widthX + widthZ) * 1.2) {
      cursorX = minX;
      elevY += wallTop + rise + 6;
    }
  }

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
