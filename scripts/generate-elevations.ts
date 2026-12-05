/**
 * Generate a project's elevations, check them, and say what happened.
 *
 * ── What this is for ──────────────────────────────────────────────
 *
 * The dashboard button is for one house that somebody is looking
 * at. This is for the cases where nobody is: a batch of projects
 * exported overnight, a regeneration after the practice's standard
 * changes, or a job file dropped in and turned round without a
 * person deciding anything per view.
 *
 * It is the same code path as the button — buildElevationPack —
 * because a drawing produced by a scheduled run and one downloaded
 * by hand have to be the same drawing. The difference is only what
 * happens to the result: here it goes to disk and the checks decide
 * the exit status.
 *
 * ── Why it can fail the run ───────────────────────────────────────
 *
 * Generated drawings go out without anyone reviewing them first.
 * That is the point of generating them, and it is also the risk: a
 * sheet with a dimension chain that does not add up looks exactly
 * like one that does until somebody builds from it. So every pack
 * is put through the same gates the test suite uses, and a batch
 * that produces a bad drawing exits non-zero and says which check
 * failed, rather than quietly writing the file.
 *
 * ── Running it ────────────────────────────────────────────────────
 *
 *   node scripts/generate-elevations.ts --out drawings \
 *     --project "14 Alma Terrace, Farnham" --width 8.4 --depth 6.2 \
 *     --storeys 2 --number TM-224-EL-01 --rev P2 --paper A1
 *
 *   node scripts/generate-elevations.ts --batch jobs.json --out drawings
 *
 * The batch file is a JSON array of the same options, one per job,
 * each with its own `slug` for the folder it writes into.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
/*
 * Imported from the modules rather than the package index.
 *
 * The index re-exports without file extensions, which the bundler
 * resolves and Node does not: run against the index this script
 * dies on the first import. The modules it actually needs are
 * these three, and naming them keeps the script runnable with
 * plain `node`, which is the whole point of having it.
 */
import {
  ELEVATION_SIDES,
  buildElevationPack,
  type HouseElevations,
} from "../packages/measure-core/src/elevationSet.ts";
import {
  reportLines,
  type ElevationStyle,
} from "../packages/measure-core/src/elevationChecks.ts";
import type { ElevSheetInfo } from "../packages/measure-core/src/elevationTitleBlock.ts";

type Job = {
  slug?: string;
  project: string;
  widthM: number;
  depthM: number;
  storeys?: number;
  storeyHeightM?: number;
  pitchDeg?: number;
  roof?: HouseElevations["roof"];
  frontFaces?: HouseElevations["frontFaces"];
  title?: string;
  drawingNumber?: string;
  revision?: string;
  paper?: ElevSheetInfo["paper"];
  /** "plain" by default, as on the dashboard. */
  style?: ElevationStyle;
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

function runJob(job: Job, outRoot: string): boolean {
  const house: HouseElevations = {
    widthM: job.widthM,
    depthM: job.depthM,
    storeys: job.storeys ?? 2,
    storeyHeightM: job.storeyHeightM,
    pitchDeg: job.pitchDeg,
    roof: job.roof,
    frontFaces: job.frontFaces,
  };
  const info: ElevSheetInfo = {
    project: job.project,
    title: job.title ?? "PROPOSED ELEVATIONS",
    drawingNumber: job.drawingNumber,
    revision: job.revision,
    paper: job.paper ?? "A3",
  };

  const label = job.project || job.slug || "untitled";
  process.stdout.write(`\n── ${label} — ${job.style ?? "plain"} ──\n`);

  let pack;
  try {
    pack = buildElevationPack(house, info, { style: job.style ?? "plain" });
  } catch (e) {
    process.stdout.write(
      `FAIL  Generation threw: ${e instanceof Error ? e.message : String(e)}\n`,
    );
    return false;
  }

  const dir = join(outRoot, job.slug ?? slugify(job.project));
  mkdirSync(dir, { recursive: true });

  /*
   * Written before the verdict, deliberately.
   *
   * A pack that fails a check is still the most useful thing to
   * look at when working out why, and the report beside it says
   * plainly that it is not to be issued.
   */
  const written: string[] = [];
  try {
    for (const side of ELEVATION_SIDES) {
      writeFileSync(join(dir, `${side}-elevation.dxf`), pack.sides[side].dxf);
      writeFileSync(join(dir, `${side}-elevation.svg`), pack.sides[side].svg);
      written.push(`${side}-elevation.dxf`, `${side}-elevation.svg`);
    }
    writeFileSync(join(dir, "elevations-sheet.dxf"), pack.sheet.dxf);
    writeFileSync(join(dir, "elevations-sheet.svg"), pack.sheet.svg);
    written.push("elevations-sheet.dxf", "elevations-sheet.svg");
  } catch (e) {
    process.stdout.write(
      `FAIL  Could not write to ${dir}: ${e instanceof Error ? e.message : String(e)}\n`,
    );
    return false;
  }

  const lines = reportLines(pack.report);
  process.stdout.write(lines.join("\n") + "\n");
  writeFileSync(
    join(dir, "check-report.txt"),
    [
      `${label}`,
      `Generated ${new Date().toISOString()}`,
      `${written.length} files in ${dir}`,
      "",
      ...lines,
    ].join("\n") + "\n",
  );
  process.stdout.write(`      ${written.length} files → ${dir}\n`);
  return pack.report.passed;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const outRoot = args.out ?? "drawings";

  const jobs: Job[] = args.batch
    ? JSON.parse(readFileSync(args.batch, "utf8"))
    : [
        {
          project: args.project ?? "Untitled site",
          widthM: Number(args.width ?? 8.4),
          depthM: Number(args.depth ?? 6.2),
          storeys: Number(args.storeys ?? 2),
          storeyHeightM: args["storey-height"] ? Number(args["storey-height"]) : undefined,
          pitchDeg: args.pitch ? Number(args.pitch) : undefined,
          roof: args.roof as HouseElevations["roof"],
          frontFaces: args.faces as HouseElevations["frontFaces"],
          title: args.title,
          drawingNumber: args.number,
          revision: args.rev,
          paper: args.paper as ElevSheetInfo["paper"],
          style: args.style as ElevationStyle,
        },
      ];

  if (!jobs.length) {
    process.stdout.write("Nothing to generate.\n");
    return;
  }

  let failed = 0;
  for (const job of jobs) {
    if (!Number.isFinite(job.widthM) || !Number.isFinite(job.depthM)) {
      process.stdout.write(`\n── ${job.project} ──\nFAIL  Width and depth are required\n`);
      failed += 1;
      continue;
    }
    if (!runJob(job, outRoot)) failed += 1;
  }

  process.stdout.write(
    `\n${jobs.length - failed} of ${jobs.length} projects passed every check.\n`,
  );
  /*
   * Non-zero so a scheduled run surfaces rather than succeeding
   * quietly with a bad drawing in the folder.
   */
  if (failed) process.exitCode = 1;
}

main();
