/**
 * A floor plan as rooms, walls and openings — not as lines.
 *
 * ── Why there is a model at all ───────────────────────────────────
 *
 * The import path draws what it traced: every wall it found, as a
 * line. That is the honest thing to do with somebody else's PDF and
 * it is the wrong basis for a drawing this office issues, because a
 * line does not know it is a wall. It cannot be told apart from the
 * sheet border, it has no thickness to hatch, it does not know
 * which side is outside, and nothing can be dimensioned to it
 * because there is no opening to dimension from.
 *
 * So the plan is a structure first: an outline with a known
 * thickness, partitions inside it, openings along named walls, and
 * rooms with names and areas. Everything the drawing standard asks
 * for — the chain from opening to opening, the area in square
 * metres under each room name, the swing on the right side of the
 * door — follows from that and cannot be derived from a bag of
 * segments.
 *
 * ── Existing, demolished, proposed ────────────────────────────────
 *
 * A planning drawing has to say which walls are already there,
 * which are coming down and which are new, and it says it in line
 * type rather than in words. Every wall and opening carries that
 * status, so one model produces the existing plan and the proposed
 * plan without the two being drawn twice and drifting apart.
 */

export type WorkStatus = "existing" | "demolished" | "proposed";

/** Millimetres, because that is what the drawings are in. */
export const WALL_THICKNESS = {
  /** Cavity wall: 100 brick, 100 cavity, 100 block, plus finish. */
  external: 300,
  /** Solid masonry, as on most pre-war houses here. */
  externalSolid: 270,
  /** Studwork or blockwork partition. */
  internal: 100,
  /** A partition carrying something. */
  internalLoadBearing: 150,
};

export type Pt2 = { x: number; z: number };

export type FpWall = {
  a: Pt2;
  b: Pt2;
  /** Metres. External runs are 0.27–0.33, partitions 0.1–0.15. */
  thicknessM: number;
  external: boolean;
  status: WorkStatus;
};

export type FpOpening = {
  /** Index into the plan's walls. */
  wall: number;
  /** Metres from the wall's `a` end to the opening's near jamb. */
  atM: number;
  widthM: number;
  kind: "door" | "window" | "opening" | "bifold" | "sliding";
  /** Which way a door swings, seen with the wall running a→b. */
  hand?: "left" | "right";
  /** Into the room on the left of a→b, or the right. */
  swingInto?: "left" | "right";
  status: WorkStatus;
};

export type FpRoom = {
  name: string;
  /** Rectangular rooms, in metres, inside face to inside face. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  status: WorkStatus;
  /** Drawn in the room: WC, basin, bath, sink, and the rest. */
  fittings?: boolean;
};

export type FpStair = {
  x0: number;
  z0: number;
  widthM: number;
  lengthM: number;
  /**
   * Which way the flight rises, as a physical fact.
   *
   * The same flight appears on both plans and rises the same way
   * on each; what changes is the floor you are standing on. The
   * ground floor plan had it rising one way and the first floor
   * the other, which is a staircase that cannot exist.
   */
  direction: "up-north" | "up-south" | "up-east" | "up-west";
  /**
   * UP on the floor you climb from, DN on the floor you arrive at.
   *
   * Both plans show the same flight. Labelling both UP leaves a
   * reader on the first floor looking at a stair that apparently
   * goes up again, which on a two-storey house is a drop.
   */
  label: "UP" | "DN";
  treads: number;
  status: WorkStatus;
};

/**
 * Treads for a flight of a given length.
 *
 * A domestic going is 220 to 300 mm and the practice works to
 * 250, which with a 2.6 m floor-to-floor gives thirteen risers
 * and twelve treads — the standard arrangement here. Deriving it
 * from the length means a shorter hall produces a steeper flight
 * that is still within Part K rather than thirteen treads
 * squeezed into whatever space is left.
 */
