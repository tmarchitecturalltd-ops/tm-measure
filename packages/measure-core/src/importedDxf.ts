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
import { dimensionChain, northPoint } from "./sheetExtras.ts";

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

  // One plan, not every plan on the sheet.
  walls = largestCluster(walls);

  // ── Plan ────────────────────────────────────────────────────────
  for (const w of walls) {
    out.push(line(LAYER.walls, w.a, w.b));
  }

  const hull = wallHull(walls);
  for (let i = 0; i < hull.length; i += 1) {
    out.push(line(LAYER.outline, hull[i], hull[(i + 1) % hull.length]));
  }

  const xs = walls.flatMap((w) => [w.a.x, w.b.x]);
  const zs = walls.flatMap((w) => [w.a.z, w.b.z]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);

  out.push(
    text(LAYER.outline, { x: minX, z: minZ - 1.4 }, 260, "EXISTING FLOOR PLAN"),
  );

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
  const storey = info.storeyHeightM ?? 2.5;
  const widthX = maxX - minX;
  const widthZ = maxZ - minZ;
  let elevY = maxZ + 8;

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
      line(LAYER.elev, at(0, 0), at(0, storey)),
      line(LAYER.elev, at(width, 0), at(width, storey)),
      line(LAYER.elev, at(0, storey), at(width, storey)),
    );
    for (const q of [
      ...quoins(0, 0, storey, { side: "left" }),
      ...quoins(width, 0, storey, { side: "right" }),
      ...plinth(0, width, 0),
      ...eavesDetail(0, width, storey),
    ]) {
      out.push(line(LAYER.elev, at(q.a.x, q.a.y), at(q.b.x, q.b.y)));
    }

    // Roof: gabled, at the assumed pitch.
    const rise = (width / 2) * Math.tan((ASSUMED_ROOF.pitchDeg * Math.PI) / 180);
    out.push(
      line(LAYER.elev, at(-0.3, storey), at(width / 2, storey + rise)),
      line(LAYER.elev, at(width / 2, storey + rise), at(width + 0.3, storey)),
    );
    for (const c of chimneyWithPots(
      width - 1.3,
      storey,
      0.9,
      rise + ASSUMED_ROOF.chimneyAboveRidgeM,
      2,
    )) {
      out.push(line(LAYER.elev, at(c.a.x, c.a.y), at(c.b.x, c.b.y)));
    }

    // Indicative openings.
    const count = Math.max(1, Math.round(width / 3));
    for (let i = 0; i < count; i += 1) {
      const centre = (width * (i + 0.5)) / count;
      for (const d of windowDetail(centre - 0.6, 0.9, centre + 0.6, 2.1)) {
        out.push(line(LAYER.elev, at(d.a.x, d.a.y), at(d.b.x, d.b.y)));
      }
    }

    out.push(
      text(LAYER.elev, at(0, -1.1), 220, name),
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
      elevY += storey + rise + 6;
    }
  }

  // ── Notes and title block ───────────────────────────────────────
  let ny = minZ - 3;
  const notes = [
    "DRAWN FROM THE CLIENT'S OWN DRAWING",
    `Scale ${info.scaleNote}`,
    "Walls traced from the supplied PDF. Internal walls may be missing",
    "where the original did not draw them as closed shapes.",
    "Elevations are built from the outline of the traced walls: storey",
    "height, roof form, chimney and all openings are indicative only.",
    "Nothing on this sheet is a measured survey. Check on site before",
    "any submission or construction.",
    "",
    ...NB_NOTE,
  ];
  for (const n of notes) {
    out.push(text(LAYER.notes, { x: maxX + 6, z: ny }, 130, n));
    ny += 0.45;
  }

  const tbX = maxX + 6;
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

  out.push(pair(0, "ENDSEC"), pair(0, "EOF"));
  return out.join("\n") + "\n";
}
