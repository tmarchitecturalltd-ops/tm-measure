/**
 * The checks that have to pass before a drawing is worth issuing.
 *
 * ── Why these are a function and not only tests ───────────────────
 *
 * Every one of these started as a bug somebody found by looking at
 * a sheet: labels that never reached the file, a dimension chain
 * that did not add up, a view at the wrong scale, text off the edge
 * of the border. The test suite stops each of them coming back on
 * the geometries the suite knows about.
 *
 * It cannot say anything about the house somebody types into the
 * dashboard tomorrow. Those are the drawings that actually get
 * issued, and they are generated without anyone reviewing the
 * output first — that is the point of generating them. So the same
 * checks run on every pack as it is produced, and what they find is
 * shown to the person about to download it.
 *
 * ── What a failure means ──────────────────────────────────────────
 *
 * A failure here is a drawing that should not go out. The checks
 * are deliberately about things that are wrong on the face of the
 * drawing rather than matters of judgement: they cannot tell
 * whether the window positions are right, only whether the figures
 * under them add up to the figure beside them.
 */

import { parseDxf, dxfToSvg } from "./dxfPreview.ts";
import { strokeTextWidth } from "./strokeFont.ts";

export type CheckResult = {
  id: string;
  /** What was being checked, in the terms the office uses. */
  title: string;
  passed: boolean;
  /** Empty when it passed; one line per problem when it did not. */
  problems: string[];
};

export type CheckReport = {
  results: CheckResult[];
  failures: CheckResult[];
  passed: boolean;
};

/** One drawing to be checked, with the name it will be shown under. */
export type CheckSubject = { name: string; dxf: string };

/**
 * How much the drawing says about itself.
 *
 * "annotated" is the working drawing: levels, chains, callouts.
 * "plain" is the practice's elevation style — the building, a
 * scale bar and a title, and nothing measuring it.
 */
export type ElevationStyle = "annotated" | "plain";

const MIN_TEXT_MM = 150;

function textBox(t: { x: number; y: number; h: number; value: string }) {
  return {
    x0: t.x,
    x1: t.x + strokeTextWidth(t.value, t.h),
    y0: t.y - t.h * 0.25,
    y1: t.y + t.h * 0.75,
  };
}

/**
 * Labels exist, are legible, and are inside the rendered view.
 *
 * The failure this catches is the one that kept coming back: a
 * drawing with every line in place and not one word on it, or with
 * the figure furthest right hanging off the edge of the fit.
 */
function checkLabels(subjects: CheckSubject[]): CheckResult {
  const problems: string[] = [];
  for (const { name, dxf } of subjects) {
    const { texts } = parseDxf(dxf);
    if (!texts.length) {
      problems.push(`${name}: no labels at all`);
      continue;
    }
    const empty = texts.filter((t) => !t.value.trim());
    if (empty.length) problems.push(`${name}: ${empty.length} empty labels`);

    const small = texts.filter((t) => t.h < MIN_TEXT_MM);
    if (small.length) {
      problems.push(
        `${name}: ${small.length} labels under ${MIN_TEXT_MM} mm, smallest "${
          small.sort((a, b) => a.h - b.h)[0].value
        }"`,
      );
    }

    const svg = dxfToSvg(dxf, { width: 1200, height: 800, theme: "paper" });
    const vb = /viewBox="([^"]+)"/.exec(svg);
    if (!vb) {
      problems.push(`${name}: the SVG has no viewBox`);
      continue;
    }
    const [vx, vy, vw, vh] = vb[1].split(" ").map(Number);
    if (!svg.includes("<polyline")) {
      problems.push(`${name}: nothing was drawn into the SVG`);
    }
    for (const t of texts) {
      const b = textBox(t);
      // SVG y runs opposite to the drawing's.
      if (b.x0 < vx || b.x1 > vx + vw || -b.y1 < vy || -b.y0 > vy + vh) {
        problems.push(`${name}: "${t.value}" falls outside the view`);
      }
    }
  }
  return {
    id: "labels",
    title: "Labels present, legible and inside the view",
    passed: !problems.length,
    problems,
  };
}

/**
 * The printed dimensions add up to the printed total.
 *
 * Both chains are read the same way they are drawn: the run of
 * figures below the building across, the run beside it up, each
 * against the "overall" figure at the end of its own line.
 */
