/**
 * What a photograph can say about a front, and what it cannot.
 *
 * ── Why this type exists ────────────────────────────────────
 *
 * Harry dropped a Rightmove listing in, typed the width, and got
 * a drawing of a different house: three windows a floor, a
 * central door with a porch, a chimney, a deep roof. Mendip Road
 * is a mid-terrace with two wide casements a floor, a door at
 * one end under a flat canopy, and a shallow roof. Every one of
 * those differences came from a default, because the width was
 * the only thing the generator was told.
 *
 * A photograph settles all of them. What it cannot settle is
 * size: there is no scale in a photograph, and no amount of
 * looking recovers one. So the split is deliberate and the whole
 * design rests on it -- the picture gives proportion and
 * character, one typed dimension gives the size, and the two
 * together are enough to draw the building.
 *
 * Everything here is therefore expressed as a FRACTION of the
 * frontage rather than in metres. That is what can honestly be
 * read off a picture: a window centred three tenths of the way
 * along, as wide as a sixth of the front. Multiply by a width
 * somebody measured and it becomes a drawing.
 */

import type { ElevSheetOpening } from "./elevationSheet.ts";
import type { HouseElevations } from "./elevationSet.ts";

export type FacadeOpening = {
  kind: "window" | "door";
  /** Centre, as a fraction of the frontage from the left. */
  atFrac: number;
  /** Width, as a fraction of the frontage. */
  widthFrac: number;
  /** 0 is the ground floor. */
  floor: number;
  /** Panes across and down, for the glazing bars. */
  panes?: { across: number; down: number };
  /**
   * The joinery pattern, where the photograph shows one.
   *
   * This is the part Charlie spends five minutes a door on, and
   * the part a photograph is unambiguous about: a casement with
   * top lights and a half-glazed door are visibly not a plain
   * rectangle. It is drawn as the opening's own geometry, so it
   * survives a plain drawing -- the pattern is the building,
   * not annotation about it.
   */
  style?:
    | "victorian"
    | "six-panel"
    | "half-glazed"
    | "sash-1over1"
    | "sash-2over2"
    | "sash-6over6"
    | "casement-toplight";
};

export type Facade = {
  storeys: number;
  /** Eaves height as a multiple of the frontage. */
  eavesFrac?: number;
  roof: "gable" | "hipped" | "mono" | "flat";
  /** Degrees. A shallow post-war roof is 22-30, Victorian 40-45. */
  pitchDeg?: number;
  chimney: boolean;
  /**
   * Where the stack stands, as a fraction of the frontage.
   *
   * Near 0 or 1 on a terrace or a semi, because it is on the
   * party wall. Around 0.7 on a detached house with an internal
   * breast. Left out, the drawing uses the detached position.
   */
  chimneyAtFrac?: number;
  openings: FacadeOpening[];
  /** Walls, for the note and the hatching. */
  material?: "brick" | "render" | "part-render" | "stone" | "timber";
  /** Whether the building continues past the frame. */
  attached?: "detached" | "semi" | "terrace";
};

/**
 * A facade and one real dimension, as something the generator can draw.
 *
 * Storey height is derived rather than assumed where the photo
 * gives the eaves: a post-war terrace with a 2.3 m floor-to-
 * ceiling and a Victorian villa with 3.0 m are different
 * buildings, and reading one as the other makes the windows sit
 * at the wrong height whatever else is right.
 */
