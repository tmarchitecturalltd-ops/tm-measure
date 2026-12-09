/**
 * Everything one job produces, from one description of it.
 *
 * ── Why the pack and not the pieces ───────────────────────────────
 *
 * There are now two generators and three detail levels, a sheet
 * builder for each, and two sets of gates. A caller that wants
 * "the drawings for this job" should not have to know that, and
 * more to the point should not be the place where the decisions
 * about it live: the moment the dashboard button and the batch
 * command each assemble the pieces themselves, they start to
 * disagree about which gates ran, what the files are called, and
 * whether the sheet matches the views beside it.
 *
 * So this is the one place that turns a brief into files. Both
 * callers hand it the same brief and get back the same bytes, the
 * same names and the same verdict.
 *
 * ── Why the names are fixed here ──────────────────────────────────
 *
 * Deterministic paths are what make a re-run comparable to the run
 * before it. A job regenerated after a revision should overwrite
 * the file it replaces rather than landing beside it with a
 * slightly different name, and a person looking for last week's
 * rear elevation should not have to guess.
 */

import {
  ELEVATION_SIDES,
  buildElevationPack,
  garageFrontElevation,
  type GarageBrief,
  type ElevSetSide,
  type HouseElevations,
} from "./elevationSet.ts";
import {
  buildElevationSheet,
  type ElevSheetInfo,
} from "./elevationTitleBlock.ts";
import { elevationDxf, elevationSpecs } from "./elevationSet.ts";
import {
  housePlans,
  proposedExtension,
  type ExtensionSpec,
  type FloorPlan,
  type HousePlan,
} from "./floorPlanModel.ts";
import { blockPlanDxf, type PlotBoundary } from "./blockPlan.ts";
import { buildFloorPlanView, buildPlanSheet, floorPlanDxf } from "./floorPlanSheet.ts";
import { checkFloorPlans } from "./floorPlanChecks.ts";
import {
  checkElevations,
  checkRasterLegibility,
  reportLines,
  type CheckReport,
  type CheckResult,
} from "./elevationChecks.ts";
import { commonExtent, dxfToSvg } from "./dxfPreview.ts";
import { dxfToPdf } from "./pdfSheet.ts";

export type DrawingType = "elevations" | "plans" | "full";
export type DetailLevel = "plain" | "modern" | "detailed";

export type DrawingBrief = {
  type: DrawingType;
  detailLevel?: DetailLevel;
  house: HouseElevations & Pick<HousePlan, "solidWalls" | "stairAt">;
  /** A rear extension, which adds a proposed plan to the set. */
  extension?: ExtensionSpec;
  info: ElevSheetInfo;
  /**
   * Drawing numbers, one per sheet.
   *
   * ── Why a pack cannot have one number ─────────────────────
   *
   * Two sheets issued under the same number cannot be referred
   * to separately, which is the whole job a drawing number
   * does: "TM-224-00 rev P2" has to mean one piece of paper.
   * The pack was putting the same code on the elevations and
   * the plans, so an email asking for a revision to one of
   * them was ambiguous.
   *
   * The number given is treated as the job's base and the
   * sheet code is added to it — TM-224 becomes TM-224-EL-01 on
   * the elevations and TM-224-FP-01 on the plans. A number
   * that already carries a sheet code is left alone, and
   * either sheet can be named outright.
   */
  numbers?: { elevations?: string; plans?: string };
  /**
   * What is being drawn, where it is not a house.
   *
   * ── Why this cannot be a flag on the house ────────────────
   *
   * The house generator lays out a hall, a stair and bedrooms
   * and puts a front door in the middle of the façade. Run a
   * triple garage through it and you get a garage with sash
   * windows and a letterbox — a drawing that is wrong in a way
   * that looks finished, which is the worst kind.
   *
   * An outbuilding is a different thing with different rules:
   * bays rather than rooms, doors to the slab, blank flanks,
   * and no floor plan worth drawing. So it is a different
   * builder, chosen here.
   */
  /**
   * The plot, for the block plan.
   *
   * Absent, the block plan is still drawn and still says on its
   * face that the boundary was never surveyed -- which is more
   * use than leaving it out, because the sheet is what somebody
   * holds at the planning desk.
   */
  boundary?: PlotBoundary;
  /**
   * Which blocks are the proposal.
   *
   * The same list the block plan hatches, so the sheets cannot
   * disagree about which part of the building is new. A block
   * labelled PROPOSED counts too, which is what the Form helpers
   * set.
   */
  proposedIds?: string[];
  /** True north, degrees clockwise from the top of the sheet. */
  northDeg?: number;
  building?: "house" | "garage";
  garage?: GarageBrief;
  /**
   * Which drawings end up in the pack's files.
   *
   * ── Why everything is still generated ─────────────────────
   *
   * Asking for one elevation does not mean drawing one. Half
   * the gates are about the four agreeing with each other —
   * one ridge, one set of levels, one scale — and they cannot
   * run on a single view. So the set is always produced and
   * checked, and this decides what is offered to download.
   *
   * Omit it for everything, which is the normal case.
   */
  only?: {
    elevations?: ElevSetSide[];
    /** Plan names, or the name fragments "ground" / "proposed". */
    plans?: string[];
    /** False to leave the combined sheets out. */
    sheets?: boolean;
  };
};

