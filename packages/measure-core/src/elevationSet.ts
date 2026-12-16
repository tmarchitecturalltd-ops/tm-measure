/**
 * All four elevations of one house, from one description of it.
 *
 * ── Why this exists rather than four calls ────────────────────────
 *
 * buildElevationView draws one face and knows nothing about the
 * others, which is right: it is the thing that makes a view. But a
 * house has one roof, one set of levels and one set of services,
 * and the four views have to agree about them. When each view was
 * given its own numbers the front and the side of the same building
 * came out with ridges at different heights, because each had
 * derived the ridge from its own width.
 *
 * So the facts about the house live here, once, and the four specs
 * are produced from them. Anything that has to be consistent across
 * the set — ridge height, floor levels, which faces are gable ends,
 * where the soil pipe is — is decided in one place.
 *
 * ── What distinguishes the faces ──────────────────────────────────
 *
 * A rear elevation that is the front with the windows moved is
 * wrong in a way a planning officer will notice. The front has the
 * entrance and its canopy; the rear has the garden doors, which in
 * the houses this practice draws are sliding or bifold; the sides
 * have the soil stack and, on a roof whose ridge runs the length of
 * the building, the gable.
 */

import {
  checkElevations,
  type CheckReport,
  type ElevationStyle,
} from "./elevationChecks.ts";
import { commonExtent, dxfToSvg } from "./dxfPreview.ts";
import { buildElevationSheet, type ElevSheetInfo } from "./elevationTitleBlock.ts";
import {
  buildElevationView,
  elevationLayerRows,
  type ElevationSpec,
  type ElevSheetOpening,
} from "./elevationSheet.ts";
import {
  principal,
  project,
  viewDepth,
  viewWidth,
  wingsFor,
  type BuildingMass,
  type MassBlock,
} from "./massing.ts";

export type ElevSetSide = "front" | "rear" | "left" | "right";

export const ELEVATION_SIDES: ElevSetSide[] = ["front", "rear", "left", "right"];

export type HouseElevations = {
  /** Across the front, in metres. */
  widthM: number;
  /** Front to back. */
  depthM: number;
  storeys: number;
  storeyHeightM?: number;
  pitchDeg?: number;
  roof?: "gable" | "hipped" | "mono" | "flat";
  dpcM?: number;
  /** Floor level above the DPC. */
  fflAboveDpcM?: number;
  /** Which way the front faces, for the orientation in each title. */
  frontFaces?: "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
  /** A stack on the ridge. True unless the building has none. */
  chimney?: boolean;
  /** Where it stands along the front, in metres. */
  chimneyAtM?: number;
  materials?: ElevationSpec["materials"];
  /**
   * The building as blocks, when it is not a box.
   *
   * Given, the width and depth above are ignored and taken from
   * the footprint instead -- two descriptions of one building are
   * two things that can disagree, and the shape is the one that
   * knows. An outrigger, a projecting gable, a side extension and
   * a step in a flank are all just blocks.
   */
  blocks?: MassBlock[];
  /**
   * Openings read off a traced plan, per face.
   *
   * Given, they replace the evenly-spaced ones entirely rather
   * than being added to them. Half a façade from a survey and
   * half from a habit is worse than either: it looks measured
   * throughout and is not, and nobody looking at it can tell
   * which windows to believe.
   */
  faceOpenings?: Partial<Record<ElevSetSide, ElevSheetOpening[]>>;
  /**
   * A single-storey rear extension, as the elevations see it.
   *
   * The same figures the plan model takes, because they describe
   * the same building and two descriptions of one extension is
   * how a set of drawings comes to disagree with itself.
   */
  extension?: {
    /** Projecting beyond the rear wall. */
    depthM: number;
    /** Across the back; the full width when not given. */
    widthM?: number;
    /** From the west (left-hand) wall. */
    offsetM?: number;
    /** Top of its wall. Flat-roofed single storey, by default. */
    eavesM?: number;
    roof?: "flat" | "lean-to" | "gable";
  };
};

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
const LONG: Record<string, string> = {
  N: "NORTH",
  NE: "NORTH-EAST",
  E: "EAST",
  SE: "SOUTH-EAST",
  S: "SOUTH",
  SW: "SOUTH-WEST",
  W: "WEST",
  NW: "NORTH-WEST",
};

