/**
 * An elevation as planes, not as a house.
 *
 * ── Why this exists ────────────────────────────────────────
 *
 * The generator modelled a house: one mass, one set of
 * openings, one roof. Everything that was not that got a
 * concept bolted on -- a wing, a block, a bay -- and each time,
 * some other part failed to follow. Salvington is where it
 * stopped: five bays went in, the massing drew all five, and
 * the openings landed only on the tallest, because openings
 * belonged to the face rather than to the volume they are cut
 * into. Counts matched, gates passed, four fifths of the
 * windows were missing.
 *
 * So the primitive is a wall plane: a span across the front, a
 * height, how far back it stands, what it is made of, and the
 * holes in it. An elevation is a list of them drawn far to
 * near. A house is then two planes, a garage one, a block of
 * flats five -- the same mechanism, and nothing is a special
 * case.
 *
 * This is deliberately a model of what is SEEN, not of what is
 * built. A plane here is a face you can look at square on; it
 * knows nothing about which room is behind it. That is why it
 * can describe buildings the house model cannot: it is not
 * trying to.
 */

export type PlaneMaterial = "brick" | "render" | "stone" | "timber" | "glass";

/** How the top of a plane finishes against the sky. */
export type PlaneTop =
  /** Eaves: fascia, gutter, and the roof going back out of sight. */
  | "eaves"
  /** A flat roof's upstand, with a coping. Nothing projects. */
  | "parapet"
  /** The sloping edge of a gable, seen end-on. */
  | "verge"
  /** Nothing: the plane is overlapped by one in front of it. */
  | "none";

export type PlaneOpening = {
  kind: "window" | "door";
  /** Both edges along the front, in metres from the left. */
  u0: number;
  u1: number;
  /** Both edges up the wall, in metres above ground. */
  sillM: number;
  headM: number;
  style?: string;
  panes?: { across: number; down: number };
};

export type WallPlane = {
  id: string;
  /** Span across the front, metres from the left of the building. */
  x0: number;
  x1: number;
  /** Bottom and top of the wall itself, metres above ground. */
  baseM: number;
  topM: number;
  /**
   * How far behind the frontmost plane this one stands.
   *
   * Only the order matters for a flat elevation -- a plane
   * further back is drawn first and may be overlapped -- but
   * the figure is kept because the block plan and the roof plan
   * need the real offset.
   */
  setbackM: number;
  material: PlaneMaterial;
  top: PlaneTop;
  openings: PlaneOpening[];
};

/**
 * The planes in drawing order: furthest back first.
 *
 * A near plane painted after a far one hides what it should
 * hide, which is the whole reason a stepped building reads as
 * stepped rather than as one wall with an odd outline.
 */
export function inDrawingOrder(planes: WallPlane[]): WallPlane[] {
  return [...planes].sort((a, b) => b.setbackM - a.setbackM);
}

/**
 * Where one plane is hidden by those standing in front of it.
 *
 * Returns the spans of `plane` that remain visible. A plane
 * fully covered returns nothing, which is correct and is why
 * the caller must cope with an empty list rather than assume
 * every plane draws something.
 */
export function visibleSpans(
  plane: WallPlane,
  planes: WallPlane[],
): { x0: number; x1: number }[] {
  const infront = planes
    .filter((p) => p !== plane && p.setbackM < plane.setbackM)
    /* Only if it is also tall enough to cover: a single-storey
     * wing in front of a two-storey wall hides the bottom of
     * it, not the top, and the top is what makes the wall read
     * as taller. Horizontal hiding alone would delete it. */
    .filter((p) => p.topM >= plane.topM - 0.01)
    .map((p) => ({ x0: p.x0, x1: p.x1 }))
    .sort((a, b) => a.x0 - b.x0);

  let spans = [{ x0: plane.x0, x1: plane.x1 }];
  for (const block of infront) {
    const next: typeof spans = [];
    for (const s of spans) {
      if (block.x1 <= s.x0 || block.x0 >= s.x1) { next.push(s); continue; }
      if (block.x0 > s.x0) next.push({ x0: s.x0, x1: block.x0 });
      if (block.x1 < s.x1) next.push({ x0: block.x1, x1: s.x1 });
    }
    spans = next;
  }
  return spans.filter((s) => s.x1 - s.x0 > 0.01);
}

