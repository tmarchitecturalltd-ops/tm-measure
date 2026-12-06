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
  type ElevSetSide,
  type HouseElevations,
} from "./elevationSet.ts";
import {
  buildElevationSheet,
  type ElevSheetInfo,
} from "./elevationTitleBlock.ts";
import { elevationSpecs } from "./elevationSet.ts";
import {
  housePlans,
  proposedExtension,
  type ExtensionSpec,
  type FloorPlan,
  type HousePlan,
} from "./floorPlanModel.ts";
import { buildFloorPlanView, buildPlanSheet, floorPlanDxf } from "./floorPlanSheet.ts";
import { checkFloorPlans } from "./floorPlanChecks.ts";
import { reportLines, type CheckReport, type CheckResult } from "./elevationChecks.ts";
import { commonExtent, dxfToSvg } from "./dxfPreview.ts";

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
};

export type PackFile = {
  /** Deterministic, so a re-run replaces rather than accumulates. */
  name: string;
  kind: "dxf" | "svg" | "txt";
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
  code: "EL" | "FP",
  sequence = 1,
): string {
  const root = (base ?? "TM-000")
    .trim()
    .replace(/[-_\s]*(EL|FP|GA|SE)[-_\s]*\d*$/i, "")
    .replace(/[-_\s]+$/, "");
  return `${root || "TM-000"}-${code}-${String(sequence).padStart(2, "0")}`;
}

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

  if (brief.type === "elevations" || brief.type === "full") {
    /*
     * The elevation pack already decides scale, style and gates
     * together; "modern" is a plain drawing as far as the gates
     * are concerned, since neither carries the measuring they
     * check for.
     */
    const built = buildElevationPack(
      brief.house,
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
  }

  if (brief.type === "plans" || brief.type === "full") {
    const plans: FloorPlan[] = housePlans({
      widthM: brief.house.widthM,
      depthM: brief.house.depthM,
      storeys: brief.house.storeys,
      solidWalls: brief.house.solidWalls,
      stairAt: brief.house.stairAt,
    });
    if (brief.extension) plans.push(proposedExtension(plans[0], brief.extension));

    const dxfs = plans.map((p) => floorPlanDxf(p));
    // One scale across the set, so the plans can be compared.
    const viewExtent = commonExtent(dxfs);
    const items = plans.map((p, i) => ({
      name: p.name,
      dxf: dxfs[i],
      svg: dxfToSvg(dxfs[i], {
        width: 1200,
        height: 900,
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
      svg: dxfToSvg(sheetDxf, { width: 1800, height: 1100, theme: "paper" }),
    };
    files.push(
      { name: "floor-plans-sheet.dxf", kind: "dxf", body: sheet.dxf, label: "Floor plans sheet" },
      { name: "floor-plans-sheet.svg", kind: "svg", body: sheet.svg, label: "Floor plans sheet" },
    );

    pack.plans = { items, sheet };
    parts.push({ prefix: "Plans", report: checkFloorPlans(plans, dxfs) });
  }

  pack.report = merge(parts);

  /*
   * The report travels with the drawings.
   *
   * A pack that failed a check is still the most useful thing to
   * look at while working out why, and the report beside it says
   * plainly that it is not to be issued.
   */
  files.push({
    name: "check-report.txt",
    kind: "txt",
    label: "Validation report",
    body:
      [
        brief.info.project || "Untitled site",
        `${brief.type} — ${detail}`,
        `${files.length} drawing files`,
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