export function treadsFor(lengthM: number, goingM = 0.25): number {
  return Math.max(9, Math.min(16, Math.round(lengthM / goingM)));
}

export type FloorPlan = {
  /** GROUND FLOOR PLAN, FIRST FLOOR PLAN … */
  name: string;
  /** Overall outside face to outside face. */
  widthM: number;
  depthM: number;
  walls: FpWall[];
  openings: FpOpening[];
  rooms: FpRoom[];
  stairs: FpStair[];
  /**
   * Rooflights over, drawn dashed because they are above the cut.
   *
   * A note saying "2 no. rooflights over" with nothing to point
   * at is a promise; two dashed rectangles in the roof zone with
   * the note against one of them is something a builder can set
   * out and an officer can count.
   */
  rooflights?: { x0: number; z0: number; x1: number; z1: number }[];
  /** Notes with a leader, for steels, rooflights and drainage. */
  notes?: { at: Pt2; text: string; status: WorkStatus }[];
};

/** The four sides of the outline, in the order they are built. */
export const OUTLINE_SIDES = ["south", "east", "north", "west"] as const;

/**
 * The outline as four walls, outside face on the given rectangle.
 *
 * Walls run clockwise seen on the page with north up, so "the left
 * of a→b" is consistently the outside. Openings and swings depend
 * on that, and getting it inconsistent is how a front door ends up
 * opening into the garden.
 */
export function outlineWalls(
  widthM: number,
  depthM: number,
  thicknessM: number,
  status: WorkStatus = "existing",
): FpWall[] {
  const w = widthM;
  const d = depthM;
  const mk = (a: Pt2, b: Pt2): FpWall => ({
    a,
    b,
    thicknessM,
    external: true,
    status,
  });
  return [
    mk({ x: 0, z: d }, { x: w, z: d }), // south, front
    mk({ x: w, z: d }, { x: w, z: 0 }), // east
    mk({ x: w, z: 0 }, { x: 0, z: 0 }), // north, rear
    mk({ x: 0, z: 0 }, { x: 0, z: d }), // west
  ];
}

/** Floor area in square metres, to the inside faces. */
export function roomArea(r: FpRoom): number {
  return Math.max(0, (r.x1 - r.x0) * (r.z1 - r.z0));
}

/** The area of a plan's rooms, which is not the footprint. */
export function totalFloorArea(plan: FloorPlan): number {
  return plan.rooms
    .filter((r) => r.status !== "demolished")
    .reduce((a, r) => a + roomArea(r), 0);
}

export type HousePlan = {
  widthM: number;
  depthM: number;
  storeys: number;
  /** Solid walls on an older house; cavity otherwise. */
  solidWalls?: boolean;
  /** Where the stair goes, as a fraction along the depth. */
  stairAt?: number;
};

/**
 * A plausible plan of a house that size, floor by floor.
 *
 * ── What this is and is not ───────────────────────────────────────
 *
 * It is a layout of the right size with the right things in it: a
 * hall with the stair in it, a front and a back room downstairs,
 * bedrooms and a bathroom upstairs, doors where rooms meet and
 * windows on the outside walls. Every room is named, dimensioned
 * and has its area worked out.
 *
 * It is not a survey and it is not a design. It exists so that an
 * architect opening the DXF starts from a plan of the right
 * footprint with the walls already set out, rather than from an
 * empty file — the same bargain the import path makes. Where a real
 * plan is known, pass it in instead; everything downstream takes a
 * FloorPlan and does not care where it came from.
 */
