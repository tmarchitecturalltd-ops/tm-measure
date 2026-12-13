export type UnitPreference = "metric" | "imperial";

export type WallSegment = {
  id: string;
  label: string;
  lengthM: string;
  /**
   * Photos attached specifically to this wall. Used so the architect
   * can audit individual features per wall — radiator on Wall 1,
   * chimney breast on Wall 2, etc. Optional for older drafts which
   * carried per-room photos only.
   */
  photos?: RoomPhoto[];
};

export type Opening = {
  id: string;
  widthM: string;
  note: string;
  /**
   * Which wall the opening sits on (0 = first wall, 1 = second, …).
   * Optional so older drafts still parse; defaults to wall 0 if absent.
   */
  wallIndex?: number;
  /**
   * Distance in metres from the wall's start corner to the centre of
   * the opening. Used by FloorPlanEditor to draw the door/window in
   * the right place. Optional — half the wall length if absent.
   */
  positionM?: string;
  /**
   * True when positionM came from dragging the opening along the wall
   * diagram rather than being measured and typed.
   *
   * The two produce identical-looking numbers and mean very different
   * things: one is "about a third of the way along", the other is a
   * tape measurement. Whoever draws from this needs to know which they
   * have, or an eyeballed 1.85 gets built as though it were surveyed.
   */
  positionApprox?: boolean;
  /**
   * A doorway with no door in it.
   *
   * Carried on the door rather than as a third list, because
   * everything about placing it is identical — a wall, a distance
   * along that wall, a width — and only the drawing differs: reveals
   * and a gap, no leaf and no swing arc.
   *
   * RoomPlan reports these separately and the app discarded them, so
   * a cased opening between a kitchen and a diner reached the
   * draughtsman as solid wall. That is the worst direction for this
   * particular error to go in, because a missing opening is
   * invisible on the drawing while a missing door is obvious.
   */
  cased?: boolean;
  /**
   * The sensor reported this opening; nobody typed it.
   *
   * The width limits are a typo-catcher for a person entering a
   * number into a box -- nobody means to type a 4 cm door. They are
   * not facts about buildings. RoomPlan reports what is there,
   * including a 2.38 m opening between two rooms, and that is over
   * the 2 m door maximum: a real measurement failing a rule written
   * for mistyping.
   *
   * The consequence was not a warning. The survey ran the whole-
   * project validator, found the "fault", and dropped out of the
   * guided flow into the all-at-once form to show the customer a
   * red line under a number they had never entered and could not
   * improve. Reported as "the buttons aren't working after scanning
   * the room". The same shape as the wall-length minimum, which was
   * exempted for the same reason.
   */
  fromScan?: boolean;
};

/** Cross-platform photo reference (web: blob URI; native: file/content URI). */
export type RoomPhoto = {
  id: string;
  uri: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
};

/**
 * Cross-platform audio reference (voice memo). Same shape as a
 * RoomPhoto so the upload pipeline can treat them uniformly; the
 * extra `durationMs` lets the architect console show how long
 * each clip is without having to load it.
 */
export type RoomAudio = {
  id: string;
  uri: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  durationMs?: number;
};

/**
 * Rotation applied to a room on the floor plan, in degrees clockwise.
 *
 * This was `0 | 90 | 180 | 270`, and for a room the customer drags
 * around the plan editor by hand that is still the right idea: four
 * orientations let adjacent rooms snap along their walls without
 * sub-degree drift, and nobody wants to fine-tune an angle with a
 * fingertip. The editor still only ever produces those four.
 *
 * A scanned room is not placed by hand. RoomPlan reports the bearing
 * of each room's longest wall, and a LiDAR survey now skips the plan
 * editor entirely -- so the only thing the four-value restriction did
 * there was round a real measurement to the nearest quarter turn on
 * its way to CAD. A room captured at 37 degrees was drawn square. In
 * a terrace where every room is square to every other that is
 * invisible; in the houses that most need surveying -- a bay, a
 * rear addition at an angle, anything on a curved road -- it silently
 * squares off the very thing the customer is paying to have recorded.
 *
 * So: any angle. Cardinal values remain exact special cases in the
 * geometry, which matters because the overwhelming majority of rooms
 * still are 0, and floating-point rotation of a right angle does not
 * always come back as a right angle.
 */
export type RoomRotationDeg = number;