function checkDimensions(subjects: CheckSubject[]): CheckResult {
  const problems: string[] = [];
  for (const { name, dxf } of subjects) {
    const { texts } = parseDxf(dxf);
    const overalls = texts.filter((t) => /^\d+ overall$/.test(t.value));
    if (overalls.length < 2) {
      problems.push(`${name}: ${overalls.length} overall dimensions, expected 2`);
      continue;
    }
    const across = overalls.reduce((a, b) => (a.y < b.y ? a : b));
    const up = overalls.reduce((a, b) => (a.x > b.x ? a : b));

    const figures = texts.filter((t) => /^\d+$/.test(t.value));
    // Across the bottom: below the building, above the title.
    const horizontal = figures
      .filter((t) => t.y < -200 && t.y > across.y - 400 && t.h >= MIN_TEXT_MM)
      .map((t) => Number(t.value));
    // Up the side: right of the building, above the ground line.
    const vertical = figures
      .filter((t) => t.x > up.x - 6000 && t.x < up.x && t.y > -200)
      .map((t) => Number(t.value));

    const sumH = horizontal.reduce((a, b) => a + b, 0);
    const sumV = vertical.reduce((a, b) => a + b, 0);
    const wantH = Number(across.value.split(" ")[0]);
    const wantV = Number(up.value.split(" ")[0]);
    if (horizontal.length && sumH !== wantH) {
      problems.push(`${name}: widths ${horizontal.join("+")} = ${sumH}, not ${wantH}`);
    }
    if (vertical.length && sumV !== wantV) {
      problems.push(`${name}: heights ${vertical.join("+")} = ${sumV}, not ${wantV}`);
    }
  }
  return {
    id: "dimensions",
    title: "Dimension chains reconcile with their totals",
    passed: !problems.length,
    problems,
  };
}

/** Exactly one graphic scale bar, a true five metres, on each view. */
function checkScaleBar(subjects: CheckSubject[]): CheckResult {
  const problems: string[] = [];
  for (const { name, dxf } of subjects) {
    const { lines, texts } = parseDxf(dxf);
    /*
     * The bar is a 5 m horizontal on the dimension layer, below
     * the view's title.
     *
     * Matching on length alone reported five scale bars on a
     * 4.6 m flat-roofed garden room: the eaves, fascia and gutter
     * lines each run 200 mm past the wall at both ends, which on
     * that width is exactly 5000. A gate that cries wolf on a
     * sound drawing is worse than no gate, because the next real
     * failure gets waved through with it.
     */
    /*
     * ── The bar has to agree with its own label ──────────────
     *
     * The plain rule is as long as the building allows, from a
     * set of round lengths, and says what it is; the annotated
     * one is five metres numbered every metre. Checking for a
     * fixed ten metres was checking an old hardcoded figure
     * rather than the drawing: a 9.6 m garage with a correct
     * 5 m rule on it failed, and a drawing whose bar said
     * 10000 while measuring 5000 would have passed.
     */
    const ROUND = [1000, 2000, 5000, 10000, 20000, 50000];
    const bars = lines.filter(
      (l) =>
        l.layer === "A-ELEV-DIMS" &&
        l.y1 === l.y2 &&
        l.y1 < -2000 &&
        ROUND.includes(Math.round(Math.abs(l.x2 - l.x1))),
    );
    if (bars.length !== 1) {
      problems.push(`${name}: ${bars.length} scale bars, expected 1`);
      continue;
    }
    const barMm = Math.round(Math.abs(bars[0].x2 - bars[0].x1));
    if (texts.some((t) => t.value === "SCALE")) {
      if (!texts.some((t) => t.value === String(barMm))) {
        problems.push(
          `${name}: the bar measures ${barMm} and nothing says so`,
        );
      }
    } else {
      if (barMm !== 5000) {
        problems.push(`${name}: a ${barMm} bar with no length against it`);
      }
      const numerals = texts.filter((t) => /^[0-5]$/.test(t.value)).map((t) => t.value);
      for (const want of ["0", "1", "2", "3", "4", "5"]) {
        if (!numerals.includes(want)) {
          problems.push(`${name}: the scale bar is missing its "${want}"`);
          break;
        }
      }
    }
  }
  return {
    id: "scale",
    title: "One graphic scale bar per view, numbered",
    passed: !problems.length,
    problems,
  };
}

/**
 * Every view in the set is at one scale.
 *
 * Elevations exist to be held against each other, so a set where
 * the gable end is drawn larger than the front is not a set.
 */
