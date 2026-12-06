/**
 * The gates a floor plan has to pass before it is worth issuing.
 *
 * Same reasoning as elevationChecks.ts: these drawings are
 * generated and sent without anyone reading them first, so the
 * checking has to be part of generating them rather than something
 * a careful person remembers to do.
 *
 * What is checked here is different, because what goes wrong on a
 * plan is different. An elevation fails by looking wrong. A plan
 * fails by being wrong in ways that look fine — a perimeter that
 * does not close, a room with no area against it, a chain of
 * figures that does not add up to the overall. Every one of those
 * reads as a finished drawing right up until somebody builds from
 * it or counts the floor area for a planning application.
 */

import { parseDxf, dxfToSvg } from "./dxfPreview.ts";
import { strokeTextWidth } from "./strokeFont.ts";
import { roomArea, type FloorPlan } from "./floorPlanModel.ts";
import type { CheckReport, CheckResult } from "./elevationChecks.ts";

const MIN_TEXT_MM = 150;
/** Part M: a corridor anyone has to get through. */
const MIN_CORRIDOR_M = 0.9;

function result(
  id: string,
  title: string,
  problems: string[],
): CheckResult {
  return { id, title, passed: !problems.length, problems };
}

/**
 * The external walls form a closed loop.
 *
 * A perimeter with a gap in it is a plan of a building that is
 * open to the weather, and it is the commonest thing a tracer
 * produces: one wall short, or two that nearly meet. It is
 * invisible at sheet scale and fatal to anything that measures
 * area off the drawing.
 */
function checkPerimeter(plans: FloorPlan[]): CheckResult {
  const problems: string[] = [];
  for (const plan of plans) {
    const ext = plan.walls.filter((w) => w.external && w.status !== "demolished");
    if (ext.length < 4) {
      problems.push(`${plan.name}: only ${ext.length} external walls`);
      continue;
    }
    const tol = 0.05;
    const ends = ext.flatMap((w) => [w.a, w.b]);

    /*
     * A corner is two ends meeting; a junction is one end landing
     * partway along another wall.
     *
     * Only counting coincident ends would report every part-width
     * rear extension as an open perimeter, because its two return
     * walls meet the existing rear wall partway along rather than
     * at its corners. That is a sound building and a false alarm,
     * and a gate that cries wolf is one that gets ignored.
     */
    const onAWall = (p: { x: number; z: number }) =>
      ext.some((w) => {
        const dx = w.b.x - w.a.x;
        const dz = w.b.z - w.a.z;
        const l2 = dx * dx + dz * dz;
        if (l2 < 1e-9) return false;
        const t = ((p.x - w.a.x) * dx + (p.z - w.a.z) * dz) / l2;
        if (t <= 0.001 || t >= 0.999) return false;
        return Math.hypot(p.x - (w.a.x + dx * t), p.z - (w.a.z + dz * t)) <= tol;
      });

    const loose = ends.filter(
      (p) =>
        ends.filter((q) => Math.hypot(p.x - q.x, p.z - q.z) <= tol).length < 2 &&
        !onAWall(p),
    );
    if (loose.length) {
      const p = loose[0];
      problems.push(
        `${plan.name}: the perimeter is open at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`,
      );
    }
  }
  return result("perimeter", "External walls form a closed loop", problems);
}

/** Wall thicknesses are ones this practice actually builds. */
function checkThickness(plans: FloorPlan[]): CheckResult {
  const problems: string[] = [];
  for (const plan of plans) {
    for (const w of plan.walls) {
      const t = w.thicknessM;
      if (w.external && (t < 0.25 || t > 0.35)) {
        problems.push(`${plan.name}: an external wall ${(t * 1000).toFixed(0)} thick`);
      }
      if (!w.external && (t < 0.075 || t > 0.2)) {
        problems.push(`${plan.name}: a partition ${(t * 1000).toFixed(0)} thick`);
      }
    }
  }
  return result("thickness", "Wall thicknesses are buildable", problems);
}

/** No room or corridor narrower than somebody can use. */
function checkClearances(plans: FloorPlan[]): CheckResult {
  const problems: string[] = [];
  for (const plan of plans) {
    for (const r of plan.rooms) {
      if (r.status === "demolished") continue;
      const w = r.x1 - r.x0;
      const d = r.z1 - r.z0;
      const narrow = Math.min(w, d);
      if (narrow < MIN_CORRIDOR_M) {
        problems.push(
          `${plan.name}: ${r.name} is only ${(narrow * 1000).toFixed(0)} across`,
        );
      }
      if (roomArea(r) < 1.2) {
        problems.push(`${plan.name}: ${r.name} is ${roomArea(r).toFixed(1)} m2`);
      }
    }
  }
  return result("clearances", "Rooms and corridors are usable widths", problems);
}