/** The compass point a given side faces, given where the front looks. */
function orientationFor(side: ElevSetSide, front: string): string {
  const i = COMPASS.indexOf(front as (typeof COMPASS)[number]);
  if (i < 0) return "";
  /*
   * Left and right are the viewer's, standing outside looking at
   * the front. Facing a south-facing front you are looking north,
   * so the side on your left faces west — a quarter turn clockwise
   * from the front, not anticlockwise. Getting this backwards puts
   * the wrong compass point in the title of two of the four
   * drawings, which is the sort of thing an overshadowing
   * objection turns on.
   */
  const turn = side === "front" ? 0 : side === "rear" ? 4 : side === "left" ? 2 : 6;
  return LONG[COMPASS[(i + turn) % 8]];
}

const TITLES: Record<ElevSetSide, string> = {
  front: "FRONT ELEVATION",
  rear: "REAR ELEVATION",
  left: "LEFT SIDE ELEVATION",
  right: "RIGHT SIDE ELEVATION",
};

/**
 * Windows spaced along a face, with a door where the face has one.
 *
 * Openings every three metres is the same rule the importer falls
 * back to when a client's plan does not say, and it is honest about
 * what it is: a façade of the right size with the right number of
 * holes in it, for an architect to move. It is not a survey, and
 * the only thing worse than this would be a blank rectangle.
 */
function faceOpenings(
  side: ElevSetSide,
  widthM: number,
  storeys: number,
  storeyHeightM: number,
  fflM: number,
  eavesM: number,
): ElevSheetOpening[] {
  const out: ElevSheetOpening[] = [];
  const count = Math.max(1, Math.round(widthM / 3));
  const centres = Array.from(
    { length: count },
    (_, i) => (widthM * (i + 0.5)) / count,
  );

  // Front door nearest the middle; garden doors on the rear.
  const doorAt =
    side === "front" || side === "rear"
      ? centres.reduce(
          (best, c, i) =>
            Math.abs(c - widthM / 2) < Math.abs(centres[best] - widthM / 2) ? i : best,
          0,
        )
      : -1;

  /*
   * ── How close a head may come to the eaves ─────────────────────
   *
   * A window head 2100 above its floor is the usual figure, and on
   * the top storey it put the lintel within 65 mm of the gutter —
   * the sash and the roof touching, which is not buildable and
   * reads on the drawing as a mistake. There has to be enough
   * brickwork above the lintel to carry it.
   *
   * 450 mm of wall between the top of the lintel and the underside
   * of the gutter is what the practice leaves: a course or two
   * plus the cavity tray. The head drops to suit rather than the
   * storey height changing, because the floor levels are fixed by
   * the section and the datums are dimensioned off them.
   */
  const lintelMm = 0.07;
  const gutterSoffit = eavesM - 0.265;
  const headCeiling = gutterSoffit - 0.45 - lintelMm;

  for (let f = 0; f < storeys; f += 1) {
    const floor = f * storeyHeightM;
    centres.forEach((c, i) => {
      const isDoor = f === 0 && i === doorAt;
      const w = isDoor ? (side === "rear" ? 2.4 : 0.95) : 1.3;
      if (c - w / 2 < 0.4 || c + w / 2 > widthM - 0.4) return;
      const sillM = isDoor ? floor + fflM : floor + fflM + 0.9;
      const headM = Math.min(floor + fflM + 2.1, headCeiling);
      // A head pushed below its own cill is no opening at all.
      if (headM - sillM < 0.6) return;
      out.push({
        u0: c - w / 2,
        u1: c + w / 2,
        sillM,
        headM,
        kind: isDoor ? (side === "rear" ? "sliding" : "door") : "casement",
        hinge: i % 2 === 0 ? "left" : "right",
      });
    });
  }
  return out;
}

/**
 * The middle of the widest unbroken stretch of wall on a face.
 *
 * Services have to go somewhere a pipe can actually be fixed. The
 * soil stack used to be put at three-quarters of the way along,
 * which on a six-metre face with two windows in it is the middle
 * of the second window — a 110 mm pipe drawn straight down the
 * glass. Picking the widest pier instead costs nothing and is
 * where it would really be run.
 */