function checkOneScale(subjects: CheckSubject[]): CheckResult {
  const problems: string[] = [];
  /*
   * Keyed by the level's name, holding each distinct figure printed
   * for it and which views printed it. Deduplicating on one string
   * while storing another is how this reported four identical
   * values as a disagreement the first time it ran.
   */
  const levels = new Map<string, Map<string, string[]>>();
  for (const { name, dxf } of subjects) {
    for (const t of parseDxf(dxf).texts) {
      const m = /^(RIDGE|EAVES|GF FFL|FF FFL|DPC) \+/.exec(t.value);
      if (!m) continue;
      const byValue = levels.get(m[1]) ?? new Map<string, string[]>();
      const views = byValue.get(t.value) ?? [];
      if (!views.includes(name)) views.push(name);
      byValue.set(t.value, views);
      levels.set(m[1], byValue);
    }
  }
  for (const [level, byValue] of levels) {
    if (byValue.size > 1) {
      const shown = [...byValue]
        .map(([value, views]) => `${value} on ${views.join(", ")}`)
        .join("; ");
      problems.push(`${level} differs between views: ${shown}`);
    }
  }
  return {
    id: "one-scale",
    title: "All views agree about the house",
    passed: !problems.length,
    problems,
  };
}

/** The DXF is one a CAD package will open with our layers intact. */
function checkDxf(subjects: CheckSubject[], minLines: number): CheckResult {
  const problems: string[] = [];
  for (const { name, dxf } of subjects) {
    if (!dxf.startsWith("0\nSECTION")) problems.push(`${name}: no opening section`);
    if (!dxf.trimEnd().endsWith("EOF")) problems.push(`${name}: no EOF`);
    if (!/\$INSUNITS\n70\n4/.test(dxf)) problems.push(`${name}: units are not millimetres`);
    for (const layer of ["A-ELEV-WALL", "A-ELEV-GLAZ", "A-ELEV-DIMS"]) {
      if (!dxf.includes(`2\n${layer}`)) problems.push(`${name}: ${layer} is not in the table`);
    }
    if (!/370\n50/.test(dxf)) problems.push(`${name}: no 0.50 mm lineweight on any layer`);
    /*
     * Enough geometry to be a drawing rather than a header.
     *
     * The floor was 100, calibrated on the annotated version. A
     * plain side elevation is 73 lines, a small single-storey
     * one 49, and the blank flank of a garage 25 — all of them
     * complete drawings. The threshold sits under the sparsest
     * thing anyone legitimately draws, because it is there to
     * catch an empty export rather than to insist on a busy
     * one. A blank brick wall with a roof on it is a drawing.
     */
    const { lines } = parseDxf(dxf);
    if (lines.length < minLines) problems.push(`${name}: only ${lines.length} lines`);
  }
  return {
    id: "dxf",
    title: "DXF opens with the layer table and lineweights",
    passed: !problems.length,
    problems,
  };
}

/** Nothing drawn outside the sheet border, where a plot would cut it. */
function checkInsideBorder(sheet: CheckSubject | null): CheckResult {
  const problems: string[] = [];
  if (sheet) {
    const { lines, texts } = parseDxf(sheet.dxf);
    const frame = lines.filter((l) => l.layer === "A-ELEV-TITLE");
    if (!frame.length) {
      problems.push("the sheet has no border");
    } else {
      const x0 = Math.min(...frame.map((l) => Math.min(l.x1, l.x2)));
      const x1 = Math.max(...frame.map((l) => Math.max(l.x1, l.x2)));
      const y0 = Math.min(...frame.map((l) => Math.min(l.y1, l.y2)));
      const y1 = Math.max(...frame.map((l) => Math.max(l.y1, l.y2)));
      for (const t of texts) {
        const b = textBox(t);
        if (b.x0 < x0 || b.x1 > x1 || b.y0 < y0 || b.y1 > y1) {
          problems.push(`"${t.value}" is outside the border`);
        }
      }
      for (const l of lines) {
        if (Math.min(l.x1, l.x2) < x0 || Math.max(l.x1, l.x2) > x1) {
          problems.push(`a line on ${l.layer} crosses the border`);
          break;
        }
      }
    }
  }
  return {
    id: "border",
    title: "Nothing on the sheet falls outside the border",
    passed: !problems.length,
    problems,
  };
}

