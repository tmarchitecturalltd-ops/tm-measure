/**
 * The generator as one file that runs anywhere.
 *
 * Bundled to an IIFE assigned to a global, because the target is
 * Apps Script: no modules, no bundler of its own, and a file you
 * paste. Everything measure-core needs is already pure -- see
 * serverEntry.ts for why -- so this is a packaging step, not a
 * port, and the same code is what the tests run against.
 *
 *   npm run generator
 */
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";

const OUT = "apps-script-generator.js";

await build({
  entryPoints: ["packages/measure-core/src/serverEntry.ts"],
  bundle: true,
  format: "iife",
  globalName: "TMGEN",
  // Apps Script's V8 is modern, but not a browser: no DOM, no
  // TextEncoder. ES2019 keeps the output to what it certainly has.
  target: "es2019",
  platform: "neutral",
  legalComments: "none",
  outfile: OUT,
});

const head = `/* TM Measure — drawing generator, bundled.
 *
 * DO NOT EDIT. Generated from packages/measure-core by
 * \`npm run generator\`. Paste into the Apps Script project
 * alongside apps-script-COMPLETE.js, as a second file.
 *
 * Exposes TMGEN.packFromEmail / packFromSubmission / packFromBrief.
 * Built ${new Date().toISOString().slice(0, 10)}.
 */
`;
writeFileSync(OUT, head + readFileSync(OUT, "utf8"));
console.log(OUT, (readFileSync(OUT).length / 1024).toFixed(0) + " kB");