function clearestPier(openings: ElevSheetOpening[], widthM: number): number {
  const edges = [0, widthM];
  for (const o of openings) edges.push(o.u0, o.u1);
  const sorted = [...new Set(edges)].sort((a, b) => a - b);

  let best = widthM / 2;
  let widest = 0;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    // Only gaps that are wall, not the inside of an opening.
    if (openings.some((o) => a >= o.u0 - 1e-6 && b <= o.u1 + 1e-6)) continue;
    if (b - a > widest) {
      widest = b - a;
      best = (a + b) / 2;
    }
  }
  return best;
}

/** The four specs, agreeing with each other about the house. */
/**
 * Where the rear extension appears on each of the four faces.
 *
 * ── The part that is easy to get backwards ───────────────────────
 *
 * An extension is one object and each elevation sees a different
 * side of it, so every face needs its own answer and three of them
 * are not the obvious one:
 *
 *   rear   you are looking at its back wall. It runs across the
 *          face at its own width and offset, and it is as tall as
 *          its eaves. This is the view the client pictures.
 *   left   you are looking along it. It occupies the last
 *          `depthM` of the view -- and on the left-hand side the
 *          rear of the house is at the far end, because a face is
 *          drawn as you stand in front of it.
 *   right  the same, mirrored. Getting this wrong puts the
 *          extension on the front of the house, which is exactly
 *          the sort of mistake that looks deliberate.
 *   front  nothing. It is behind the house and hidden by it.
 *
 * A lean-to roof falls away from the house, so on a flank view the
 * high end is the end nearest the house -- which is the front end
 * of that view, not the rear.
 */
function wingFor(
  side: ElevSetSide,
  house: HouseElevations,
  viewWidthM: number,
): NonNullable<ElevationSpec["wings"]> {
  const ext = house.extension;
  if (!ext || ext.depthM <= 0) return [];

  const eaves = ext.eavesM ?? 2.7;
  const roof = ext.roof ?? "flat";
  const width = Math.min(ext.widthM ?? house.widthM, house.widthM);
  const offset = Math.max(0, Math.min(ext.offsetM ?? 0, house.widthM - width));

  if (side === "front") return [];

  if (side === "rear") {
    /* The rear face is drawn looking at the back of the house, so
     * west is on the right of the sheet; the offset is measured
     * from the west wall and has to be mirrored to suit. */
    const u0 = house.widthM - offset - width;
    /*
     * Bifolds across the back, because that is what the room is
     * for. A blank wall where the plans show a 3 m opening is the
     * same disagreement between sheets this whole change is about,
     * only smaller and therefore likelier to be missed.
     *
     * Sized to the opening rather than the wall: a 6 m set of
     * doors is not something anyone specifies, and panels wider
     * than about 900 do not fold.
     */
    const doorW = Math.min(3.6, Math.max(1.8, width - 1.6));
    const centre = u0 + width / 2;
    const head = Math.min(eaves - 0.35, 2.1 + 0.4);
    return [{
      u0,
      u1: u0 + width,
      eavesM: eaves,
      ridgeM: roof === "gable" ? eaves + width / 6 : eaves,
      roof: roof === "gable" ? "gable" : "flat",
      openings: [
        {
          u0: centre - doorW / 2,
          u1: centre + doorW / 2,
          sillM: 0.4,
          headM: head,
          kind: "bifold",
          panels: Math.max(3, Math.round(doorW / 0.9)),
        },
      ],
      label: "PROPOSED EXTENSION",
    }];
  }

  // A flank. The house is `depthM` deep and the extension stands
  // beyond its rear wall.
  const depth = Math.min(ext.depthM, viewWidthM);
  const atRearEnd = side === "left";
  const u0 = atRearEnd ? viewWidthM - depth : 0;
  return [{
    u0,
    u1: u0 + depth,
    eavesM: eaves,
    ridgeM: roof === "lean-to" ? eaves + 0.45 : eaves,
    // Falling away from the house, whichever end the house is.
    roof:
      roof === "lean-to"
        ? atRearEnd
          ? "lean-to-left"
          : "lean-to-right"
        : "flat",
    label: "PROPOSED EXTENSION",
  }];
}