/**
 * Turn a room-local point clockwise about the room's anchor.
 *
 * One implementation, because there were four: roomCornersM,
 * roomOutlineM, localToWorld and roomBoundingBox each had their own
 * switch over the four cardinal angles, all agreeing, and a fifth
 * caller would have had to agree too. Getting one of them wrong puts
 * a fixture through a wall on rotated rooms only, which is the sort
 * of fault that survives a long time.
 *
 * Clockwise on screen, where z runs down the page — so 90 degrees
 * sends (x, z) to (-z, x), matching what the four-way version did.
 *
 * The cardinals are returned exactly rather than through sin and cos.
 * Math.cos(Math.PI / 2) is 6.1e-17, not zero, and almost every room
 * in the app is at 0 or 90: letting that dust in would turn exact
 * wall coordinates into 3.9999999999999996 throughout the DXF, and
 * the mitring maths compares coordinates for equality.
 */
export function rotatePointM(
  p: { x: number; z: number },
  rotationDeg: RoomRotationDeg,
): { x: number; z: number } {
  const deg = ((rotationDeg % 360) + 360) % 360;
  switch (deg) {
    case 0:
      return { x: p.x, z: p.z };
    case 90:
      return { x: -p.z, z: p.x };
    case 180:
      return { x: -p.x, z: -p.z };
    case 270:
      return { x: p.z, z: -p.x };
    default: {
      const r = (deg * Math.PI) / 180;
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      return { x: p.x * cos - p.z * sin, z: p.x * sin + p.z * cos };
    }
  }
}

/**
 * Floor plan placement for a single room, in real-world metres.
 *
 * `positionM` is null while the room is still in the "unplaced" palette.
 * `floor` is integer storey number:
 *   -2, -1  = basement / sub-basement
 *    0      = ground floor
 *    1, 2…  = first floor, second floor, etc.
 * `rotationDeg` rotates the rectangle about its top-left corner.
 */
export type RoomPlacement = {
  positionM: { x: number; z: number } | null;
  rotationDeg: RoomRotationDeg;
  floor: number;
};

/**
 * Room shape. "rectangle" is the default and uses walls[0]/walls[1]
 * as width / length. "l-shape" carves an axis-aligned bite out of one
 * corner — captured with two extra numbers (notchW × notchL).
 * "custom" uses an explicit `floorPolygonM` array of (x, z) points
 * traced by the customer; falls back to rectangle if absent.
 */
/**
 * A flight of stairs within a room.
 *
 * Stairs existed only as a connection *between* rooms, which records
 * that two floors are linked but gives the architect nothing to draw —
 * no width, no direction, no position. A staircase is one of the larger
 * objects in a house and one of the few that genuinely constrains a
 * design, so it was conspicuous by its absence on every plan.
 */
export type RoomStairs = {
  id: string;
  /** Clear width of the flight, in metres (string for form binding). */
  widthM: string;
  /** Which way the flight goes when you walk onto it from this room. */
  direction: "up" | "down";
  /** Wall the flight runs along or rises from. Optional. */
  wallIndex?: number;
  /**
   * Absolute position on the plan, in world metres, when the flight is
   * not against a wall of its own room.
   *
   * Plenty of staircases are not in a room. A stairwell in a hall, a
   * flight in an open landing, a run between two rooms that belongs to
   * neither — all of them exist, and all of them were impossible to
   * record while a flight could only be pinned to a wall of the room
   * it was entered in. When this is set it wins: `wallIndex` and
   * `positionM` are ignored, and the flight is drawn where it is.
   *
   * The flight still hangs off a room in the data, because it has to
   * hang off something, but that room is now only its filing cabinet
   * and not its anchor — moving the room does not move the stairs.
   */
  worldM?: { x: number; z: number };
  /**
   * Which way the run points, in degrees clockwise from +x, for a
   * flight positioned by `worldM`.
   *
   * Frozen at the moment it was dragged clear of its wall, so a
   * staircase that was drawn running north-south does not swing round
   * to east-west the instant it leaves the room.
   */
  headingDeg?: number;
  /** Distance from that wall's start corner to the bottom step. */
  positionM?: string;
  /** See Opening.positionApprox — same distinction, same reason. */
  positionApprox?: boolean;
  /** Number of treads, if the customer counted them. */
  treads?: string;
  /**
   * The flight turns on tapered treads rather than a flat landing.
   *
   * Worth a field of its own rather than a line in the notes, because
   * it changes what can be done with the space underneath and it is
   * the single most common reason a staircase drawn as a straight run
   * turns out not to fit. A homeowner will not use the word "winder",
   * so the question asked is whether the stairs turn a corner.
   */
  winders?: boolean;
  /** Winders, half-landing, spiral, cupboard beneath, and so on. */
  notes?: string;
  /**
   * Photographs of this flight.
   *
   * Kept on the staircase rather than pooled with the room's photos
   * because the drawing is made from them. A staircase is the one
   * item the scan refuses to measure, so every figure about it --
   * the going, the rise, whether the treads taper, what the handrail
   * does, what is underneath -- is read off a picture afterwards.
   * A photograph sitting in a room's general album cannot be found
   * again by whoever is drawing the flight, and will not be missed
   * if it was never taken.
   *
   * Same shape as RoomPhoto so the upload pipeline treats them
   * alike; nothing in the uploader needs to know the difference.
   */
  photos?: RoomPhoto[];
};