export function facadeToHouse(
  facade: Facade,
  widthM: number,
  depthM?: number,
): HouseElevations & { faceOpenings: { front: ElevSheetOpening[] } } {
  const storeys = Math.max(1, Math.round(facade.storeys));
  const eavesM = facade.eavesFrac ? facade.eavesFrac * widthM : undefined;
  /* Eaves divided by storeys, less the 400 the ground floor sits
   * above the ground, keeps the floors where the photo puts
   * them. Without an eaves reading, the practice's 2.5. */
  const storeyHeightM = eavesM
    ? Math.max(2.1, Math.min(3.4, (eavesM - 0.4) / storeys))
    : 2.5;

  /*
   * u0 and u1, not centre and width.
   *
   * The sheet works in the two edges of an opening along the
   * face, because that is what it draws between. A photograph
   * reads as a centre and a width, which is also what a person
   * says out loud. Converting here keeps the difference in one
   * place instead of at every call site.
   *
   * Sill and head are the exception to reading from the photo:
   * a head is a fixed distance below the ceiling in nearly every
   * house, and a sill is a convention -- 0.9 to a window, 0 to a
   * door. The photo could give them, but the floor level has to
   * be right first, and that comes from the eaves.
   */
  const openings: ElevSheetOpening[] = facade.openings.map((o) => {
    const half = (o.widthFrac * widthM) / 2;
    const floorM = 0.4 + o.floor * storeyHeightM;
    const isDoor = o.kind === "door";
    return {
      u0: o.atFrac * widthM - half,
      u1: o.atFrac * widthM + half,
      sillM: isDoor ? floorM : floorM + 0.9,
      headM: floorM + 2.1,
      kind: isDoor ? "door" : "casement",
      ...(o.style ? { style: o.style } : {}),
      floor: o.floor,
      ...(o.panes ? { panesAcross: o.panes.across, panesDown: o.panes.down } : {}),
    } as ElevSheetOpening;
  });

  return {
    widthM,
    /* Depth is the one thing neither the photo nor the frontage
     * can give. It only sets how far the roof rises, so a
     * sensible proportion is better than refusing to draw --
     * but a measured one replaces it the moment there is one. */
    depthM: depthM ?? Math.max(3, widthM * 0.7),
    storeys,
    storeyHeightM,
    pitchDeg: facade.pitchDeg ?? (facade.roof === "flat" ? 0 : 30),
    roof: facade.roof,
    chimney: facade.chimney,
    ...(facade.chimneyAtFrac != null
      ? { chimneyAtM: facade.chimneyAtFrac * widthM }
      : {}),
    faceOpenings: { front: openings },
  };
}

/**
 * The facade of the house in the Mendip Road listing.
 *
 * Kept as a fixture because it is the case that exposed the
 * gap, and because a photo reader needs something to be checked
 * against. Read off the photograph: mid-terrace, two storeys,
 * two wide casements a floor, the door at the right-hand end
 * under a flat canopy, shallow roof, no stack on this unit.
 */
export const MENDIP_ROAD: Facade = {
  storeys: 2,
  eavesFrac: 0.93,
  roof: "gable",
  pitchDeg: 25,
  /*
   * There is a stack, and it is on the party wall.
   *
   * I took it off after misreading a note. The photograph shows
   * one standing over the joint with the left-hand neighbour --
   * which is where a terrace puts them, shared between the pair,
   * so from this unit's elevation it stands at the edge and not
   * three quarters along the way a detached house's does.
   */
  chimney: true,
  chimneyAtFrac: 0.02,
  material: "brick",
  attached: "terrace",
  /*
   * ── Read off the street photograph ──────────────────────────
   *
   * The subject is the unit between the ivy-covered downpipe and
   * the second front door. Within it: one wide casement and the
   * door at ground, and one casement above -- sitting over the
   * window, NOT over the door. My first reading gave it two
   * windows a floor and put one above the door, which is the
   * neighbour's.
   *
   * That is the mistake a photo reader will keep making, because
   * a terrace repeats and the unit boundaries are the only thing
   * telling you where one house stops. The downpipe and the
   * party-wall joint mark them; the windows do not.
   *
   * Above the doors there is blank brick to the eaves.
   */
  openings: [
    {
      kind: "window",
      atFrac: 0.39,
      widthFrac: 0.37,
      floor: 1,
      panes: { across: 3, down: 1 },
      style: "casement-toplight",
    },
    {
      kind: "window",
      atFrac: 0.39,
      widthFrac: 0.37,
      floor: 0,
      panes: { across: 3, down: 1 },
      style: "casement-toplight",
    },
    { kind: "door", atFrac: 0.8, widthFrac: 0.167, floor: 0, style: "half-glazed" },
  ],
};
