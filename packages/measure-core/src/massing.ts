/**
 * A building as blocks, and what each face sees of them.
 *
 * ── Why a rectangle was never going to be enough ──────────────────
 *
 * Everything the elevations drew came from four numbers: width,
 * depth, storeys, roof. That describes a box, and the houses this
 * practice works on are not boxes. A Victorian semi has a
 * two-storey outrigger down one side of the garden. A 1930s house
 * has a gabled bay breaking the front plane. A side extension sets
 * back from the front wall and drops its ridge below the main one.
 * Every one of those is a second rectangle at a different height,
 * and the single-rectangle model could not hold the idea at all --
 * which is why the Alex Lumley reference could not be drawn, and
 * why the rear extension had to be bolted on as a special case
 * called `wing` rather than being an ordinary part of the
 * building.
 *
 * ── Blocks, not walls ─────────────────────────────────────────────
 *
 * The temptation is a general solid modeller. That is the wrong
 * size of tool: it would take a month, and the forms this office
 * actually draws are rectangles in plan, each with a wall height
 * and a roof over it. An L is two rectangles. A T is three. A bay
 * is a small one in front. A set-back flank is one rectangle
 * ending where the next begins.
 *
 * So a building is a list of blocks in plan, and an elevation is
 * what you see of them from one side. That is a projection problem
 * with an exact answer, not a modelling problem with an opinion.
 *
 * ── The coordinate system, stated once ────────────────────────────
 *
 * Looking down on the plan with the front of the house at the
 * bottom of the page:
 *
 *   x  runs left to right across the front, 0 at the west corner
 *   z  runs away from the viewer, 0 at the front wall
 *
 * So the front elevation looks along +z, the rear along -z, and
 * the flanks along ±x. Every mirroring question in this file comes
 * back to that paragraph, and every mistake I have made in it came
 * from not writing it down.
 */

import type { ElevationSpec } from "./elevationSheet.ts";

export type MassRoof = "gable" | "hipped" | "flat" | "lean-to";

export type MassBlock = {
  /** For reporting which block a problem is in. */
  id: string;
  /** Footprint, metres, in the system described above. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  storeys: number;
  /** Top of the wall. Derived from storeys when absent. */
  eavesM?: number;
  roof?: MassRoof;
  /**
   * Which way the ridge runs: along x, or along z.
   *
   * Left alone it follows the longer side, which is what a roof
   * does, and is the rule the single-rectangle version used.
   */
  ridgeAxis?: "x" | "z";
  /** EXISTING, PROPOSED … shown on the elevation. */
  label?: string;
};

export type BuildingMass = {
  blocks: MassBlock[];
  storeyHeightM?: number;
  pitchDeg?: number;
  dpcM?: number;
  fflAboveDpcM?: number;
};

export type MassSide = "front" | "rear" | "left" | "right";

/** One block as one face sees it: a span across the view, and heights. */
export type Projected = {
  id: string;
  /** Across the face, metres from the left-hand edge of the view. */
  u0: number;
  u1: number;
  eavesM: number;
  ridgeM: number;
  roof: MassRoof;
  /**
   * How far away it is. Lower is nearer the viewer, so a drawing
   * puts it on top.
   */
  depthM: number;
  label?: string;
};

function eavesOf(b: MassBlock, storeyHeightM: number, fflM: number): number {
  return b.eavesM ?? fflM + storeyHeightM * Math.max(1, b.storeys);
}

/**
 * The ridge of a block, given how its roof runs.
 *
 * A pitched roof rises over the span it crosses, which is the
 * dimension perpendicular to the ridge -- so a roof whose ridge
 * runs along x spans z, and vice versa. Getting this backwards on
 * a long narrow outrigger produces a ridge several metres too
 * high, which looks like a tower.
 */
export function ridgeOf(
  b: MassBlock,
  eaves: number,
  pitchDeg: number,
): number {
  const roof = b.roof ?? "gable";
  if (roof === "flat") return eaves;
  const w = Math.abs(b.x1 - b.x0);
  const d = Math.abs(b.z1 - b.z0);
  const axis = b.ridgeAxis ?? (w >= d ? "x" : "z");
  const span = axis === "x" ? d : w;
  if (roof === "lean-to") return eaves + span * Math.tan((pitchDeg * Math.PI) / 180) * 0.5;
  return eaves + (span / 2) * Math.tan((pitchDeg * Math.PI) / 180);
}