export type RoomShape = "rectangle" | "l-shape" | "custom";

/**
 * A fixed thing in a room: sanitaryware, kitchen units, radiators.
 *
 * These were captured nowhere at all. A bathroom arrived as a box with
 * a door and a window, and the only record that it contained a toilet
 * was whichever photograph happened to include one — so their
 * positions reached the drawing as somebody's recollection, if at all.
 * For a bathroom or kitchen the fixture layout is most of the design
 * constraint, which makes it an odd thing to have been leaving out.
 *
 * Position is the fixture's CENTRE in room-local metres, on the same
 * axes as `floorPolygonM`: x rightwards, z downwards from the room's
 * top-left corner. Storing the centre rather than a corner means
 * rotation is about the middle of the object, which is what dragging a
 * rotate handle looks like it should do.
 */
export type FixtureKind =
  | "toilet"
  | "basin"
  | "bath"
  | "shower"
  | "sink"
  | "cooker"
  | "fridge"
  | "radiator"
  | "cupboard";

export type RoomFixture = {
  id: string;
  kind: FixtureKind;
  /** Centre of the fixture, room-local metres. */
  positionM: { x: number; z: number };
  /** Cardinal rotation. Which way it faces. */
  rotationDeg: RoomRotationDeg;
  /**
   * Overrides for the standard size, in metres.
   *
   * Absent means "the usual size for this thing" (see FIXTURE_SIZES_M).
   * Present means the customer measured it and it is not standard —
   * a distinction worth keeping, because a 1.7 m bath assumed and a
   * 1.7 m bath measured are different facts to the person drawing it.
   */
  widthM?: string;
  depthM?: string;
  notes?: string;
};

/**
 * Real-world footprints in metres, width x depth, facing "up" at
 * rotation 0 — that is, the side you approach is the +z side.
 *
 * These are ordinary UK domestic sizes. They exist so a fixture drawn
 * on the plan is to scale rather than an icon of arbitrary size: a
 * plan where the bath is the same size as the toilet tells the
 * customer nothing about whether the layout works.
 */
export const FIXTURE_SIZES_M: Record<
  FixtureKind,
  { widthM: number; depthM: number; label: string }
> = {
  toilet: { widthM: 0.4, depthM: 0.7, label: "Toilet" },
  basin: { widthM: 0.55, depthM: 0.42, label: "Basin" },
  bath: { widthM: 1.7, depthM: 0.7, label: "Bath" },
  shower: { widthM: 0.9, depthM: 0.9, label: "Shower" },
  sink: { widthM: 0.6, depthM: 0.6, label: "Sink" },
  cooker: { widthM: 0.6, depthM: 0.6, label: "Cooker" },
  fridge: { widthM: 0.6, depthM: 0.65, label: "Fridge" },
  radiator: { widthM: 1.0, depthM: 0.1, label: "Radiator" },
  cupboard: { widthM: 0.6, depthM: 0.6, label: "Cupboard" },
};

/**
 * The footprint of a fixture as placed, in room-local metres.
 *
 * Returns the axis-aligned box after rotation, which for cardinal
 * rotations just means swapping width and depth at 90 and 270. Kept
 * here rather than in the editor so the plan, the DXF and any future
 * consumer agree on how big the thing is — three components each doing
 * their own version of this is how a bath ends up a different size in
 * the drawing than it was on screen.
 */
