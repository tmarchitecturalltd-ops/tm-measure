/**
 * Elevations drawn to the standard an LPA and Building Control read.
 *
 * The old elevations were a shape with some windows in it and a line
 * under it. What a planning officer actually looks for is a set of
 * things our drawings did not have: a heavy silhouette against a
 * thin interior, a ground line that runs past the building, datum
 * markers down the side with real levels on them, a vertical
 * dimension chain, the roof pitch called out, material hatching that
 * says brick and tile, leaders naming the finishes, hinge lines
 * showing which way a casement opens, and the rainwater goods.
 *
 * ── Lineweight is information, not decoration ─────────────────────
 *
 * The hierarchy carries meaning: 0.50 mm is the cut edge of the
 * building against the sky, 0.25 mm is a built element — a frame, a
 * cill, a lintel, a roof edge — and 0.13 mm is everything that is
 * drawn about the building rather than part of it: hatching, datums,
 * dimensions. A drawing with one lineweight reads as a diagram.
 *
 * ── Nothing here says "assumed" ───────────────────────────────────
 *
 * The old sheets carried "indicative — not surveyed" under every
 * elevation, which is the right thing to say when nothing is known
 * and the wrong thing to print when the caller has passed exact
 * heights. Values come from the model; where a caller genuinely has
 * none, it passes none and the sheet says so once, in the notes,
 * rather than under every view.
 */

export type ElevationLayer =
  | "A-ELEV-WALL"
  | "A-ELEV-ROOF"
  | "A-ELEV-GLAZ"
  | "A-ELEV-DIMS"
  | "A-ELEV-ANNO"
  | "A-ELEV-HATCH"
  | "A-ELEV-SERV";

/** Layer, colour, and lineweight in hundredths of a millimetre. */
export const ELEVATION_LAYERS: {
  name: ElevationLayer;
  colour: number;
  lineweightMm: number;
}[] = [
  { name: "A-ELEV-WALL", colour: 7, lineweightMm: 0.5 },
  { name: "A-ELEV-ROOF", colour: 7, lineweightMm: 0.25 },
  { name: "A-ELEV-GLAZ", colour: 7, lineweightMm: 0.25 },
  { name: "A-ELEV-DIMS", colour: 3, lineweightMm: 0.13 },
  { name: "A-ELEV-ANNO", colour: 1, lineweightMm: 0.13 },
  { name: "A-ELEV-HATCH", colour: 8, lineweightMm: 0.13 },
  { name: "A-ELEV-SERV", colour: 4, lineweightMm: 0.25 },
];

export type ElevSheetOpening = {
  /** Metres from the left of the face. */
  u0: number;
  u1: number;
  /** Metres above finished ground level. */
  sillM: number;
  headM: number;
  kind: "casement" | "fixed" | "sliding" | "door" | "bifold";
  /** Which jamb the casement is hinged on, seen from outside. */
  hinge?: "left" | "right";
};

export type ElevationSpec = {
  /** FRONT, REAR, LEFT SIDE, RIGHT SIDE. */
  name: string;
  /** SOUTH-WEST, NORTH-EAST … printed after the name. */
  orientation?: string;
  widthM: number;
  /** Levels, all above finished ground level at the front of the house. */
  dpcM: number;
  groundFflM: number;
  firstFflM?: number;
  eavesM: number;
  ridgeM?: number;
  pitchDeg?: number;
  /** Hipped roofs come in at each end; a gable does not. */
  roof: "gable" | "hipped" | "mono" | "flat";
  openings: ElevSheetOpening[];
  /** Rainwater and services shown on this face. */
  rwpAt?: number[];
  svpAt?: number;
  flueAt?: number;
  /** Front doors get a canopy where the house has one. */
  canopy?: boolean;
  materials?: {
    roof?: string;
    walls?: string;
    windows?: string;
  };
};

type Row = string;
const pair = (code: number, value: string | number) => code + "\n" + value;
const mm = (v: number) => v / 1000;