/** The title block says who, what, which number and which revision. */
function checkTitleBlock(sheet: CheckSubject | null): CheckResult {
  const problems: string[] = [];
  if (sheet) {
    const joined = parseDxf(sheet.dxf)
      .texts.map((t) => t.value)
      .join(" | ");
    const wanted: [string, RegExp][] = [
      ["the site", /PROJECT/],
      ["what the drawing shows", /ELEVATIONS/],
      ["the scale and paper", /1:\d+ @ A\d/],
      ["a drawing number", /DRAWING NUMBER/],
      ["a revision", /REVISION/],
      ["a date", /\d{4}-\d{2}-\d{2}/],
      ["the practice", /TM Architectural Designs Ltd/],
    ];
    for (const [what, re] of wanted) {
      if (!re.test(joined)) problems.push(`the title block is missing ${what}`);
    }
  }
  return {
    id: "title-block",
    title: "The title block is complete",
    passed: !problems.length,
    problems,
  };
}

/**
 * The smallest text survives being rasterised.
 *
 * ── Why this is worth a gate ─────────────────────────────────────
 *
 * A sheet is vector and perfect, and then somebody drops the PNG
 * into an email and the contact line under the practice name
 * closes into a bar. That has now happened from three different
 * causes: a pen that scaled with the sheet rather than the letter,
 * an SVG box that letterboxed a portrait drawing so a raster spent
 * its pixels on margin, and text sized as though it were ordinary
 * when it is the smallest string on the page. Each was found by
 * eye, which is not a method.
 *
 * It does not need rasterising to catch. The SVG carries both the
 * pixel box and the drawing units it covers, so the pixel height
 * of any piece of text is arithmetic — and a stroked letter needs
 * about seven pixels before its counters start to fill in.
 */
export function checkRasterLegibility(
  subjects: { name: string; svg: string; dxf: string }[],
  minPx = 7,
): CheckResult {
  const problems: string[] = [];
  for (const { name, svg, dxf } of subjects) {
    const box = /viewBox="([^"]+)"/.exec(svg);
    const wAttr = /<svg[^>]*\swidth="([\d.]+)"/.exec(svg);
    if (!box || !wAttr) {
      problems.push(`${name}: the SVG has no box to measure`);
      continue;
    }
    const units = Number(box[1].split(" ")[2]);
    const pxPerUnit = Number(wAttr[1]) / units;
    const texts = parseDxf(dxf).texts;
    if (!texts.length) continue;
    const smallest = texts.reduce((a, b) => (a.h < b.h ? a : b));
    const px = smallest.h * pxPerUnit;
    if (px < minPx) {
      problems.push(
        `${name}: "${smallest.value}" renders ${px.toFixed(1)} px tall, under ${minPx}`,
      );
    }
  }
  return {
    id: "raster",
    title: "The smallest text survives being rasterised",
    passed: !problems.length,
    problems,
  };
}

/**
 * Run every gate over a pack of drawings.
 *
 * `sheet` is optional because a single view can be checked on its
 * own; the border and title-block gates simply pass when there is
 * no sheet to check them against.
 */
export function checkElevations(
  views: CheckSubject[],
  sheet: CheckSubject | null = null,
  opts: { style?: ElevationStyle } = {},
): CheckReport {
  /*
   * ── Checking the drawing that was actually asked for ────────
   *
   * Three of these gates exist to catch a chain that does not
   * add up or a level that disagrees between views. A plain
   * elevation has no chains and no levels, so running them
   * against one reports a drawing as broken for not containing
   * what it was asked not to contain — and a gate that fails on
   * sound work is one people learn to ignore.
   *
   * What still applies to both: labels legible and inside the
   * view, every view at one scale, a DXF that opens with the
   * layer table, nothing outside the border, a complete title
   * block. Those are about the drawing being usable, not about
   * how much it says.
   */
  const plain = (opts.style ?? "annotated") === "plain";
  const results = [
    checkLabels(sheet ? [...views, sheet] : views),
    ...(plain ? [] : [checkDimensions(views)]),
    checkScaleBar(views),
    ...(plain ? [] : [checkOneScale(views)]),
    checkDxf(sheet ? [...views, sheet] : views, plain ? 18 : 100),
    checkInsideBorder(sheet),
    checkTitleBlock(sheet),
  ];
  const failures = results.filter((r) => !r.passed);
  return { results, failures, passed: !failures.length };
}

/** The report as lines of text, for a log or a dashboard. */
export function reportLines(report: CheckReport): string[] {
  const out: string[] = [];
  for (const r of report.results) {
    out.push(`${r.passed ? "PASS" : "FAIL"}  ${r.title}`);
    for (const p of r.problems) out.push(`        ${p}`);
  }
  out.push(
    report.passed
      ? "All checks passed."
      : `${report.failures.length} of ${report.results.length} checks failed.`,
  );
  return out;
}