export function fixtureFootprintM(f: RoomFixture): {
  widthM: number;
  depthM: number;
} {
  const std = FIXTURE_SIZES_M[f.kind];
  const w = Number.parseFloat(f.widthM ?? "");
  const d = Number.parseFloat(f.depthM ?? "");
  const widthM = Number.isFinite(w) && w > 0 ? w : std.widthM;
  const depthM = Number.isFinite(d) && d > 0 ? d : std.depthM;
  const turned = f.rotationDeg === 90 || f.rotationDeg === 270;
  return turned
    ? { widthM: depthM, depthM: widthM }
    : { widthM, depthM };
}

export type RoomDraft = {
  id: string;
  name: string;
  walls: WallSegment[];
  ceilingHeightM: string;
  doors: Opening[];
  windows: Opening[];
  irregularNotes: string;
  notes: string;
  photos: RoomPhoto[];
  /**
   * Floor plan placement. Optional so older drafts (and drafts from the
   * Expo client that hasn't learned this field yet) still parse. When
   * absent, the UI treats the room as unplaced on the ground floor.
   */
  placement?: RoomPlacement;
  /** Shape preset; absent → "rectangle". */
  shape?: RoomShape;
  /** L-shape notch dimensions in metres (string for form binding). */
  notchWidthM?: string;
  notchLengthM?: string;
  /** Custom polygon — array of (x, z) metre points anti-clockwise. */
  floorPolygonM?: { x: number; z: number }[];
  /** Voice memos captured for this room. Optional; defaults to none. */
  voiceMemos?: RoomAudio[];
  /** Stairs within this room. Absent on rooms without any. */
  stairs?: RoomStairs[];
  /** Toilets, baths, kitchen units and so on. Absent on rooms without. */
  fixtures?: RoomFixture[];
  /**
   * True when these dimensions came from a scan rather than being typed.
   *
   * Drives whether the measurement fields start collapsed — there is
   * nothing for the customer to fill in on a scanned room — and tells
   * the architect that the numbers were produced by the sensor. Both
   * matter: a scanned 3.47 and a typed 3.47 were arrived at very
   * differently.
   */
  measuredByScan?: boolean;
  /**
   * How many corners the sensor reported for this room, before any of
   * our own judgement was applied.
   *
   * Diagnostic only, and it earns its place. "Still coming back
   * square" is the same symptom whether the plugin sent no outline,
   * sent a four-corner one, or sent one we rejected as unusable -- and
   * three rounds of guessing which cost the best part of a day.
   * Recording the raw count lets the app say which stage lost it.
   */
  scanCornerCount?: number;
  /**
   * Customer's assertion that every corner in this room is a right
   * angle. Optional; absent means "not stated", which is different from
   * "no" — we should not infer squareness from silence.
   *
   * When set, opposite walls in a four-wall room must match, so the app
   * can flag a mistyped length that would otherwise reach the architect
   * as a genuinely out-of-square room and be drawn that way.
   */
  cornersSquare?: boolean;
};

/**
 * Optional exterior + proposal pack — captured on a dedicated step
 * after the rooms. Each side of the house has its own photo slot so
 * the architect can visualise the building envelope; the proposal
 * block lets the customer paste a short brief plus optional sketches.
 */
/**
 * Four elevations, plus two anchors that are not sides of the house at
 * all.
 *
 * "Take a photo of the outside" gets you four pictures of walls. What
 * it does not get you is the boiler, the consumer unit, or the state
 * of the guttering — and those decide whether a job is quotable from
 * the desk or needs a second visit. A customer will never think to
 * photograph a consumer unit unasked; asked directly, it costs them
 * one tap.
 *
 * They live in the same record as the elevations because everything
 * downstream — state, draft, submission payload, media counter — keys
 * off it generically, so a new anchor is one string here and one
 * screen in GuidedExtrasFlow. Both are skippable like the rest.
 */
export type ExteriorSide =
  | "front"
  | "back"
  | "left"
  | "right"
  | "services";

export type ExteriorPhotos = {
  /** Photos keyed by side. Each side may have 0..N photos. */
  bySide: Record<ExteriorSide, RoomPhoto[]>;
};

export type ProposalDraft = {
  /** Plain-text description of what the customer wants. */
  description: string;
  /** Free-form sketches / inspiration photos. */
  sketches: RoomPhoto[];
};

export type ProjectDraft = {
  customerName: string;
  email: string;
  projectName: string;
  unit: UnitPreference;
  rooms: RoomDraft[];
  exterior?: ExteriorPhotos;
  proposal?: ProposalDraft;
};
