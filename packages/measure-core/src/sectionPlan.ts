/**
 * A section through the new work, and the joists over it.
 *
 * Charlie's feedback on the first drawings was that they were very
 * basic: "need joist layout and section too". He is right, and the
 * reason is worth stating — a plan says where the walls go, and a
 * section says how the thing is actually built. Building Control
 * reads the section. A builder prices off the section. Without one
 * the drawing is a picture of a shape.
 *
 * What is drawn here follows his own sheets: the Richmond section
 * (warm roof, insulated plasterboard, DPM over DPC, 200 hardcore,
 * foundation depth dimensioned) and the Wimbledon joist layout
 * (joists at 400 centres, C16 spec block, strapping notes, steel
 * callouts in UB/UC format).
 *
 * ── What is drawn and what is assumed ─────────────────────────────
 *
 * Depth and height come from the brief, so they are decisions
 * already tested against the permitted-development rules. Everything
 * vertical below ground is an assumption until somebody digs a trial
 * pit, and every line of it says so on the drawing. A foundation
 * depth printed without that caveat is the kind of thing that gets
 * built.
 */

import type { Pt } from "./splitRooms.ts";

export type SectionBuildUp = {
  /** Millimetres, ground level to top of the new floor finish. */
  floorFinishMm: number;
  screedMm: number;
  floorInsulationMm: number;
  slabMm: number;
  hardcoreMm: number;
  /** Assumed until a trial pit says otherwise. */
  foundationDepthMm: number;
  foundationWidthMm: number;
  wallThicknessMm: number;
  cavityMm: number;
  roofInsulationMm: number;
  /** Depth of the roof joist, mm. */
  roofJoistMm: number;
  /** Height of the damp proof course above finished ground level. */
  dpcAboveGroundMm: number;
};

/**
 * The build-up Charlie's drawings use, as the starting point.
 *
 * These are his numbers from the Richmond and Wimbledon sheets, not
 * invented defaults: 150 Celotex over the joists, 37.5 insulated
 * plasterboard inside, 100 concrete slab on 200 hardcore, 1000 deep
 * foundation 650 wide. Every one is editable on the form.
 */
export const DEFAULT_BUILD_UP: SectionBuildUp = {
  floorFinishMm: 20,
  screedMm: 75,
  floorInsulationMm: 100,
  slabMm: 100,
  hardcoreMm: 200,
  foundationDepthMm: 1000,
  foundationWidthMm: 650,
  wallThicknessMm: 300,
  cavityMm: 100,
  roofInsulationMm: 150,
  roofJoistMm: 220,
  /*
   * 250, not 150.
   *
   * 150 is the Approved Document minimum. The practice works to 250
   * on every job it has not been told otherwise about, which is the
   * number that should appear on a drawing leaving this office.
   */
  dpcAboveGroundMm: 250,
};

export type SectionLine = { a: Pt; b: Pt; layer: "existing" | "new" | "ground" };
export type SectionNote = { at: Pt; text: string; leaderTo?: Pt };

export type DrawnSection = {
  lines: SectionLine[];
  /** Bands to draw the insulation symbol in, in metres. */
  insulation?: { x0: number; y0: number; x1: number; y1: number }[];
  notes: SectionNote[];
  dims: { a: Pt; b: Pt; text: string; vertical: boolean }[];
  /** Metres, for laying the section out on a sheet. */
  widthM: number;
  heightM: number;
};

/**
 * A section cut through the extension, looking along it.
 *
 * Drawn in metres with y up; the DXF writer flips it like everything
 * else. x runs from the existing house outward to the new rear wall.
 */