/**
 * Openings that fall outside the wall they are supposed to be in.
 *
 * The failure this is written against drew nothing and reported
 * nothing: the openings were simply not on the plane the drawing
 * chose. An opening that does not fit its own plane is a reading
 * error, and it should be loud.
 */
export function strayOpenings(
  planes: WallPlane[],
): { plane: string; opening: PlaneOpening; why: string }[] {
  const out: ReturnType<typeof strayOpenings> = [];
  for (const p of planes) {
    for (const o of p.openings) {
      if (o.u0 < p.x0 - 0.01 || o.u1 > p.x1 + 0.01) {
        out.push({ plane: p.id, opening: o, why: "outside the plane's span" });
      } else if (o.sillM < p.baseM - 0.01 || o.headM > p.topM + 0.01) {
        out.push({ plane: p.id, opening: o, why: "above or below the wall" });
      } else if (o.u1 <= o.u0 || o.headM <= o.sillM) {
        out.push({ plane: p.id, opening: o, why: "has no size" });
      }
    }
  }
  return out;
}

/* ── Drawing ────────────────────────────────────────────────
 *
 * Kept in this file and deliberately small. The house generator
 * next door knows a great deal about eaves and verges and
 * canopies, and none of that is thrown away -- but it knows it
 * about A HOUSE, and the whole point here is to draw things
 * that are not one. So this emits the same layers and the same
 * conventions, and stays a few hundred lines rather than
 * growing into a second generator.
 */

type Row = string;

const mm = (v: number) => (Math.round(v * 1000000) / 1000).toFixed(1);

function seg(layer: string, a: [number, number], b: [number, number]): Row {
  /* Metres in, millimetres out, y up. The house generator keeps
   * its model y-down and negates on the way out; planes are
   * described the way a person describes a wall -- heights above
   * the ground -- so there is nothing to flip. */
  return (
    "0\nLINE\n8\n" + layer +
    "\n10\n" + mm(a[0]) + "\n20\n" + mm(a[1]) + "\n30\n0" +
    "\n11\n" + mm(b[0]) + "\n21\n" + mm(b[1]) + "\n31\n0"
  );
}
function box(layer: string, x0: number, y0: number, x1: number, y1: number): Row[] {
  return [
    seg(layer, [x0, y0], [x1, y0]),
    seg(layer, [x1, y0], [x1, y1]),
    seg(layer, [x1, y1], [x0, y1]),
    seg(layer, [x0, y1], [x0, y0]),
  ];
}

export type PlaneSheetInfo = {
  project: string;
  title?: string;
  /** Ground line runs the width of the building and no further. */
  widthM?: number;
};

/**
 * A plane elevation as DXF.
 *
 * Draws far planes first so near ones overlap them, and clips
 * each plane's outline to the parts of it that are actually
 * visible -- a wall hidden behind a taller one in front should
 * not have its corner drawn through the thing covering it.
 */