export function elevationSpecs(house: HouseElevations): Record<ElevSetSide, ElevationSpec> {
  /*
   * ── A footprint, when there is one ───────────────────────────
   *
   * The width and depth below describe a box. Where the brief
   * carries blocks they describe the actual building, so they
   * win: an articulated house has no single width, and taking
   * the one in the brief would draw a box the right size around
   * the wrong shape. The rest of this function is unchanged,
   * because what it does -- levels, openings, services, the roof
   * on the principal block -- is the same question either way.
   */
  const mass: BuildingMass | undefined = house.blocks?.length
    ? {
        blocks: house.blocks,
        storeyHeightM: house.storeyHeightM,
        pitchDeg: house.pitchDeg,
        dpcM: house.dpcM,
        fflAboveDpcM: house.fflAboveDpcM,
      }
    : undefined;
  if (mass) {
    house = { ...house, widthM: viewWidth(mass), depthM: viewDepth(mass) };
  }

  const storeyHeightM = house.storeyHeightM ?? 2.5;
  const pitchDeg = house.pitchDeg ?? 35;
  const roof = house.roof ?? "gable";
  const dpcM = house.dpcM ?? 0.25;
  const groundFflM = dpcM + (house.fflAboveDpcM ?? 0.15);
  const eavesM = groundFflM + storeyHeightM * house.storeys;

  /*
   * The ridge runs along the longer axis, so the roof pitches over
   * the shorter one. Worked out once, here, and given to all four.
   */
  const ridgeAlongWidth = house.widthM >= house.depthM;
  const spanM = ridgeAlongWidth ? house.depthM : house.widthM;
  const ridgeM =
    roof === "flat" || roof === "mono"
      ? eavesM
      : eavesM + (spanM / 2) * Math.tan((pitchDeg * Math.PI) / 180);

  const front = house.frontFaces ?? "S";
  const base = {
    dpcM,
    groundFflM,
    firstFflM: house.storeys > 1 ? groundFflM + storeyHeightM : undefined,
    eavesM,
    ridgeM,
    pitchDeg,
    roof,
    spanM,
    materials: house.materials,
  };

  const make = (side: ElevSetSide): ElevationSpec => {
    const isEnd = side === "left" || side === "right";
    const widthM = isEnd ? house.depthM : house.widthM;
    const roofView: "gable-end" | "eaves-side" =
      ridgeAlongWidth === !isEnd ? "eaves-side" : "gable-end";
    const traced = house.faceOpenings?.[side];
    const openings =
      traced && traced.length
        ? traced
        : faceOpenings(
            side,
            widthM,
            house.storeys,
            storeyHeightM,
            groundFflM,
            eavesM,
          );
    // Ground-floor openings are what a pipe has to miss.
    const atGround = openings.filter((o) => o.sillM < groundFflM + storeyHeightM);
    const pier = clearestPier(atGround, widthM);
    return {
      ...base,
      name: TITLES[side],
      orientation: orientationFor(side, front),
      widthM,
      roofView,
      openings,
      /*
       * Gutters run along the eaves sides, so that is where the
       * downpipes are. A gable end gets one at the corner it
       * shares with the eaves run, not a pair of its own.
       */
      /*
       * Set in from the corner rather than on it.
       *
       * At 300 mm the pipe sat on top of the corner's own wall
       * line; 500 leaves daylight between the two so each reads
       * as itself, and is where a bracket can actually be fixed
       * clear of the return.
       */
      rwpAt: roofView === "eaves-side" ? [0.5, widthM - 0.57] : [widthM - 0.57],
      // The stack goes on a side wall, on a pier rather than glass.
      svpAt: side === "left" ? pier : undefined,
      flueAt: side === "front" ? pier : undefined,
      canopy: side === "front",
      /*
       * From the footprint where there is one, and from the
       * extension special case where there is not. The two are
       * not combined: a brief that describes its building as
       * blocks should describe the extension as a block too, and
       * letting both run would draw it twice.
       */
      wings: mass
        ? (() => {
            const seen = project(mass, side, widthM);
            const main = principal(seen);
            return main ? wingsFor(seen, main.id) : [];
          })()
        : wingFor(side, house, widthM),
      /*
       * A stack on the ridge unless told otherwise.
       *
       * This was unconditional, which is right for the older
       * stock and wrong for everything built since the war --
       * and it is the kind of wrong that reads instantly,
       * because a chimney on a house that has none is the first
       * thing the owner sees.
       */
      chimney: house.chimney ?? true,
      ...(house.chimneyAtM != null ? { chimneyAtM: house.chimneyAtM } : {}),
    };
  };

  return {
    front: make("front"),
    rear: make("rear"),
    left: make("left"),
    right: make("right"),
  };
}