export function housePlans(house: HousePlan): FloorPlan[] {
  const ext = (house.solidWalls ? WALL_THICKNESS.externalSolid : WALL_THICKNESS.external) / 1000;
  const int = WALL_THICKNESS.internal / 1000;
  const W = house.widthM;
  const D = house.depthM;
  const out: FloorPlan[] = [];

  // Inside faces of the outline.
  const ix0 = ext;
  const iz0 = ext;
  const ix1 = W - ext;
  const iz1 = D - ext;

  /*
   * The hall runs front to back down one side with the stair in
   * it, which is how terraced and semi-detached houses here are
   * nearly always arranged. 1.1 m is a hall you can get a sofa
   * through and the minimum this practice draws.
   */
  const hallW = Math.min(1.9, Math.max(1.1, W * 0.22));
  const hallX1 = ix0 + hallW;
  const splitZ = iz0 + (iz1 - iz0) * (house.stairAt ?? 0.52);

  for (let floor = 0; floor < house.storeys; floor += 1) {
    const name =
      floor === 0
        ? "GROUND FLOOR PLAN"
        : floor === 1
          ? "FIRST FLOOR PLAN"
          : `FLOOR ${floor + 1} PLAN`;

    const walls: FpWall[] = outlineWalls(W, D, ext);
    const openings: FpOpening[] = [];
    const rooms: FpRoom[] = [];
    const stairs: FpStair[] = [];

    // The hall partition, full depth.
    walls.push({
      a: { x: hallX1, z: iz0 },
      b: { x: hallX1, z: iz1 },
      thicknessM: int,
      external: false,
      status: "existing",
    });
    // The partition between front and back rooms.
    walls.push({
      a: { x: hallX1, z: splitZ },
      b: { x: ix1, z: splitZ },
      thicknessM: int,
      external: false,
      status: "existing",
    });

    if (floor === 0) {
      rooms.push(
        { name: "HALL", x0: ix0, z0: iz0, x1: hallX1, z1: iz1, status: "existing" },
        {
          name: "LIVING ROOM",
          x0: hallX1 + int,
          z0: splitZ + int,
          x1: ix1,
          z1: iz1,
          status: "existing",
        },
        {
          name: "KITCHEN / DINING",
          x0: hallX1 + int,
          z0: iz0,
          x1: ix1,
          z1: splitZ,
          status: "existing",
          fittings: true,
        },
      );
      // Front door into the hall, and a back door off the kitchen.
      openings.push(
        {
          wall: 0,
          atM: hallW / 2,
          widthM: 0.9,
          kind: "door",
          hand: "right",
          swingInto: "right",
          status: "existing",
        },
        {
          wall: 2,
          atM: W - (hallX1 + (ix1 - hallX1) / 2) - 0.6,
          widthM: 1.2,
          kind: "sliding",
          status: "existing",
        },
      );
      if (house.storeys > 1) {
        const flight = Math.min(3.6, iz1 - splitZ);
        stairs.push({
          x0: ix0 + 0.05,
          z0: splitZ - 0.4,
          widthM: hallW - 0.1,
          lengthM: flight,
          direction: "up-south",
          label: "UP",
          treads: treadsFor(flight),
          status: "existing",
        });
      }
    } else {
      rooms.push(
        { name: "LANDING", x0: ix0, z0: iz0, x1: hallX1, z1: iz1, status: "existing" },
        {
          name: "BEDROOM 1",
          x0: hallX1 + int,
          z0: splitZ + int,
          x1: ix1,
          z1: iz1,
          status: "existing",
        },
        {
          name: "BEDROOM 2",
          x0: hallX1 + int,
          z0: iz0,
          x1: ix1,
          z1: splitZ,
          status: "existing",
        },
      );
      // A bathroom carved off the back of the second bedroom.
      const bathD = Math.min(2.1, (splitZ - iz0) * 0.55);
      rooms[2] = { ...rooms[2], z0: iz0 + bathD + int };
      rooms.push({
        name: "BATHROOM",
        x0: hallX1 + int,
        z0: iz0,
        x1: ix1,
        z1: iz0 + bathD,
        status: "existing",
        fittings: true,
      });
      walls.push({
        a: { x: hallX1, z: iz0 + bathD },
        b: { x: ix1, z: iz0 + bathD },
        thicknessM: int,
        external: false,
        status: "existing",
      });
      const flight = Math.min(3.6, iz1 - splitZ);
      stairs.push({
        x0: ix0 + 0.05,
        z0: splitZ - 0.4,
        widthM: hallW - 0.1,
        lengthM: flight,
        // The same flight, seen from the top: it goes down.
        direction: "up-south",
        label: "DN",
        treads: treadsFor(flight),
        status: "existing",
      });
    }

    /*
     * Windows: one to each room on the wall it faces, which is
     * what makes the plan agree with the elevations rather than
     * being a separate guess at the same house.
     */
    const front = rooms.find((r) => r.z1 >= iz1 - 0.01 && r.name !== "HALL" && r.name !== "LANDING");
    const back = rooms.find((r) => r.z0 <= iz0 + 0.01 && r.name !== "HALL" && r.name !== "LANDING");
    if (front) {
      openings.push({
        wall: 0,
        atM: (front.x0 + front.x1) / 2 - 0.7,
        widthM: 1.4,
        kind: "window",
        status: "existing",
      });
    }
    if (back) {
      openings.push({
        wall: 2,
        atM: W - (back.x0 + back.x1) / 2 - 0.6,
        widthM: 1.2,
        kind: "window",
        status: "existing",
      });
    }
    // One to the stair hall, on the side wall.
    openings.push({
      wall: 3,
      atM: (iz1 - iz0) * 0.45,
      widthM: 0.9,
      kind: "window",
      status: "existing",
    });

    // Internal doors off the hall into each room.
    rooms
      .filter((r) => r.name !== "HALL" && r.name !== "LANDING")
      .forEach((r, i) => {
        openings.push({
          wall: 4, // the hall partition
          atM: (r.z0 + r.z1) / 2 - iz0 - 0.4,
          widthM: 0.8,
          kind: "door",
          hand: i % 2 === 0 ? "left" : "right",
          swingInto: "right",
          status: "existing",
        });
      });

    out.push({ name, widthM: W, depthM: D, walls, openings, rooms, stairs });
  }

  return out;
}