export function planeElevationDxf(
  planes: WallPlane[],
  info: PlaneSheetInfo,
): string {
  const rows: Row[] = [];
  const ordered = inDrawingOrder(planes);

  for (const p of ordered) {
    for (const span of visibleSpans(p, planes)) {
      // The wall itself, only where it can be seen.
      rows.push(
        seg("A-ELEV-WALL", [span.x0, p.baseM], [span.x1, p.baseM]),
        seg("A-ELEV-WALL", [span.x0, p.topM], [span.x1, p.topM]),
      );
      /* Verticals only at the plane's own ends. An edge created
       * by something standing in front is that thing's edge, and
       * drawing it twice doubles every junction in the file. */
      if (Math.abs(span.x0 - p.x0) < 0.01) {
        rows.push(seg("A-ELEV-WALL", [span.x0, p.baseM], [span.x0, p.topM]));
      }
      if (Math.abs(span.x1 - p.x1) < 0.01) {
        rows.push(seg("A-ELEV-WALL", [span.x1, p.baseM], [span.x1, p.topM]));
      }

      if (p.top === "parapet") {
        // A coping on the upstand: flat roofs have no overhang.
        rows.push(
          seg("A-ELEV-ROOF", [span.x0 - 0.05, p.topM], [span.x1 + 0.05, p.topM]),
          seg("A-ELEV-ROOF", [span.x0 - 0.05, p.topM + 0.06], [span.x1 + 0.05, p.topM + 0.06]),
          seg("A-ELEV-ROOF", [span.x0 - 0.05, p.topM], [span.x0 - 0.05, p.topM + 0.06]),
          seg("A-ELEV-ROOF", [span.x1 + 0.05, p.topM], [span.x1 + 0.05, p.topM + 0.06]),
        );
      } else if (p.top === "eaves") {
        // Fascia and gutter, the practice's figures.
        rows.push(
          seg("A-ELEV-ROOF", [span.x0 - 0.3, p.topM], [span.x1 + 0.3, p.topM]),
          seg("A-ELEV-ROOF", [span.x0 - 0.3, p.topM + 0.2], [span.x1 + 0.3, p.topM + 0.2]),
          seg("A-ELEV-ROOF", [span.x0 - 0.3, p.topM + 0.265], [span.x1 + 0.3, p.topM + 0.265]),
        );
      }
    }

    // Openings are the plane's own, wherever the plane ended up.
    for (const o of p.openings) {
      const layer = o.kind === "door" ? "A-ELEV-DOOR" : "A-ELEV-GLAZ";
      rows.push(...box(layer, o.u0, o.sillM, o.u1, o.headM));
      // Frame, then the glass inside it.
      rows.push(...box(layer, o.u0 + 0.06, o.sillM + 0.06, o.u1 - 0.06, o.headM - 0.06));
      if (o.kind === "window") {
        rows.push(
          seg("A-ELEV-ROOF", [o.u0 - 0.05, o.sillM], [o.u1 + 0.05, o.sillM]),
          seg("A-ELEV-ROOF", [o.u0 - 0.05, o.sillM - 0.06], [o.u1 + 0.05, o.sillM - 0.06]),
        );
      }
      const across = o.panes?.across ?? 0;
      for (let i = 1; i < across; i += 1) {
        const x = o.u0 + ((o.u1 - o.u0) * i) / across;
        rows.push(seg(layer, [x, o.sillM + 0.06], [x, o.headM - 0.06]));
      }
      const down = o.panes?.down ?? 0;
      for (let i = 1; i < down; i += 1) {
        const y = o.sillM + ((o.headM - o.sillM) * i) / down;
        rows.push(seg(layer, [o.u0 + 0.06, y], [o.u1 - 0.06, y]));
      }
    }
  }

  // The ground, stopping where the building stops.
  const x0 = Math.min(...planes.map((p) => p.x0));
  const x1 = info.widthM ?? Math.max(...planes.map((p) => p.x1));
  rows.push(seg("A-ELEV-WALL", [x0, 0], [x1, 0]));

  const layers = [
    ["A-ELEV-WALL", 7],
    ["A-ELEV-ROOF", 7],
    ["A-ELEV-GLAZ", 4],
    ["A-ELEV-DOOR", 4],
  ] as [string, number][];

  return [
    "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC",
    "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n" + layers.length,
    ...layers.map(([n, c]) => "0\nLAYER\n2\n" + n + "\n70\n0\n62\n" + c + "\n6\nCONTINUOUS"),
    "0\nENDTAB\n0\nENDSEC",
    "0\nSECTION\n2\nENTITIES",
    ...rows,
    "0\nENDSEC\n0\nEOF",
  ].join("\n") + "\n";
}