export type PackFile = {
  /** Deterministic, so a re-run replaces rather than accumulates. */
  name: string;
  kind: "dxf" | "svg" | "txt" | "pdf";
  body: string;
  /** What it is, for a list in the dashboard. */
  label: string;
};

export type DrawingPack = {
  brief: DrawingBrief;
  elevations?: {
    sides: Record<ElevSetSide, { dxf: string; svg: string }>;
    sheet: { dxf: string; svg: string };
  };
  plans?: {
    items: { name: string; dxf: string; svg: string }[];
    sheet: { dxf: string; svg: string };
  };
  report: CheckReport;
  files: PackFile[];
};

/**
 * The number a given sheet is issued under.
 *
 * Strips a trailing sheet code off the base first, so entering
 * "TM-224-EL-01" and asking for the plans gives TM-224-FP-01
 * rather than TM-224-EL-01-FP-01.
 */
export function sheetNumber(
  base: string | undefined,
  /* EL proposed elevations, EX existing, FP floor plans. */
  code: "EL" | "FP" | "EX",
  sequence = 1,
): string {
  const root = (base ?? "TM-000")
    .trim()
    .replace(/[-_\s]*(EL|EX|FP|GA|SE)[-_\s]*\d*$/i, "")
    .replace(/[-_\s]+$/, "");
  return `${root || "TM-000"}-${code}-${String(sequence).padStart(2, "0")}`;
}

/**
 * ── How big the vector boxes are ──────────────────────────────────
 *
 * Square bounds rather than a landscape box, because the box is a
 * limit on the longest edge now and a portrait sheet asked for in
 * a wide one collapses: the four-view elevations sheet is taller
 * than it is wide, and at 1700 x 1200 it came out 733 px across,
 * which put the title block's contact line under five pixels tall
 * on any raster of it.
 *
 * These cost nothing in the vector — two numbers in the header —
 * and they set the resolution of every PNG made from it.
 */
const SHEET_BOX = { width: 3600, height: 3600 };
const VIEW_BOX = { width: 1800, height: 1800 };

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Two reports as one, so a pack has a single verdict. */
function merge(parts: { prefix: string; report: CheckReport }[]): CheckReport {
  const results: CheckResult[] = [];
  for (const { prefix, report } of parts) {
    for (const r of report.results) {
      results.push({ ...r, id: `${prefix}:${r.id}`, title: `${prefix} — ${r.title}` });
    }
  }
  const failures = results.filter((r) => !r.passed);
  return { results, failures, passed: !failures.length };
}

/**
 * Build a job's drawings, check them, and name the files.
 *
 * The report comes back with the drawings rather than being
 * something to remember to ask for: these go out without anyone
 * reviewing them, so the checking has to be unavoidable.
 */