export type ExtensionSpec = {
  /** Metres projecting beyond the rear wall. */
  depthM: number;
  /** Across the back; defaults to the full width. */
  widthM?: number;
  /** Offset from the west wall when narrower than the house. */
  offsetM?: number;
  /** What the new space is called. */
  name?: string;
  /** Rooflights over the new space. */
  rooflights?: number;
  /** The opening knocked through to the existing house. */
  openingWidthM?: number;
};

/**
 * The same ground floor with a rear extension on it.
 *
 * ── Why this is a transformation, not a second plan ───────────────
 *
 * A proposed plan that is drawn independently of the existing one
 * drifts from it: a window moves, a wall thickness changes, and the
 * two drawings in the same submission disagree about the house as
 * it stands. Deriving it means the only differences are the ones
 * that are actually proposed, and each of those is marked as such.
 *
 * What the derivation produces is what a planning drawing has to
 * distinguish: the rear wall marked for demolition, the new walls
 * marked as new, the structural opening with its steel noted, and
 * the new room with its area.
 */
export function proposedExtension(
  existing: FloorPlan,
  ext: ExtensionSpec,
): FloorPlan {
  const extW = ext.widthM ?? existing.widthM;
  const offset = ext.offsetM ?? 0;
  const t = existing.walls.find((w) => w.external)?.thicknessM ?? 0.3;
  const openW = ext.openingWidthM ?? Math.min(3.0, extW - 0.6);

  const walls: FpWall[] = existing.walls.map((w) => ({ ...w }));
  const openings: FpOpening[] = existing.openings.map((o) => ({ ...o }));
  const rooms: FpRoom[] = existing.rooms.map((r) => ({ ...r }));
  const notes: FloorPlan["notes"] = [...(existing.notes ?? [])];

  /*
   * The rear wall comes down across the width of the opening.
   *
   * Marking the whole wall demolished would be wrong — the piers
   * either side stay and carry the steel — so the existing rear
   * wall is kept and the removal is shown as a structural opening
   * in it, which is what the drawing has to communicate anyway.
   */
  const rearIndex = walls.findIndex((w) => w.external && w.a.z === 0 && w.b.z === 0);
  if (rearIndex >= 0) {
    const centre = offset + extW / 2;
    openings.push({
      wall: rearIndex,
      // Rear wall runs east→west, so distance is measured back.
      atM: existing.widthM - centre - openW / 2,
      widthM: openW,
      kind: "opening",
      status: "proposed",
    });
    notes.push({
      at: { x: centre, z: 0.1 },
      text: `New structural opening ${(openW * 1000).toFixed(0)} wide — steel over, padstones each end`,
      status: "proposed",
    });
  }

  // The new walls: two returns and a new rear wall.
  const z0 = -ext.depthM;
  const mk = (a: Pt2, b: Pt2): FpWall => ({
    a,
    b,
    thicknessM: t,
    external: true,
    status: "proposed",
  });
  walls.push(
    mk({ x: offset, z: 0 }, { x: offset, z: z0 }),
    mk({ x: offset, z: z0 }, { x: offset + extW, z: z0 }),
    mk({ x: offset + extW, z: z0 }, { x: offset + extW, z: 0 }),
  );

  // Glazed doors to the garden, and the new room.
  openings.push({
    wall: walls.length - 2,
    atM: extW / 2 - 1.2,
    widthM: 2.4,
    kind: "bifold",
    status: "proposed",
  });
  /*
   * Named for what it is, not for the room it opens off.
   *
   * Defaulting to the adjoining room's name put two rooms called
   * KITCHEN / DINING on one plan with different areas under them,
   * which reads as a mistake even when the two are knocked
   * through into one space.
   */
  rooms.push({
    name: ext.name ?? "DINING",
    x0: offset + t,
    z0: z0 + t,
    x1: offset + extW - t,
    z1: 0,
    status: "proposed",
  });

  /*
   * Rooflights drawn where they go, and the note pointing at one.
   *
   * Set out across the new roof with the same gap between them as
   * from the walls, which is how they would actually be framed
   * between the rafters, and kept clear of the middle of the room
   * so the note's leader does not cross the room's own label.
   */
  const count = ext.rooflights ?? 2;
  const rooflights: NonNullable<FloorPlan["rooflights"]> = [];
  if (count > 0) {
    const inset = 0.6;
    const span = extW - inset * 2;
    const each = span / (count + (count - 1) * 0.35);
    for (let i = 0; i < count; i += 1) {
      const x = offset + inset + i * each * 1.35;
      rooflights.push({
        x0: x,
        z0: z0 + 0.5,
        x1: x + each,
        z1: z0 + Math.min(1.2, ext.depthM * 0.35) + 0.5,
      });
    }
    notes.push({
      // On the edge of the first rooflight, not in mid-air.
      at: { x: rooflights[0].x1, z: (rooflights[0].z0 + rooflights[0].z1) / 2 },
      text: `${count} no. rooflights over`,
      status: "proposed",
    });
  }

  /*
   * The downpipe note lands on the corner it serves.
   *
   * It was anchored 400 mm in from the corner at an arbitrary
   * depth, so the leader started in the middle of the new room
   * and pointed at nothing. A rainwater pipe goes on the external
   * corner, and that is where the leader starts.
   */
  notes.push({
    at: { x: offset + extW, z: z0 + 0.25 },
    text: "New RWP to soakaway, min. 5 m from building",
    status: "proposed",
  });

  return {
    ...existing,
    name: "PROPOSED GROUND FLOOR PLAN",
    depthM: existing.depthM + ext.depthM,
    walls,
    openings,
    rooms,
    rooflights,
    notes,
  };
}