/**
 * Every block as one face sees it, nearest last.
 *
 * ── The mirroring, which is the whole difficulty ─────────────────
 *
 * An elevation is drawn as you stand in front of that face, so the
 * axis across the view is not always the plan axis running the
 * same way:
 *
 *   front  you look along +z. x runs left to right, as in plan.
 *   rear   you look along -z. x runs right to left, so a block at
 *          the west end of the plan is at the right-hand end of
 *          the sheet. This is the one everybody gets wrong.
 *   left   you look along +x at the west flank. z runs right to
 *          left: the front of the house is on the right.
 *   right  you look along -x. z runs left to right.
 *
 * "Nearest last" is how a line drawing handles solidity: there is
 * no depth buffer, so the thing in front is the thing drawn after.
 */
export function project(
  mass: BuildingMass,
  side: MassSide,
  viewWidthM: number,
): Projected[] {
  const storeyHeightM = mass.storeyHeightM ?? 2.5;
  const pitchDeg = mass.pitchDeg ?? 35;
  const dpcM = mass.dpcM ?? 0.25;
  const fflM = dpcM + (mass.fflAboveDpcM ?? 0.15);

  const out: Projected[] = [];
  for (const b of mass.blocks) {
    const x0 = Math.min(b.x0, b.x1);
    const x1 = Math.max(b.x0, b.x1);
    const z0 = Math.min(b.z0, b.z1);
    const z1 = Math.max(b.z0, b.z1);

    let u0: number;
    let u1: number;
    let depth: number;
    if (side === "front") {
      u0 = x0;
      u1 = x1;
      depth = z0;
    } else if (side === "rear") {
      u0 = viewWidthM - x1;
      u1 = viewWidthM - x0;
      // Distance from the back wall of the whole building.
      depth = viewDepth(mass) - z1;
    } else if (side === "left") {
      u0 = viewWidthM - z1;
      u1 = viewWidthM - z0;
      depth = x0;
    } else {
      u0 = z0;
      u1 = z1;
      depth = viewWidth(mass) - x1;
    }

    const eaves = eavesOf(b, storeyHeightM, fflM);
    out.push({
      id: b.id,
      u0,
      u1,
      eavesM: eaves,
      ridgeM: ridgeOf(b, eaves, pitchDeg),
      roof: b.roof ?? "gable",
      depthM: depth,
      label: b.label,
    });
  }

  // Furthest first, so the nearest is drawn over it.
  return out.sort((a, b) => b.depthM - a.depthM);
}

/** Across the front: the whole building's extent in x. */
export function viewWidth(mass: BuildingMass): number {
  if (!mass.blocks.length) return 0;
  return (
    Math.max(...mass.blocks.map((b) => Math.max(b.x0, b.x1))) -
    Math.min(...mass.blocks.map((b) => Math.min(b.x0, b.x1)))
  );
}

/** Front to back. */
export function viewDepth(mass: BuildingMass): number {
  if (!mass.blocks.length) return 0;
  return (
    Math.max(...mass.blocks.map((b) => Math.max(b.z0, b.z1))) -
    Math.min(...mass.blocks.map((b) => Math.min(b.z0, b.z1)))
  );
}

/**
 * The block a face is mostly looking at.
 *
 * The elevation still has a main building -- the thing the
 * openings, the datums and the dimension chain belong to -- and
 * the rest are wings drawn over it. The tallest block on the face
 * is the right answer and not the nearest one: a porch is in front
 * of a house and the house is still what you are drawing.
 */
export function principal(seen: Projected[]): Projected | undefined {
  let best: Projected | undefined;
  for (const p of seen) {
    if (!best) {
      best = p;
      continue;
    }
    if (p.ridgeM > best.ridgeM + 1e-6) best = p;
    else if (
      Math.abs(p.ridgeM - best.ridgeM) < 1e-6 &&
      p.u1 - p.u0 > best.u1 - best.u0
    ) {
      best = p;
    }
  }
  return best;
}

/**
 * The wings a face shows: everything that is not the principal.
 *
 * A block taller than the principal cannot happen by definition,
 * so every wing is lower, which is what lets them be drawn over
 * the main block without hiding its roof.
 */
export function wingsFor(
  seen: Projected[],
  principalId: string,
): NonNullable<ElevationSpec["wings"]> {
  return seen
    .filter((p) => p.id !== principalId)
    .map((p) => ({
      u0: p.u0,
      u1: p.u1,
      eavesM: p.eavesM,
      ridgeM: p.ridgeM,
      roof:
        p.roof === "flat"
          ? ("flat" as const)
          : p.roof === "lean-to"
            ? ("lean-to-left" as const)
            : ("gable" as const),
      label: p.label,
    }));
}