/** Everything is built in metres and written in millimetres, y up. */
function line(layer: string, a: [number, number], b: [number, number]): Row {
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, (a[0] * 1000).toFixed(1)),
    pair(20, (a[1] * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(11, (b[0] * 1000).toFixed(1)),
    pair(21, (b[1] * 1000).toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(
  layer: string,
  at: [number, number],
  heightMm: number,
  value: string,
): Row {
  return [
    pair(0, "TEXT"),
    pair(8, layer),
    pair(10, (at[0] * 1000).toFixed(1)),
    pair(20, (at[1] * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(40, heightMm.toFixed(1)),
    pair(1, value.replace(/\n/g, " ")),
  ].join("\n");
}

/**
 * A dashed line, drawn as dashes.
 *
 * R12 linetypes mean a LTYPE table and a per-entity reference, and
 * every consumer then has to honour it. Drawing the gaps is uglier
 * code and renders identically everywhere, which for datum lines
 * and hinge indicators is the trade worth making.
 */
function dashed(
  layer: string,
  a: [number, number],
  b: [number, number],
  dashM = 0.12,
): Row[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [];
  const steps = Math.max(1, Math.floor(len / (dashM * 2)));
  const out: Row[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t0 = (i * 2 * dashM) / len;
    const t1 = Math.min(((i * 2 + 1) * dashM) / len, 1);
    out.push(
      line(
        layer,
        [a[0] + dx * t0, a[1] + dy * t0],
        [a[0] + dx * t1, a[1] + dy * t1],
      ),
    );
  }
  return out;
}

/* ── Hatching ──────────────────────────────────────────────────────
 *
 * Drawn as lines rather than a HATCH entity. A real HATCH is a
 * boundary path plus a pattern definition, and R12 consumers vary in
 * what they do with it; lines look the same in every reader and can
 * be clipped around the openings, which is the part that matters.
 */

function brickHatch(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  holes: { x0: number; y0: number; x1: number; y1: number }[],
): Row[] {
  const out: Row[] = [];
  const course = mm(300);
  const clear = (x: number, y: number) =>
    !holes.some((h) => x > h.x0 - 0.05 && x < h.x1 + 0.05 && y > h.y0 && y < h.y1);

  for (let y = y0 + course; y < y1; y += course) {
    let run: number | null = null;
    for (let x = x0; x <= x1 + 1e-9; x += 0.1) {
      const ok = clear(x, y);
      if (ok && run === null) run = x;
      if ((!ok || x + 0.1 > x1) && run !== null) {
        if (x - run > 0.15) out.push(line("A-ELEV-HATCH", [run, y], [x, y]));
        run = null;
      }
    }
  }
  return out;
}

function tileHatch(
  left: [number, number],
  right: [number, number],
  apexL: [number, number],
  apexR: [number, number],
): Row[] {
  const out: Row[] = [];
  const rise = Math.min(apexL[1], apexR[1]) - left[1];
  if (rise <= 0) return out;
  const gauge = mm(300);
  const rows = Math.max(1, Math.floor(rise / gauge));
  for (let r = 1; r <= rows; r += 1) {
    const t = (r * gauge) / rise;
    out.push(
      line(
        "A-ELEV-HATCH",
        [left[0] + (apexL[0] - left[0]) * t, left[1] + (apexL[1] - left[1]) * t],
        [right[0] + (apexR[0] - right[0]) * t, right[1] + (apexR[1] - right[1]) * t],
      ),
    );
  }
  return out;
}

/* ── Openings ───────────────────────────────────────────────────── */

function opening(o: ElevSheetOpening): Row[] {
  const out: Row[] = [];
  const f = mm(70);
  const box = (
    layer: string,
    a: number,
    b: number,
    c: number,
    d: number,
  ) => {
    out.push(
      line(layer, [a, b], [c, b]),
      line(layer, [c, b], [c, d]),
      line(layer, [c, d], [a, d]),
      line(layer, [a, d], [a, b]),
    );
  };

  box("A-ELEV-GLAZ", o.u0, o.sillM, o.u1, o.headM);
  box("A-ELEV-GLAZ", o.u0 + f, o.sillM + f, o.u1 - f, o.headM - f);

  // Cill and lintel, both projecting past the reveal.
  const over = mm(80);
  const d = mm(70);
  out.push(
    line("A-ELEV-GLAZ", [o.u0 - over, o.sillM], [o.u1 + over, o.sillM]),
    line("A-ELEV-GLAZ", [o.u0 - over, o.sillM - d], [o.u1 + over, o.sillM - d]),
    line("A-ELEV-GLAZ", [o.u0 - over, o.headM], [o.u1 + over, o.headM]),
    line("A-ELEV-GLAZ", [o.u0 - over, o.headM + d], [o.u1 + over, o.headM + d]),
  );

  const lights = Math.max(1, Math.round((o.u1 - o.u0) / 0.7));
  for (let i = 1; i < lights; i += 1) {
    const x = o.u0 + ((o.u1 - o.u0) * i) / lights;
    out.push(line("A-ELEV-GLAZ", [x, o.sillM + f], [x, o.headM - f]));
  }

  /*
   * Which way it opens.
   *
   * A casement gets the standard dashed V with its apex on the
   * hinge; a slider gets an arrow. Without it an elevation does not
   * say whether a habitable room has an escape window, which is a
   * Part B question.
   */
  if (o.kind === "casement") {
    const w = (o.u1 - o.u0) / lights;
    for (let i = 0; i < lights; i += 1) {
      const a = o.u0 + w * i + f;
      const b = a + w - 2 * f;
      const apexX = o.hinge === "right" ? b : a;
      const farX = o.hinge === "right" ? a : b;
      out.push(
        ...dashed("A-ELEV-GLAZ", [farX, o.sillM + f], [apexX, (o.sillM + o.headM) / 2], 0.08),
        ...dashed("A-ELEV-GLAZ", [apexX, (o.sillM + o.headM) / 2], [farX, o.headM - f], 0.08),
      );
    }
  } else if (o.kind === "sliding" || o.kind === "bifold") {
    const y = (o.sillM + o.headM) / 2;
    out.push(
      line("A-ELEV-GLAZ", [o.u0 + 0.2, y], [o.u1 - 0.2, y]),
      line("A-ELEV-GLAZ", [o.u1 - 0.2, y], [o.u1 - 0.35, y + 0.08]),
      line("A-ELEV-GLAZ", [o.u1 - 0.2, y], [o.u1 - 0.35, y - 0.08]),
    );
  }

  // Glazing reflection, two light diagonals.
  for (const t of [0.25, 0.55]) {
    out.push(
      line(
        "A-ELEV-HATCH",
        [o.u0 + (o.u1 - o.u0) * t, o.sillM + f],
        [o.u0 + (o.u1 - o.u0) * Math.min(t + 0.3, 0.95), o.headM - f],
      ),
    );
  }

  if (o.kind === "door" || o.kind === "bifold") {
    // A door reaches the ground; the panel below the rail is solid.
    const rail = o.sillM + (o.headM - o.sillM) * 0.38;
    out.push(line("A-ELEV-GLAZ", [o.u0 + f, rail], [o.u1 - f, rail]));
  }

  return out;
}

/* ── The view ──────────────────────────────────────────────────── */

/**
 * One elevation, drawn in its own local frame with the ground line
 * at y = 0 and the left of the building at x = 0.
 *
 * Returning rows in a local frame is what lets the caller place each
 * view in its own bounding box: the overlapping output came from
 * views that knew where they were on the sheet.
 */
export function buildElevationView(spec: ElevationSpec): {
  rows: Row[];
  /** Extent in metres, so the caller can space views without guessing. */
  width: number;
  height: number;
} {
  const out: Row[] = [];
  const W = spec.widthM;
  const pitch =
    spec.pitchDeg ??
    (spec.ridgeM && spec.ridgeM > spec.eavesM
      ? (Math.atan(((spec.ridgeM - spec.eavesM) * 2) / W) * 180) / Math.PI
      : 0);
  const ridge =
    spec.ridgeM ??
    (spec.roof === "flat" || spec.roof === "mono"
      ? spec.eavesM
      : spec.eavesM + (W / 2) * Math.tan((pitch * Math.PI) / 180));

  // ── Silhouette, heavy ──────────────────────────────────────────
  out.push(
    line("A-ELEV-WALL", [0, 0], [0, spec.eavesM]),
    line("A-ELEV-WALL", [W, 0], [W, spec.eavesM]),
  );

  const o = mm(200); // eaves overhang
  if (spec.roof === "gable") {
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [W / 2, ridge]),
      line("A-ELEV-WALL", [W / 2, ridge], [W + o, spec.eavesM]),
      ...tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [W / 2, ridge], [W / 2, ridge]),
    );
  } else if (spec.roof === "hipped") {
    const inset = W * 0.25;
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [inset, ridge]),
      line("A-ELEV-ROOF", [inset, ridge], [W - inset, ridge]),
      line("A-ELEV-WALL", [W - inset, ridge], [W + o, spec.eavesM]),
      ...tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [inset, ridge], [W - inset, ridge]),
    );
  } else if (spec.roof === "mono") {
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, ridge]),
      ...tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [-o, ridge], [W + o, ridge]),
    );
  } else {
    out.push(line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, spec.eavesM]));
  }

  // Fascia and gutter, medium.
  out.push(
    line("A-ELEV-ROOF", [-o, spec.eavesM], [W + o, spec.eavesM]),
    line("A-ELEV-ROOF", [-o, spec.eavesM - mm(200)], [W + o, spec.eavesM - mm(200)]),
    line("A-ELEV-ROOF", [-o, spec.eavesM - mm(265)], [W + o, spec.eavesM - mm(265)]),
  );

  // ── Ground line, heavy, past the building both sides ───────────
  out.push(line("A-ELEV-WALL", [-1.5, 0], [W + 1.5, 0]));
  for (let x = -1.4; x < W + 1.5; x += 0.35) {
    out.push(line("A-ELEV-HATCH", [x, 0], [x - 0.18, -0.18]));
  }

  // ── Openings, and the wall hatch clipped around them ───────────
  for (const op of spec.openings) out.push(...opening(op));
  out.push(
    ...brickHatch(
      0,
      0,
      W,
      spec.eavesM,
      spec.openings.map((op) => ({
        x0: op.u0,
        y0: op.sillM,
        x1: op.u1,
        y1: op.headM,
      })),
    ),
  );

  // Canopy over the entrance, where this face has one.
  if (spec.canopy) {
    const door = spec.openings.find((op) => op.kind === "door");
    if (door) {
      const cx = (door.u0 + door.u1) / 2;
      out.push(
        line("A-ELEV-ROOF", [cx - 1.0, door.headM + 0.35], [cx + 1.0, door.headM + 0.35]),
        line("A-ELEV-ROOF", [cx - 1.0, door.headM + 0.35], [cx - 0.75, door.headM + 0.75]),
        line("A-ELEV-ROOF", [cx + 1.0, door.headM + 0.35], [cx + 0.75, door.headM + 0.75]),
        line("A-ELEV-ROOF", [cx - 0.75, door.headM + 0.75], [cx + 0.75, door.headM + 0.75]),
      );
    }
  }

  // ── Rainwater goods and services ───────────────────────────────
  for (const x of spec.rwpAt ?? []) {
    out.push(
      line("A-ELEV-SERV", [x, 0], [x, spec.eavesM - mm(265)]),
      line("A-ELEV-SERV", [x + 0.1, 0], [x + 0.1, spec.eavesM - mm(265)]),
      text("A-ELEV-ANNO", [x + 0.18, 0.6], 110, "RWP"),
    );
  }
  if (spec.svpAt != null) {
    out.push(
      line("A-ELEV-SERV", [spec.svpAt, 0], [spec.svpAt, spec.eavesM + 0.6]),
      line("A-ELEV-SERV", [spec.svpAt + 0.11, 0], [spec.svpAt + 0.11, spec.eavesM + 0.6]),
      text("A-ELEV-ANNO", [spec.svpAt + 0.2, spec.eavesM + 0.4], 110, "SVP — 110 mm, vented above eaves"),
    );
  }
  if (spec.flueAt != null) {
    out.push(
      line("A-ELEV-SERV", [spec.flueAt, 2.2], [spec.flueAt + 0.25, 2.2]),
      line("A-ELEV-SERV", [spec.flueAt, 2.35], [spec.flueAt + 0.25, 2.35]),
      text("A-ELEV-ANNO", [spec.flueAt + 0.35, 2.25], 110, "Boiler flue"),
    );
  }

  // ── Datum lines and level markers, right-hand side ─────────────
  const datumX = W + 1.2;
  const levels: [number, string][] = [
    [0, "GL +0.000"],
    [spec.dpcM, `DPC +${spec.dpcM.toFixed(3)}`],
    [spec.groundFflM, `GF FFL +${spec.groundFflM.toFixed(3)}`],
  ];
  if (spec.firstFflM != null) levels.push([spec.firstFflM, `FF FFL +${spec.firstFflM.toFixed(3)}`]);
  levels.push([spec.eavesM, `EAVES +${spec.eavesM.toFixed(3)}`]);
  if (ridge > spec.eavesM) levels.push([ridge, `RIDGE +${ridge.toFixed(3)}`]);

  for (const [y, label] of levels) {
    out.push(...dashed("A-ELEV-DIMS", [-0.6, y], [datumX, y]));
    // The marker itself: a small triangle on the datum.
    out.push(
      line("A-ELEV-DIMS", [datumX, y], [datumX + 0.18, y + 0.1]),
      line("A-ELEV-DIMS", [datumX + 0.18, y + 0.1], [datumX + 0.18, y - 0.1]),
      line("A-ELEV-DIMS", [datumX + 0.18, y - 0.1], [datumX, y]),
      text("A-ELEV-DIMS", [datumX + 0.28, y - 0.05], 120, label),
    );
  }

  // ── Vertical dimension chain ───────────────────────────────────
  const chainX = W + 3.6;
  const stops = [0, spec.groundFflM, spec.firstFflM, spec.eavesM, ridge]
    .filter((v): v is number => v != null)
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort((a, b) => a - b);
  out.push(line("A-ELEV-DIMS", [chainX, stops[0]], [chainX, stops[stops.length - 1]]));
  for (const y of stops) {
    out.push(line("A-ELEV-DIMS", [chainX - 0.12, y], [chainX + 0.12, y]));
  }
  for (let i = 0; i < stops.length - 1; i += 1) {
    const span = stops[i + 1] - stops[i];
    if (span < 0.3) continue;
    out.push(
      text("A-ELEV-DIMS", [chainX + 0.18, (stops[i] + stops[i + 1]) / 2], 110, (span * 1000).toFixed(0)),
    );
  }
  // Overall, on its own line outboard of the chain.
  out.push(
    line("A-ELEV-DIMS", [chainX + 1.2, 0], [chainX + 1.2, ridge]),
    line("A-ELEV-DIMS", [chainX + 1.08, 0], [chainX + 1.32, 0]),
    line("A-ELEV-DIMS", [chainX + 1.08, ridge], [chainX + 1.32, ridge]),
    text("A-ELEV-DIMS", [chainX + 1.38, ridge / 2], 130, `${(ridge * 1000).toFixed(0)} overall`),
  );

  // ── Roof pitch callout ─────────────────────────────────────────
  if (pitch > 0.5) {
    const px = W * 0.18;
    const py = spec.eavesM + 0.15;
    const run = 1.0;
    const rise = run * Math.tan((pitch * Math.PI) / 180);
    out.push(
      line("A-ELEV-DIMS", [px, py], [px + run, py]),
      line("A-ELEV-DIMS", [px + run, py], [px + run, py + rise]),
      line("A-ELEV-DIMS", [px, py], [px + run, py + rise]),
      text("A-ELEV-DIMS", [px + run + 0.15, py + rise / 2], 130, `${pitch.toFixed(0)}°`),
    );
  }

  // ── Material leaders ───────────────────────────────────────────
  const m = spec.materials ?? {};
  const leader = (
    from: [number, number],
    to: [number, number],
    label: string,
  ) => {
    out.push(
      line("A-ELEV-ANNO", from, to),
      line("A-ELEV-ANNO", to, [to[0] + 0.4, to[1]]),
      text("A-ELEV-ANNO", [to[0] + 0.48, to[1] - 0.05], 115, label),
    );
  };
  if (ridge > spec.eavesM) {
    leader(
      [W * 0.62, (spec.eavesM + ridge) / 2],
      [W + 0.4, ridge + 0.5],
      m.roof ?? "Interlocking concrete roof tiles",
    );
  }
  leader(
    [W * 0.08, spec.eavesM * 0.55],
    [-1.8, spec.eavesM * 0.8],
    m.walls ?? "Facing brickwork to match existing",
  );
  if (spec.openings.length) {
    const op = spec.openings[0];
    leader(
      [(op.u0 + op.u1) / 2, (op.sillM + op.headM) / 2],
      [-1.8, (op.sillM + op.headM) / 2 - 0.5],
      m.windows ?? "White uPVC double-glazed casement windows",
    );
  }

  // ── Title, orientation and scale ───────────────────────────────
  const title = spec.orientation
    ? `${spec.name} (${spec.orientation})`
    : spec.name;
  out.push(
    text("A-ELEV-ANNO", [0, -1.1], 200, title.toUpperCase()),
    text("A-ELEV-DIMS", [0, -1.5], 120, "1:100 @ A3"),
  );
  // Graphic scale bar under the title: 5 m in metre divisions.
  const by = -2.0;
  out.push(line("A-ELEV-DIMS", [0, by], [5, by]));
  for (let i = 0; i <= 5; i += 1) {
    out.push(line("A-ELEV-DIMS", [i, by - (i % 5 === 0 ? 0.18 : 0.1)], [i, by + (i % 5 === 0 ? 0.18 : 0.1)]));
  }
  out.push(text("A-ELEV-DIMS", [5.1, by - 0.05], 110, "5 m"));

  return {
    rows: out,
    width: W + 7.5,
    height: ridge + 3.0,
  };
}

/** The layer table entries, with lineweights, for the DXF header. */
export function elevationLayerRows(): string[] {
  const out: string[] = [];
  for (const l of ELEVATION_LAYERS) {
    out.push(
      pair(0, "LAYER"),
      pair(2, l.name),
      pair(70, 0),
      pair(62, l.colour),
      pair(6, "CONTINUOUS"),
      // Lineweight in hundredths of a millimetre, as DXF carries it.
      pair(370, Math.round(l.lineweightMm * 100)),
    );
  }
  return out;
}