export function buildDrawingPack(brief: DrawingBrief): DrawingPack {
  const detail = brief.detailLevel ?? "plain";
  const files: PackFile[] = [];
  const parts: { prefix: string; report: CheckReport }[] = [];

  const pack: DrawingPack = {
    brief,
    report: { results: [], failures: [], passed: true },
    files,
  };

  /*
   * ── An outbuilding, drawn as one ───────────────────────────
   *
   * Four views off the garage builder rather than the house
   * one: the front is the bays, the flanks and the back are
   * what they are on a garage, which is brickwork and a roof.
   * No floor plan, because a plan of a garage drawn by the
   * house generator would invent a hall and two bedrooms.
   */
  if (brief.building === "garage") {
    const g = brief.garage ?? {};
    const front = garageFrontElevation({
      ...g,
      widthM: g.widthM ?? brief.house.widthM,
      depthM: g.depthM ?? brief.house.depthM,
      detailLevel: detail,
      name: "FRONT ELEVATION",
      orientation: "SOUTH",
    });
    const blank = (name: string, orientation: string, widthM: number, view: "gable-end" | "eaves-side") => ({
      ...front,
      name,
      orientation,
      widthM,
      roofView: view,
      openings: [],
      // A garage's flanks and back are brickwork; anything on
      // them would be invented.
      rwpAt: view === "eaves-side" ? [0.5, widthM - 0.57] : [widthM - 0.57],
      svpAt: undefined,
      flueAt: undefined,
    });
    const depth = g.depthM ?? brief.house.depthM;
    const specs = [
      front,
      blank("REAR ELEVATION", "NORTH", front.widthM, "eaves-side"),
      blank("LEFT SIDE ELEVATION", "WEST", depth, "gable-end"),
      blank("RIGHT SIDE ELEVATION", "EAST", depth, "gable-end"),
    ];

    const dxfs = specs.map((sp) => elevationDxf(sp));
    const viewExtent = commonExtent(dxfs);
    const sides = {} as Record<ElevSetSide, { dxf: string; svg: string }>;
    ELEVATION_SIDES.forEach((side, i) => {
      sides[side] = {
        dxf: dxfs[i],
        svg: dxfToSvg(dxfs[i], { width: 1800, height: 1800, theme: "paper", viewExtent }),
      };
      files.push(
        { name: `${side}-elevation.dxf`, kind: "dxf", body: dxfs[i], label: `${side} elevation` },
        { name: `${side}-elevation.svg`, kind: "svg", body: sides[side].svg, label: `${side} elevation` },
      );
    });

    const sheetDxf = buildElevationSheet(specs, {
      ...brief.info,
      drawingNumber:
        brief.numbers?.elevations ?? sheetNumber(brief.info.drawingNumber, "EL"),
      title: brief.info.title ?? "PROPOSED ELEVATIONS",
    });
    const sheet = {
      dxf: sheetDxf,
      svg: dxfToSvg(sheetDxf, { width: 3600, height: 3600, theme: "paper" }),
    };
    files.push(
      { name: "elevations-sheet.dxf", kind: "dxf", body: sheet.dxf, label: "Elevations sheet" },
      { name: "elevations-sheet.svg", kind: "svg", body: sheet.svg, label: "Elevations sheet" },
    );
    pack.elevations = { sides, sheet };
    parts.push({
      prefix: "Elevations",
      report: checkElevations(
        ELEVATION_SIDES.map((s, i) => ({ name: s, dxf: dxfs[i] })),
        { name: "sheet", dxf: sheetDxf },
        { style: detail === "detailed" ? "annotated" : "plain" },
      ),
    });
  } else if (brief.type === "elevations" || brief.type === "full") {
    /*
     * The elevation pack already decides scale, style and gates
     * together; "modern" is a plain drawing as far as the gates
     * are concerned, since neither carries the measuring they
     * check for.
     */
    const built = buildElevationPack(
      /* The extension belongs to the building, not to the plans.
       * It reached housePlans() and stopped, so a pack showed the
       * proposed work on two sheets and an unaltered house on the
       * other two -- a planning application that cannot be
       * submitted. */
      { ...brief.house, extension: brief.extension ? {
        depthM: brief.extension.depthM,
        widthM: brief.extension.widthM,
        offsetM: brief.extension.offsetM,
      } : undefined },
      {
        ...brief.info,
        drawingNumber:
          brief.numbers?.elevations ?? sheetNumber(brief.info.drawingNumber, "EL"),
        title: brief.info.title ?? "PROPOSED ELEVATIONS",
      },
      { style: detail === "detailed" ? "annotated" : "plain" },
    );

    const sides = {} as Record<ElevSetSide, { dxf: string; svg: string }>;
    for (const side of ELEVATION_SIDES) {
      sides[side] = { dxf: built.sides[side].dxf, svg: built.sides[side].svg };
      files.push(
        {
          name: `${side}-elevation.dxf`,
          kind: "dxf",
          body: built.sides[side].dxf,
          label: `${side} elevation`,
        },
        {
          name: `${side}-elevation.svg`,
          kind: "svg",
          body: built.sides[side].svg,
          label: `${side} elevation`,
        },
      );
    }
    files.push(
      {
        name: "elevations-sheet.dxf",
        kind: "dxf",
        body: built.sheet.dxf,
        label: "Elevations sheet",
      },
      {
        name: "elevations-sheet.svg",
        kind: "svg",
        body: built.sheet.svg,
        label: "Elevations sheet",
      },
    );
    pack.elevations = { sides, sheet: built.sheet };
    parts.push({ prefix: "Elevations", report: built.report });

    /*
     * ── And the house as it stands ───────────────────────────
     *
     * A planning application is a comparison. The officer is not
     * being asked whether the proposed house is acceptable, but
     * whether the change from one to the other is, and that
     * cannot be judged from one state alone -- which is why
     * every authority's validation list asks for existing and
     * proposed elevations as separate drawings.
     *
     * The plans have always produced both, because the plan
     * model transforms the existing one into the proposed one.
     * The elevations produced only the proposed, so a pack was
     * half an application.
     *
     * Existing is the same house with the wing taken off. Built
     * from the same brief rather than described separately, for
     * the reason the plans are: two descriptions of one house
     * are two things that can disagree, and the one thing an
     * officer will certainly notice is a wall that moved
     * between the before and the after without being part of
     * the proposal.
     *
     * The proposed set keeps the unprefixed names it has always
     * had. Renaming it would mean every saved run, every
     * dashboard link and every file already in a client's inbox
     * pointing at nothing.
     */
    /*
     * ── What "existing" means when the house is blocks ───────
     *
     * This stripped `extension` and nothing else, which was right
     * while a proposal could only be a rear extension. It stopped
     * being right the moment a building could be described as
     * blocks: choose a Form, or bring a traced footprint, and the
     * proposal is a block like any other, so the existing set came
     * out identical to the proposed one. Two sheets, two drawing
     * numbers, one building -- and an officer being asked to
     * approve a change that the drawings say is not happening.
     *
     * A block is the proposal when it says so. `proposedIds` is
     * the same list the block plan hatches, so the two sheets
     * cannot disagree about which part is new.
     */
    const proposedBlocks = new Set(
      brief.proposedIds ?? (brief.house.blocks ? [] : []),
    );
    const existingBlocks = brief.house.blocks?.filter(
      (b) => !proposedBlocks.has(b.id) && b.label !== "PROPOSED",
    );
    const somethingIsProposed =
      !!brief.extension ||
      (brief.house.blocks != null &&
        existingBlocks != null &&
        existingBlocks.length < brief.house.blocks.length);

    if (somethingIsProposed) {
      const existing = buildElevationPack(
        {
          ...brief.house,
          extension: undefined,
          blocks: existingBlocks?.length ? existingBlocks : brief.house.blocks,
        },
        {
          ...brief.info,
          drawingNumber: sheetNumber(brief.info.drawingNumber, "EX"),
          title: "EXISTING ELEVATIONS",
        },
        { style: detail === "detailed" ? "annotated" : "plain" },
      );
      for (const side of ELEVATION_SIDES) {
        files.push(
          {
            name: `existing-${side}-elevation.dxf`,
            kind: "dxf",
            body: existing.sides[side].dxf,
            label: `Existing ${side} elevation`,
          },
          {
            name: `existing-${side}-elevation.svg`,
            kind: "svg",
            body: existing.sides[side].svg,
            label: `Existing ${side} elevation`,
          },
        );
      }
      files.push(
        {
          name: "existing-elevations-sheet.dxf",
          kind: "dxf",
          body: existing.sheet.dxf,
          label: "Existing elevations sheet",
        },
        {
          name: "existing-elevations-sheet.svg",
          kind: "svg",
          body: existing.sheet.svg,
          label: "Existing elevations sheet",
        },
      );
      parts.push({ prefix: "Existing elevations", report: existing.report });
    }
  }

  /*
   * ── The block plan ───────────────────────────────────────────
   *
   * Drawn whenever the building's shape is known, which is
   * whenever anything is. It is half of what an application needs
   * from the site drawings; the location plan at 1:1250 is the
   * other half and wants an Ordnance Survey base, which is
   * licensed data this cannot make and does not pretend to.
   *
   * Saying which half matters more than drawing it. A block plan
   * passed off as a site plan gets an application invalidated at
   * the duty desk and the applicant told to come back, which
   * costs a month and looks like incompetence rather than a
   * missing licence.
   */
  if (brief.type === "plans" || brief.type === "full") {
    const blocks = brief.house.blocks?.length
      ? brief.house.blocks
      : [
          {
            id: "house",
            x0: 0,
            z0: 0,
            x1: brief.house.widthM,
            z1: brief.house.depthM,
            storeys: brief.house.storeys,
          },
          ...(brief.extension
            ? [
                {
                  id: "extension",
                  x0: brief.extension.offsetM ?? 0,
                  z0: brief.house.depthM,
                  x1:
                    (brief.extension.offsetM ?? 0) +
                    (brief.extension.widthM ?? brief.house.widthM),
                  z1: brief.house.depthM + brief.extension.depthM,
                  storeys: 1,
                },
              ]
            : []),
        ];
    const dxf = blockPlanDxf({
      blocks,
      proposedIds: brief.proposedIds?.length
        ? brief.proposedIds
        : brief.extension
          ? ["extension"]
          : blocks.filter((b) => b.label === "PROPOSED").map((b) => b.id),
      boundary: brief.boundary,
      northDeg: brief.northDeg,
      name: `BLOCK PLAN - ${brief.info.project}`.toUpperCase(),
    });
    files.push({
      name: "block-plan.dxf",
      kind: "dxf",
      body: dxf,
      label: "Block plan",
    });
    files.push({
      name: "block-plan.svg",
      kind: "svg",
      body: dxfToSvg(dxf, { ...VIEW_BOX, theme: "paper" }),
      label: "Block plan",
    });
  }

  if (brief.building !== "garage" && (brief.type === "plans" || brief.type === "full")) {
    const plans: FloorPlan[] = housePlans({
      widthM: brief.house.widthM,
      depthM: brief.house.depthM,
      storeys: brief.house.storeys,
      solidWalls: brief.house.solidWalls,
      stairAt: brief.house.stairAt,
    });
    if (brief.extension) plans.push(proposedExtension(plans[0], brief.extension));

    const dxfs = plans.map((p) =>
      floorPlanDxf(p, {
        provisional: brief.info.provisional === true,
        detailLevel: detail,
      }),
    );
    // One scale across the set, so the plans can be compared.
    const viewExtent = commonExtent(dxfs);
    const items = plans.map((p, i) => ({
      name: p.name,
      dxf: dxfs[i],
      svg: dxfToSvg(dxfs[i], {
        ...VIEW_BOX,
        theme: "paper",
        viewExtent,
      }),
    }));

    for (const item of items) {
      const base = slug(item.name);
      files.push(
        { name: `${base}.dxf`, kind: "dxf", body: item.dxf, label: item.name },
        { name: `${base}.svg`, kind: "svg", body: item.svg, label: item.name },
      );
    }

    const sheetDxf = buildPlanSheet(plans, {
      ...brief.info,
      drawingNumber: brief.numbers?.plans ?? sheetNumber(brief.info.drawingNumber, "FP"),
      /*
       * A pack's two sheets are not both "elevations". When the
       * brief names a title it is taken as the elevations' one,
       * since that is what the field is labelled on the page.
       */
      title: /PLAN/i.test(brief.info.title ?? "")
        ? brief.info.title
        : "PROPOSED FLOOR PLANS",
    });
    const sheet = {
      dxf: sheetDxf,
      svg: dxfToSvg(sheetDxf, { ...SHEET_BOX, theme: "paper" }),
    };
    files.push(
      { name: "floor-plans-sheet.dxf", kind: "dxf", body: sheet.dxf, label: "Floor plans sheet" },
      { name: "floor-plans-sheet.svg", kind: "svg", body: sheet.svg, label: "Floor plans sheet" },
    );

    pack.plans = { items, sheet };
    parts.push({ prefix: "Plans", report: checkFloorPlans(plans, dxfs) });
  }

  /*
   * Checked on everything, issued as asked.
   *
   * The filter runs after the gates, never before: a pack where
   * only the front elevation was wanted is still a pack whose
   * four views have to agree, and dropping three of them before
   * checking would quietly skip the gate that notices when they
   * do not.
   */
  if (brief.only) {
    const wantSides = brief.only.elevations;
    const wantPlans = brief.only.plans?.map((p) => p.toLowerCase());
    const wantSheets = brief.only.sheets ?? true;

    pack.files = files.filter((f) => {
      if (f.kind === "txt") return true;
      const base = f.name.replace(/\.(dxf|svg)$/, "");
      if (base.endsWith("-sheet")) return wantSheets;
      if (base.endsWith("-elevation")) {
        if (!wantSides) return true;
        return wantSides.some((s) => base === `${s}-elevation`);
      }
      if (!wantPlans) return true;
      return wantPlans.some((p) => base.includes(p));
    });
  }

  /*
   * Everything that will be looked at as a picture, checked as
   * one. The sheets are where it matters — they carry the title
   * block, and the title block carries the smallest text on the
   * drawing.
   */
  const rasterSubjects: { name: string; svg: string; dxf: string }[] = [];
  if (pack.elevations) {
    rasterSubjects.push({
      name: "elevations sheet",
      svg: pack.elevations.sheet.svg,
      dxf: pack.elevations.sheet.dxf,
    });
  }
  if (pack.plans) {
    rasterSubjects.push({
      name: "plans sheet",
      svg: pack.plans.sheet.svg,
      dxf: pack.plans.sheet.dxf,
    });
  }
  const raster = checkRasterLegibility(rasterSubjects);

  pack.report = merge(parts);
  pack.report.results.push(raster);
  if (!raster.passed) pack.report.failures.push(raster);
  pack.report.passed = pack.report.failures.length === 0;

  /*
   * The report travels with the drawings.
   *
   * A pack that failed a check is still the most useful thing to
   * look at while working out why, and the report beside it says
   * plainly that it is not to be issued.
   */
  /*
   * ── The PDF of the sheets ──────────────────────────────────
   *
   * The DXF is for Charlie, to open and work on. The PDF is for
   * everyone else — the client, the portal, the printer — so it
   * is one file of the sheets in order, on real paper at a real
   * size, rather than one per drawing. It is built from the same
   * geometry, with the labels stroked exactly as they are in the
   * SVG, so there is no font to go missing between here and a
   * planning officer's screen.
   */
  const sheetDxfs: string[] = [];
  if (pack.elevations) sheetDxfs.push(pack.elevations.sheet.dxf);
  if (pack.plans) sheetDxfs.push(pack.plans.sheet.dxf);
  if (sheetDxfs.length && (brief.only?.sheets ?? true)) {
    pack.files.push({
      name: "drawing-pack.pdf",
      kind: "pdf",
      label: `Drawing pack (${sheetDxfs.length} sheet${sheetDxfs.length > 1 ? "s" : ""})`,
      body: dxfToPdf(sheetDxfs, {
        paper: brief.info.paper ?? "A3",
        title: `${brief.info.project} — ${brief.info.drawingNumber ?? ""}`.trim(),
      }),
    });
  }

  /*
   * Pushed onto the filtered list, not the one it was built
   * from: a pack asking for one view still gets its report,
   * and the count in it is of the files actually issued.
   */
  pack.files.push({
    name: "check-report.txt",
    kind: "txt",
    label: "Validation report",
    body:
      [
        brief.info.project || "Untitled site",
        `${brief.type} — ${detail}`,
        `${pack.files.length} drawing files`,
        "",
        ...reportLines(pack.report),
      ].join("\n") + "\n",
  });

  return pack;
}

/** A one-line summary for a run list. */
export function packSummary(pack: DrawingPack): string {
  const n = pack.files.filter((f) => f.kind !== "txt").length;
  return pack.report.passed
    ? `${n} files, all ${pack.report.results.length} checks passed`
    : `${n} files, ${pack.report.failures.length} of ${pack.report.results.length} checks failed`;
}

/** The sheet a reviewer should look at first, if there is one. */
export function headlineSvg(pack: DrawingPack): string {
  return pack.elevations?.sheet.svg ?? pack.plans?.sheet.svg ?? "";
}

/** Exported so a caller can build a spec list without the pack. */
export { elevationSpecs, buildElevationSheet, buildFloorPlanView };