/** Every room carries its name and its area, and they do not clash. */
function checkRoomLabels(plans: FloorPlan[], dxfs: string[]): CheckResult {
  const problems: string[] = [];
  plans.forEach((plan, i) => {
    const texts = parseDxf(dxfs[i]).texts;
    for (const r of plan.rooms) {
      if (r.status === "demolished") continue;
      if (!texts.some((t) => t.value === r.name)) {
        problems.push(`${plan.name}: ${r.name} has no label`);
      }
      const want = `${roomArea(r).toFixed(1)} m2`;
      if (!texts.some((t) => t.value === want)) {
        problems.push(`${plan.name}: ${r.name} has no area against it`);
      }
    }
    // And no two labels written on top of one another.
    for (let a = 0; a < texts.length; a += 1) {
      for (let b = a + 1; b < texts.length; b += 1) {
        const dx = Math.abs(texts[a].x - texts[b].x);
        const dy = Math.abs(texts[a].y - texts[b].y);
        if (dy < 140 && dx < 400) {
          problems.push(
            `${plan.name}: "${texts[a].value}" and "${texts[b].value}" overlap`,
          );
        }
      }
    }
  });
  return result("rooms", "Every room is named with its area", problems);
}

/** The chain across the front adds up to the overall width. */
function checkDimensions(plans: FloorPlan[], dxfs: string[]): CheckResult {
  const problems: string[] = [];
  plans.forEach((plan, i) => {
    const texts = parseDxf(dxfs[i]).texts;
    const overalls = texts.filter((t) => /^\d+ overall$/.test(t.value));
    if (overalls.length < 2) {
      problems.push(`${plan.name}: ${overalls.length} overall dimensions, expected 2`);
      return;
    }
    const width = overalls.reduce((a, b) => (a.x < b.x ? a : b));
    const chain = texts
      .filter(
        (t) =>
          /^\d+$/.test(t.value) &&
          // The chain sits on the width dimension's own line.
          Math.abs(t.y - width.y) < 700 &&
          t.x < width.x + 20000,
      )
      .map((t) => Number(t.value));
    const sum = chain.reduce((a, b) => a + b, 0);
    const want = Number(width.value.split(" ")[0]);
    if (chain.length && sum !== want) {
      problems.push(`${plan.name}: ${chain.join("+")} = ${sum}, not ${want}`);
    }
    if (want !== Math.round(plan.widthM * 1000)) {
      problems.push(
        `${plan.name}: dimensioned ${want} but the model is ${Math.round(plan.widthM * 1000)}`,
      );
    }
  });
  return result("dimensions", "Dimension chains reconcile with the overall", problems);
}

/** North point and a numbered scale bar, on every plan. */
function checkNorthAndScale(plans: FloorPlan[], dxfs: string[]): CheckResult {
  const problems: string[] = [];
  plans.forEach((plan, i) => {
    const { lines, texts } = parseDxf(dxfs[i]);
    if (!texts.some((t) => t.value === "N")) {
      problems.push(`${plan.name}: no north point`);
    }
    /*
     * The same rule the elevations carry, checked the same way:
     * one bar of a round length, labelled SCALE, with a figure
     * that agrees with what it measures.
     */
    const ROUND = [1000, 2000, 5000, 10000, 20000, 50000];
    const bars = lines.filter(
      (l) =>
        l.layer === "A-ANNO-DIMS" &&
        l.y1 === l.y2 &&
        ROUND.includes(Math.round(Math.abs(l.x2 - l.x1))),
    );
    if (bars.length !== 1) {
      problems.push(`${plan.name}: ${bars.length} scale bars, expected 1`);
    } else {
      const barMm = Math.round(Math.abs(bars[0].x2 - bars[0].x1));
      if (!texts.some((t) => t.value === "SCALE")) {
        problems.push(`${plan.name}: the bar is not labelled SCALE`);
      }
      if (!texts.some((t) => t.value === String(barMm))) {
        problems.push(`${plan.name}: the bar measures ${barMm} and nothing says so`);
      }
    }
  });
  return result("north-scale", "North point and a numbered scale bar", problems);
}