/**
 * The commonest real form in this practice's work, as blocks.
 *
 * A main range across the front and a rear outrigger down one
 * side: half the terraces and semis in south London. Written as a
 * helper because getting an L the wrong way round is a drawing
 * nobody notices is wrong until it is on site.
 */
export function withOutrigger(
  main: { widthM: number; depthM: number; storeys: number },
  outrigger: {
    widthM: number;
    depthM: number;
    storeys?: number;
    /** Which flank it runs down. */
    side?: "left" | "right";
    roof?: MassRoof;
  },
): MassBlock[] {
  const onLeft = (outrigger.side ?? "left") === "left";
  const x0 = onLeft ? 0 : main.widthM - outrigger.widthM;
  return [
    {
      id: "main",
      x0: 0,
      z0: 0,
      x1: main.widthM,
      z1: main.depthM,
      storeys: main.storeys,
      roof: "gable",
    },
    {
      id: "outrigger",
      x0,
      z0: main.depthM,
      x1: x0 + outrigger.widthM,
      z1: main.depthM + outrigger.depthM,
      storeys: outrigger.storeys ?? main.storeys,
      roof: outrigger.roof ?? "gable",
      // Along its own length, which is how an outrigger is roofed.
      ridgeAxis: "z",
    },
  ];
}

/**
 * A gabled bay breaking the front plane.
 *
 * What makes a 1930s front elevation read as a house rather than
 * a shed: a projecting block with its own gable, meeting the main
 * roof in a valley. The valley is not drawn -- in elevation it is
 * behind the gable you are looking at -- which is why this is a
 * block and not a roof problem.
 */
export function withFrontGable(
  main: { widthM: number; depthM: number; storeys: number },
  bay: {
    widthM: number;
    /** How far it stands proud of the front wall. */
    projectionM: number;
    /** From the west corner. */
    offsetM?: number;
    storeys?: number;
  },
): MassBlock[] {
  const offset = bay.offsetM ?? 0.6;
  return [
    {
      id: "main",
      x0: 0,
      z0: 0,
      x1: main.widthM,
      z1: main.depthM,
      storeys: main.storeys,
      roof: "gable",
    },
    {
      id: "front-gable",
      x0: offset,
      // In front of the front wall, so z is negative.
      z0: -bay.projectionM,
      x1: offset + bay.widthM,
      z1: 0,
      storeys: bay.storeys ?? main.storeys,
      roof: "gable",
      // Gable facing the street, so the ridge runs into the house.
      ridgeAxis: "z",
    },
  ];
}

/**
 * A full-height wing on a flank, set back from the front wall.
 *
 * What a "side extension" enquiry usually means. The set-back is
 * the point and not a detail: an extension flush with the front
 * wall reads as a wider house, which is the thing most authorities'
 * design guidance asks you not to do, and the reason the ridge
 * drops too.
 */
export function withSideExtension(
  main: { widthM: number; depthM: number; storeys: number },
  ext: {
    widthM: number;
    /** Behind the front wall. */
    setBackM?: number;
    depthM?: number;
    storeys?: number;
    side?: "left" | "right";
    /**
     * Top of its wall, where it is not simply its own storeys.
     *
     * Given outright rather than as a drop from the main eaves,
     * because this file does not know the storey height -- the
     * projection does, and a figure derived in two places is a
     * figure that will disagree with itself.
     */
    eavesM?: number;
  },
): MassBlock[] {
  const onLeft = (ext.side ?? "right") === "left";
  const setBack = ext.setBackM ?? 1;
  const depth = ext.depthM ?? main.depthM - setBack;
  const x0 = onLeft ? -ext.widthM : main.widthM;
  return [
    {
      id: "main",
      x0: 0,
      z0: 0,
      x1: main.widthM,
      z1: main.depthM,
      storeys: main.storeys,
      roof: "gable",
    },
    {
      id: "side-extension",
      x0,
      z0: setBack,
      x1: x0 + ext.widthM,
      z1: setBack + depth,
      storeys: ext.storeys ?? main.storeys,
      eavesM: ext.eavesM,
      roof: "gable",
      /*
       * Set explicitly rather than left to the longer-side rule.
       * A wing narrower than it is deep would be roofed along its
       * length and finish with a ridge taller than the house it is
       * attached to -- the opposite of what a side extension is
       * supposed to do, and the reason authorities ask for the
       * ridge to drop.
       */
      ridgeAxis: "x",
      label: "PROPOSED",
    },
  ];
}
