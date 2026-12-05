/**
 * Generate a job's drawings, check them, and say what happened.
 *
 * ── What this is for ──────────────────────────────────────────────
 *
 * The dashboard button is for one building somebody is looking at.
 * This is for the cases where nobody is: a batch exported
 * overnight, a regeneration after the practice's standard changes,
 * a set turned round without a person deciding anything per view.
 *
 * It calls buildDrawingPack, which is what the button calls, so a
 * drawing produced by a scheduled run and one downloaded by hand
 * are the same bytes with the same names. The difference is only
 * what happens to the result: here it goes to disk, and the checks
 * decide the exit status.
 *
 * ── Why it can fail the run ───────────────────────────────────────
 *
 * These drawings are issued without anyone reading them first. A
 * sheet whose dimension chain does not add up looks exactly like
 * one that does, right up until somebody builds from it. So a
 * batch that produces a bad drawing exits non-zero and says which
 * check failed, rather than quietly writing the file.
 *
 * ── Running it ────────────────────────────────────────────────────
 *
 *   node scripts/generate-drawings.ts --out drawings \
 *     --project "14 Alma Terrace" --type full --detail plain \
 *     --width 8.4 --depth 6.2 --storeys 2 --number TM-224-00
 *
 *   node scripts/generate-drawings.ts --batch jobs.json --out drawings
 *
 * The batch file is a JSON array of the same options, one per job,
 * each with its own `slug` for the folder it writes into.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildDrawingPack,
  type DetailLevel,
  type DrawingType,
} from "../packages/measure-core/src/drawingPack.ts";
import { reportLines } from "../packages/measure-core/src/elevationChecks.ts";
import type { ElevSheetInfo } from "../packages/measure-core/src/elevationTitleBlock.ts";
import type { HouseElevations } from "../packages/measure-core/src/elevationSet.ts";

type Job = {
  slug?: string;
  project: string;
  type?: DrawingType;
  detail?: DetailLevel;
  widthM: number;
  depthM: number;
  storeys?: number;
  storeyHeightM?: number;
  pitchDeg?: number;
  roof?: HouseElevations["roof"];
  frontFaces?: HouseElevations["frontFaces"];
  solidWalls?: boolean;
  /** A rear extension, in metres, which adds a proposed plan. */
  extensionDepthM?: number;
  extensionWidthM?: number;
  title?: string;
  drawingNumber?: string;
  revision?: string;
  paper?: ElevSheetInfo["paper"];
};

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith("--")) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    out[key] = next && !next.startsWith("--") ? next : "true";
  }
  return out;
}

/** A folder name a person can find afterwards. */
function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "untitled"
  );
}

type JobResult = {
  project: string;
  slug: string;
  type: DrawingType;
  detail: DetailLevel;
  passed: boolean;
  files: string[];
  failures: { id: string; title: string; problems: string[] }[];
  error?: string;
};

function runJob(job: Job, outRoot: string): JobResult {
  const type = job.type ?? "full";
  const detail = job.detail ?? "plain";
  const dir = join(outRoot, job.slug ?? slugify(job.project));
  const result: JobResult = {
    project: job.project,
    slug: job.slug ?? slugify(job.project),
    type,
    detail,
    passed: false,
    files: [],
    failures: [],
  };

  process.stdout.write(`\n── ${job.project} — ${type}, ${detail} ──\n`);

  let pack;
  try {
    pack = buildDrawingPack({
      type,
      detailLevel: detail,
      house: {
        widthM: job.widthM,
        depthM: job.depthM,
        storeys: job.storeys ?? 2,
        storeyHeightM: job.storeyHeightM,
        pitchDeg: job.pitchDeg,
        roof: job.roof,
        frontFaces: job.frontFaces,
        solidWalls: job.solidWalls,
      },
      extension: job.extensionDepthM
        ? { depthM: job.extensionDepthM, widthM: job.extensionWidthM }
        : undefined,
      info: {
        project: job.project,
        title: job.title,
        drawingNumber: job.drawingNumber,
        revision: job.revision,
        paper: job.paper ?? "A3",
      },
    });
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e);
    process.stdout.write(`FAIL  Generation threw: ${result.error}\n`);
    return result;
  }

  /*
   * Written before the verdict, deliberately: a pack that failed
   * a check is the most useful thing to look at while working out
   * why, and the report beside it says it is not to be issued.
   */
  try {
    mkdirSync(dir, { recursive: true });
    for (const f of pack.files) {
      writeFileSync(join(dir, f.name), f.body);
      result.files.push(f.name);
    }
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e);
    process.stdout.write(`FAIL  Could not write to ${dir}: ${result.error}\n`);
    return result;
  }

  process.stdout.write(reportLines(pack.report).join("\n") + "\n");
  process.stdout.write(`      ${result.files.length} files → ${dir}\n`);

  result.passed = pack.report.passed;
  result.failures = pack.report.failures.map((f) => ({
    id: f.id,
    title: f.title,
    problems: f.problems,
  }));
  return result;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const outRoot = args.out ?? "drawings";

  const jobs: Job[] = args.batch
    ? JSON.parse(readFileSync(args.batch, "utf8"))
    : [
        {
          project: args.project ?? "Untitled site",
          type: args.type as DrawingType,
          detail: args.detail as DetailLevel,
          widthM: Number(args.width ?? 8.4),
          depthM: Number(args.depth ?? 6.2),
          storeys: Number(args.storeys ?? 2),
          storeyHeightM: args["storey-height"] ? Number(args["storey-height"]) : undefined,
          pitchDeg: args.pitch ? Number(args.pitch) : undefined,
          roof: args.roof as HouseElevations["roof"],
          frontFaces: args.faces as HouseElevations["frontFaces"],
          solidWalls: args["solid-walls"] === "true",
          extensionDepthM: args["extension-depth"] ? Number(args["extension-depth"]) : undefined,
          extensionWidthM: args["extension-width"] ? Number(args["extension-width"]) : undefined,
          title: args.title,
          drawingNumber: args.number,
          revision: args.rev,
          paper: args.paper as ElevSheetInfo["paper"],
        },
      ];

  if (!jobs.length) {
    process.stdout.write("Nothing to generate.\n");
    return;
  }

  const results: JobResult[] = [];
  for (const job of jobs) {
    if (!Number.isFinite(job.widthM) || !Number.isFinite(job.depthM)) {
      process.stdout.write(`\n── ${job.project} ──\nFAIL  Width and depth are required\n`);
      results.push({
        project: job.project,
        slug: slugify(job.project),
        type: job.type ?? "full",
        detail: job.detail ?? "plain",
        passed: false,
        files: [],
        failures: [],
        error: "Width and depth are required",
      });
      continue;
    }
    results.push(runJob(job, outRoot));
  }

  /*
   * A structured log beside the human one.
   *
   * The text on the terminal is for whoever is watching; this is
   * for whatever runs it on a schedule and has to decide, without
   * reading English, whether to raise something.
   */
  const failed = results.filter((r) => !r.passed).length;
  mkdirSync(outRoot, { recursive: true });
  writeFileSync(
    join(outRoot, "run-log.json"),
    JSON.stringify(
      {
        ranAt: new Date().toISOString(),
        jobs: results.length,
        failed,
        results,
      },
      null,
      2,
    ) + "\n",
  );

  process.stdout.write(
    `\n${results.length - failed} of ${results.length} jobs passed every check.\n` +
      `Log: ${join(outRoot, "run-log.json")}\n`,
  );
  if (failed) process.exitCode = 1;
}

main();