/** Labels present, legible, and inside the rendered view. */
function checkLabels(plans: FloorPlan[], dxfs: string[]): CheckResult {
  const problems: string[] = [];
  plans.forEach((plan, i) => {
    const { texts } = parseDxf(dxfs[i]);
    if (!texts.length) {
      problems.push(`${plan.name}: no labels at all`);
      return;
    }
    const empty = texts.filter((t) => !t.value.trim());
    if (empty.length) problems.push(`${plan.name}: ${empty.length} empty labels`);
    const small = texts.filter((t) => t.h < MIN_TEXT_MM);
    if (small.length) {
      problems.push(`${plan.name}: ${small.length} labels under ${MIN_TEXT_MM} mm`);
    }
    const svg = dxfToSvg(dxfs[i], { width: 1200, height: 900, theme: "paper" });
    const vb = /viewBox="([^"]+)"/.exec(svg);
    if (!vb) {
      problems.push(`${plan.name}: the SVG has no viewBox`);
      return;
    }
    if (!svg.includes("<polyline")) problems.push(`${plan.name}: nothing drawn`);
    const [vx, vy, vw, vh] = vb[1].split(" ").map(Number);
    for (const t of texts) {
      const x1 = t.x + strokeTextWidth(t.value, t.h);
      if (t.x < vx || x1 > vx + vw || -t.y - t.h * 0.75 < vy || -t.y + t.h * 0.25 > vy + vh) {
        problems.push(`${plan.name}: "${t.value}" falls outside the view`);
      }
    }
  });
  return result("labels", "Labels present, legible and inside the view", problems);
}

/** The DXF opens with our layers and the lineweight hierarchy. */
function checkDxf(plans: FloorPlan[], dxfs: string[]): CheckResult {
  const problems: string[] = [];
  plans.forEach((plan, i) => {
    const dxf = dxfs[i];
    if (!dxf.startsWith("0\nSECTION")) problems.push(`${plan.name}: no opening section`);
    if (!dxf.trimEnd().endsWith("EOF")) problems.push(`${plan.name}: no EOF`);
    if (!/\$INSUNITS\n70\n4/.test(dxf)) problems.push(`${plan.name}: not in millimetres`);
    for (const layer of ["A-WALL-EXTR", "A-DOOR", "A-ANNO-DIMS", "A-ANNO-TEXT"]) {
      if (!dxf.includes(`2\n${layer}`)) problems.push(`${plan.name}: ${layer} missing`);
    }
    if (!/370\n50/.test(dxf)) problems.push(`${plan.name}: no 0.50 mm lineweight`);
    const { lines } = parseDxf(dxf);
    if (lines.length < 80) problems.push(`${plan.name}: only ${lines.length} lines`);
  });
  return result("dxf", "DXF opens with the layer table and lineweights", problems);
}

/**
 * Nothing left over from the sheet the plan was traced off.
 *
 * A wall run far outside the building, or one that touches
 * nothing, is almost always the title-block grid or a room-name
 * underline that survived the cleanup.
 */
function checkNoStrays(plans: FloorPlan[]): CheckResult {
  const problems: string[] = [];
  for (const plan of plans) {
    const xs = plan.walls.flatMap((w) => [w.a.x, w.b.x]);
    const zs = plan.walls.flatMap((w) => [w.a.z, w.b.z]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const z0 = Math.min(...zs);
    const z1 = Math.max(...zs);
    if (x1 - x0 > plan.widthM * 1.5 + 1) {
      problems.push(
        `${plan.name}: walls span ${(x1 - x0).toFixed(1)} m across a ${plan.widthM} m building`,
      );
    }
    if (z1 - z0 > plan.depthM * 1.5 + 1) {
      problems.push(
        `${plan.name}: walls span ${(z1 - z0).toFixed(1)} m deep on a ${plan.depthM} m building`,
      );
    }
  }
  return result("strays", "No stray traces from the sheet", problems);
}

/** Run every gate over a set of plans and their DXFs. */
export function checkFloorPlans(plans: FloorPlan[], dxfs: string[]): CheckReport {
  const results = [
    checkPerimeter(plans),
    checkThickness(plans),
    checkClearances(plans),
    checkRoomLabels(plans, dxfs),
    checkDimensions(plans, dxfs),
    checkNorthAndScale(plans, dxfs),
    checkLabels(plans, dxfs),
    checkDxf(plans, dxfs),
    checkNoStrays(plans),
  ];
  const failures = results.filter((r) => !r.passed);
  return { results, failures, passed: !failures.length };
}