export function buildSection(
  depthM: number,
  heightM: number,
  eavesM: number,
  roof: "flat" | "flat-lantern" | "mono-pitch" | "gable" | "hipped",
  build: SectionBuildUp = DEFAULT_BUILD_UP,
): DrawnSection {
  const mm = (v: number) => v / 1000;
  const lines: SectionLine[] = [];
  const notes: SectionNote[] = [];
  const dims: DrawnSection["dims"] = [];
  const insulation: NonNullable<DrawnSection["insulation"]> = [];

  const wall = mm(build.wallThicknessMm);
  const x0 = 0; // face of the existing house
  const x1 = depthM; // outer face of the new rear wall
  const ground = 0;
  const ffl = mm(
    build.hardcoreMm + build.slabMm + build.floorInsulationMm + build.screedMm,
  );

  const add = (a: Pt, b: Pt, layer: SectionLine["layer"] = "new") =>
    lines.push({ a, b, layer });

  // Ground line, running past the building both sides.
  add({ x: x0 - 1.2, z: ground }, { x: x1 + 1.2, z: ground }, "ground");

  // Existing house, cut: wall going up off the left of the section.
  add({ x: x0 - wall, z: ground - mm(build.foundationDepthMm) }, { x: x0 - wall, z: heightM + 1.6 }, "existing");
  add({ x: x0, z: ground - mm(build.foundationDepthMm) }, { x: x0, z: heightM + 1.6 }, "existing");

  // New rear wall, foundation to eaves.
  const found = ground - mm(build.foundationDepthMm);
  add({ x: x1 - wall, z: found }, { x: x1 - wall, z: eavesM });
  add({ x: x1, z: found }, { x: x1, z: eavesM });

  // Foundation, as a rectangle wider than the wall.
  const fw = mm(build.foundationWidthMm);
  const fx = x1 - wall / 2;
  add({ x: fx - fw / 2, z: found }, { x: fx + fw / 2, z: found });
  add({ x: fx - fw / 2, z: found }, { x: fx - fw / 2, z: found + 0.3 });
  add({ x: fx + fw / 2, z: found }, { x: fx + fw / 2, z: found + 0.3 });
  dims.push({
    a: { x: fx + fw / 2 + 0.2, z: found },
    b: { x: fx + fw / 2 + 0.2, z: ground },
    text: String(build.foundationDepthMm),
    vertical: true,
  });
  dims.push({
    a: { x: fx - fw / 2, z: found - 0.35 },
    b: { x: fx + fw / 2, z: found - 0.35 },
    text: String(build.foundationWidthMm),
    vertical: false,
  });

  /*
   * The damp proof course, drawn and dimensioned.
   *
   * It is a line on a section and a line on an elevation, and its
   * height above ground is one of the few figures Building Control
   * checks by eye on site.
   */
  const dpc = mm(build.dpcAboveGroundMm);
  add({ x: x1 - wall - 0.15, z: dpc }, { x: x1 + 0.15, z: dpc });
  notes.push({
    at: { x: x1 + 0.3, z: dpc },
    text: `DPC ${build.dpcAboveGroundMm} above finished ground level, lapped with the DPM`,
    leaderTo: { x: x1 - wall / 2, z: dpc },
  });
  dims.push({
    a: { x: x1 + 0.5, z: ground },
    b: { x: x1 + 0.5, z: dpc },
    text: String(build.dpcAboveGroundMm),
    vertical: true,
  });

  // Floor build-up, bottom to top.
  let y = ground - mm(build.hardcoreMm);
  const layerLines: [number, string][] = [
    [build.hardcoreMm, `${build.hardcoreMm} selected hardcore, 25 sand blinding`],
    [build.slabMm, `${build.slabMm} concrete slab`],
    [build.floorInsulationMm, `${build.floorInsulationMm} floor insulation, DPM tucked over DPC`],
    [build.screedMm, `${build.screedMm} screed`],
    [build.floorFinishMm, "Floor finish"],
  ];
  for (const [thickMm, text] of layerLines) {
    add({ x: x0, z: y }, { x: x1 - wall, z: y });
    if (/insulation/i.test(text)) {
      insulation.push({ x0, y0: y, x1: x1 - wall, y1: y + mm(thickMm) });
    }
    notes.push({
      at: { x: x1 - wall + 0.25, z: y + mm(thickMm) / 2 },
      text,
      leaderTo: { x: (x0 + x1 - wall) / 2, z: y + mm(thickMm) / 2 },
    });
    y += mm(thickMm);
  }
  add({ x: x0, z: ffl }, { x: x1 - wall, z: ffl });
  notes.push({ at: { x: x0 + 0.15, z: ffl + 0.12 }, text: "FFL 0.00" });

  // Roof. Flat means flat; a pitch is a stated angle, not a guess
  // dressed up as a measurement.
  const flat = roof === "flat" || roof === "flat-lantern";
  const roofTop = flat ? heightM : eavesM;
  add({ x: x0, z: roofTop }, { x: x1, z: roofTop });
  add({ x: x0, z: roofTop - mm(build.roofJoistMm) }, { x: x1 - wall, z: roofTop - mm(build.roofJoistMm) });
  notes.push({
    at: { x: x1 + 0.25, z: roofTop },
    text: `Warm roof: ${build.roofInsulationMm} insulation over ${build.roofJoistMm} joists`,
    leaderTo: { x: (x0 + x1) / 2, z: roofTop },
  });
  if (!flat) {
    const ridge = { x: (x0 + x1) / 2, z: heightM };
    add({ x: x0, z: eavesM }, ridge);
    add(ridge, { x: x1, z: eavesM });
    notes.push({
      at: { x: ridge.x, z: heightM + 0.2 },
      text: "Roof pitch assumed 35\u00b0 — confirm on survey",
    });
  }

  notes.push({
    at: { x: x0, z: found - 0.8 },
    text:
      "Foundation depth and width assumed. To be confirmed by trial pit " +
      "and the engineer's design. Depth to suit ground conditions, trees " +
      "and drains.",
  });
  notes.push({
    at: { x: x0, z: found - 1.1 },
    text: `Cavity wall ${build.wallThicknessMm} overall with ${build.cavityMm} cavity, insulated; DPC ${build.dpcAboveGroundMm} mm above finished ground level.`,
  });

  dims.push({
    a: { x: x0, z: heightM + 0.5 },
    b: { x: x1, z: heightM + 0.5 },
    text: (depthM * 1000).toFixed(0),
    vertical: false,
  });
  dims.push({
    a: { x: x1 + 1.0, z: ground },
    b: { x: x1 + 1.0, z: heightM },
    text: (heightM * 1000).toFixed(0),
    vertical: true,
  });

  // Warm roof: the insulation sits over the joists.
  insulation.push({
    x0,
    y0: roofTop - mm(build.roofInsulationMm),
    x1: x1 - wall,
    y1: roofTop,
  });

  return {
    lines,
    insulation,
    notes,
    dims,
    widthM: depthM + 2.4,
    heightM: heightM + mm(build.foundationDepthMm) + 1.6,
  };
}