/** One side as a complete DXF, layers and all. */
export function elevationDxf(spec: ElevationSpec): string {
  const { rows } = buildElevationView(spec);
  const layers = elevationLayerRows();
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

/**
 * Everything one house produces, generated and then checked.
 *
 * This is what both the dashboard button and the batch command
 * call, so a drawing downloaded by hand and one produced by an
 * overnight run are the same file, and are held to the same
 * standard. The report comes back with the drawings rather than
 * being something a caller has to remember to ask for: nobody
 * reviews these before they are issued, which is the point of
 * generating them, so the checking has to be unavoidable.
 */
export function buildElevationPack(
  house: HouseElevations,
  info: ElevSheetInfo,
  opts: { style?: ElevationStyle } = {},
): {
  sides: Record<ElevSetSide, { spec: ElevationSpec; dxf: string; svg: string }>;
  sheet: { dxf: string; svg: string };
  report: CheckReport;
  style: ElevationStyle;
} {
  /*
   * ── The style is a property of the pack ────────────────────
   *
   * Plain is the default because it is the house style: it is
   * what these drawings look like when they leave the office,
   * and the annotated version is the one you ask for when you
   * need the levels and the chains on it. Setting it here and
   * passing it to every view, the sheet and the checks means
   * one choice reaches all of them — the alternative is four
   * places that can disagree about what was asked for.
   */
  const style = opts.style ?? "plain";
  const plain = style === "plain";

  const base = elevationSpecs(house);
  const specs = {} as Record<ElevSetSide, ElevationSpec>;
  /* The flag rides on the sheet info, which is the one thing
   * already handed to both the views and the title block. */
  const provisional = info.provisional === true;
  for (const side of ELEVATION_SIDES)
    specs[side] = { ...base[side], plain, provisional };

  const dxfs = {} as Record<ElevSetSide, string>;
  for (const side of ELEVATION_SIDES) dxfs[side] = elevationDxf(specs[side]);

  // One scale across the set, so the views can be compared.
  const viewExtent = commonExtent(ELEVATION_SIDES.map((s) => dxfs[s]));

  const sides = {} as Record<ElevSetSide, { spec: ElevationSpec; dxf: string; svg: string }>;
  for (const side of ELEVATION_SIDES) {
    sides[side] = {
      spec: specs[side],
      dxf: dxfs[side],
      svg: dxfToSvg(dxfs[side], {
        // Square bound: the box limits the longest edge, so a
        // landscape one would squeeze a tall drawing.
        width: 1800,
        height: 1800,
        theme: "paper",
        viewExtent,
      }),
    };
  }

  const sheetDxf = buildElevationSheet(
    ELEVATION_SIDES.map((s) => specs[s]),
    info,
  );
  const sheet = {
    dxf: sheetDxf,
    svg: dxfToSvg(sheetDxf, { width: 3600, height: 3600, theme: "paper" }),
  };

  const report = checkElevations(
    ELEVATION_SIDES.map((s) => ({ name: s, dxf: dxfs[s] })),
    { name: "sheet", dxf: sheetDxf },
    { style },
  );

  return { sides, sheet, report, style };
}

/** Every side, ready to preview or download. */
export function elevationSet(
  house: HouseElevations,
): Record<ElevSetSide, { spec: ElevationSpec; dxf: string }> {
  const specs = elevationSpecs(house);
  return {
    front: { spec: specs.front, dxf: elevationDxf(specs.front) },
    rear: { spec: specs.rear, dxf: elevationDxf(specs.rear) },
    left: { spec: specs.left, dxf: elevationDxf(specs.left) },
    right: { spec: specs.right, dxf: elevationDxf(specs.right) },
  };
}

/* ── Outbuildings ───────────────────────────────────────────────── */

export type GarageBrief = {
  /** Overall across the front, in metres. */
  widthM?: number;
  /** How many bays. */
  doors?: number;
  doorHeightM?: number;
  /** Brickwork at each end and between the doors. */
  pierM?: number;
  /** Front to back; only the ridge height depends on it. */
  depthM?: number;
  pitchDeg?: number;
  /** Brickwork over the door heads. */
  overDoorM?: number;
  roof?: "gable" | "hipped";
  detailLevel?: "plain" | "modern" | "detailed";
  /** Segmental heads and planked faces, on the older stock. */
  arched?: boolean;
  boardM?: number;
  name?: string;
  orientation?: string;
};

/**
 * A garage front, from the handful of figures anyone quotes.
 *
 * ── Why this is its own builder ───────────────────────────────────
 *
 * The house generator lays openings out by rule, which is right
 * for a house and useless for a garage: what somebody tells you
 * about a garage is the width, the number of doors and how tall
 * they are, and everything else follows. Charlie's was "9600 wide,
 * three doors, 2250 tall" and nothing else, and that is enough.
 *
 * The door width is what is left after the piers rather than a
 * figure of its own, so the bays always add up to the overall —
 * the arithmetic a drawing is checked on is done once, here.
 */
export function garageFrontElevation(brief: GarageBrief = {}): ElevationSpec {
  const W = brief.widthM ?? 9.6;
  const bays = Math.max(1, brief.doors ?? 3);
  const doorH = brief.doorHeightM ?? 2.25;
  const pier = brief.pierM ?? 0.45;
  const depth = brief.depthM ?? 6.0;
  const pitch = brief.pitchDeg ?? 30;
  /*
   * A garage is a gable until someone says otherwise.
   *
   * This defaulted to hipped, and a hip is correct geometry drawn
   * wrongly often: seen from the front, a hipped roof is two long
   * slopes rising to a short ridge, so every garage came out with
   * a big diagonal across its face. Charlie's was a gable, where
   * that face is a plain rectangle, and the diagonal was the first
   * thing anyone noticed about the drawing.
   *
   * Neither default is right for every garage. Gable is the more
   * common on a domestic detached garage and, more to the point,
   * it is the one whose mistake is visible: a gable drawn as a hip
   * shouts, a hip drawn as a gable merely looks plain. Set
   * `roof: "hipped"` on the brief where it is one.
   */
  const roof = brief.roof ?? "gable";
  const eaves = doorH + (brief.overDoorM ?? 0.3);
  const ridge =
    eaves + (depth / 2) * Math.tan((pitch * Math.PI) / 180);

  /*
   * Piers at both ends and between every pair of doors, so the
   * doors take what is left in equal shares.
   */
  const doorW = (W - pier * (bays + 1)) / bays;
  const openings: ElevSheetOpening[] = [];
  for (let i = 0; i < bays; i += 1) {
    const u0 = pier + i * (doorW + pier);
    openings.push({
      u0,
      u1: u0 + doorW,
      sillM: 0,
      headM: doorH,
      kind: "garage",
      arched: brief.arched ?? true,
      boardM: brief.boardM ?? 0.3,
    });
  }

  return {
    name: brief.name ?? "FRONT ELEVATION",
    orientation: brief.orientation,
    widthM: W,
    spanM: depth,
    // A garage door runs to the slab, so there is no plinth to
    // draw above it and no damp course crossing the openings.
    dpcM: 0,
    groundFflM: 0.05,
    eavesM: eaves,
    ridgeM: ridge,
    pitchDeg: pitch,
    roof,
    roofView: "eaves-side",
    openings,
    detailLevel: brief.detailLevel ?? "plain",
    chimney: false,
    /*
     * The callouts name what is actually there.
     *
     * The defaults are a house's — "white uPVC double-glazed
     * casement windows" — and on the detailed garage that
     * leader pointed at a boarded timber door and said so.
     */
    materials: {
      walls: "Facing brickwork",
      roof: "Plain clay tiles to match",
      windows:
        (brief.arched ?? true)
          ? "Timber boarded garage doors, segmental heads"
          : "Sectional garage doors",
    },
  };
}

/** The bay width a brief works out to, for checking against a tape. */
export function garageBayWidthM(brief: GarageBrief = {}): number {
  const W = brief.widthM ?? 9.6;
  const bays = Math.max(1, brief.doors ?? 3);
  const pier = brief.pierM ?? 0.45;
  return (W - pier * (bays + 1)) / bays;
}