export type JoistLayout = {
  /** Each joist, as a line across the opening. */
  joists: { a: Pt; b: Pt }[];
  spacingMm: number;
  depthMm: number;
  widthMm: number;
  grade: string;
  clearSpanM: number;
  notes: string[];
};

/**
 * Joists over the new work, at centres, with the spec block.
 *
 * The depth follows the rule of thumb Charlie's sheets bear out --
 * span in millimetres over about 19, rounded up to a stock depth --
 * and is marked for confirmation, because a joist is a structural
 * member and this is a drawing office, not a calculation.
 */
export function buildJoistLayout(
  spanM: number,
  widthM: number,
  opts: { spacingMm?: number; grade?: string } = {},
): JoistLayout {
  const spacingMm = opts.spacingMm ?? 400;
  const grade = opts.grade ?? "C16";

  const stock = [145, 170, 195, 220, 245];
  const wanted = (spanM * 1000) / 19;
  const depthMm = stock.find((d) => d >= wanted) ?? 245;

  const joists: { a: Pt; b: Pt }[] = [];
  const step = spacingMm / 1000;
  // Half a spacing in from each end, which is where a layout starts
  // rather than hard against the wall.
  for (let x = step / 2; x <= widthM - step / 4; x += step) {
    joists.push({ a: { x, z: 0 }, b: { x, z: spanM } });
  }

  return {
    joists,
    spacingMm,
    depthMm,
    widthMm: 47,
    grade,
    clearSpanM: Number(spanM.toFixed(2)),
    notes: [
      `${grade} joists ${47} x ${depthMm} at ${spacingMm} centres. Clear span ${spanM.toFixed(2)} m. Depth indicative — confirm against the structural calculations.`,
      "Joists to be strapped to the walls with 30 x 5 galvanised straps at 2 m centres, turned down and taken over three joists with solid noggins.",
      "Returns to be greater than 600 mm for buttressing. Walls strapped to the steels with proprietary fixings.",
      "Herringbone or solid strutting at mid-span where the span exceeds 2.5 m.",
      "Double up joists under partitions and around openings; trimmers to match joist depth.",
    ],
  };
}

/** "203 x 102 x 23 UB, S275" — Charlie's callout format. */
export function steelCallout(section: string, grade = "S275"): string {
  const s = section.trim();
  if (!s) return "Section to be confirmed by structural calculation";
  return /S\d{3}/i.test(s) ? s : `${s}, steel grade ${grade}`;
}

/**
 * The lintel schedule a cavity wall opening needs.
 *
 * Catnic is what his drawings specify, and naming the range rather
 * than a bare "lintel" is the difference between a builder ordering
 * the right thing and ringing up to ask.
 */
export function lintelNote(openingWidthMm: number, cavity = true): string {
  const bearing = openingWidthMm <= 1200 ? 150 : 200;
  const length = openingWidthMm + bearing * 2;
  return cavity
    ? `Catnic cavity wall lintel, ${length} mm long over ${openingWidthMm} mm opening, ${bearing} mm bearing each end — confirm type against the calculations.`
    : `Concrete lintel, ${length} mm long over ${openingWidthMm} mm opening, ${bearing} mm bearing each end.`;
}
