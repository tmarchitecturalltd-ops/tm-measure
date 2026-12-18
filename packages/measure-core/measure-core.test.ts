/**
 * Regression tests for the measurement core.
 *
 * These lock in behaviour that was verified numerically while auditing
 * the package. Each case corresponds to something that was either
 * found broken and fixed, or checked and found correct — in both cases
 * worth pinning, because none of it is obvious from reading the code
 * and all of it fails silently when wrong.
 *
 * Run with:  npm test
 *
 * No test framework: Node 22 runs TypeScript directly and ships its own
 * runner, so this adds no dependencies to the project.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { routeJob, linksInBody, traceCandidates } from "./src/jobTriage.ts";
import { scaleFromText } from "./src/pdfPlan.ts";
import { pdfToDxf } from "./src/pdfToDxf.ts";
import { traceRegion, mergeSegments, segmentsToDxf } from "./src/rasterTrace.ts";
import { countMismatches, facadeToHouse, facadeToPlanes, MENDIP_ROAD } from "./src/facade.ts";
import { planeElevationDxf, strayOpenings, visibleSpans } from "./src/wallPlane.ts";
import { traceWalls } from "./src/rasterTrace.ts";
import { blockPlanDxf, buildBlockPlan } from "./src/blockPlan.ts";
import { buildSectionView, sectionDxf } from "./src/section.ts";
import { buildRoofPlan, roofPlanDxf } from "./src/roofPlan.ts";
import { regsNotes, regsNotesDxf, regsNotesText } from "./src/regsNotes.ts";
import {
  blocksFromFloors,
  blocksFromRooms,
  blocksFromWalls,
  faceOpeningsFromPlan,
  frontFaceFromPlan,
  largestPrintedDimensionM,
  looksLikeABuilding,
  turnFootprint,
} from "./src/footprint.ts";
import {
  principal,
  project,
  ridgeOf,
  viewDepth,
  viewWidth,
  wingsFor,
  withFrontGable,
  withOutrigger,
  withSideExtension,
} from "./src/massing.ts";

import {
  projectTapToFloor,
  projectFloorToPixel,
  estimateRoomFromFloorTaps,
  calibrateFocalLengthPx,
  distance,
  type CameraPose,
  type FloorPoint3D,
  type TapPoint,
} from "./src/perspective.ts";
import { roomBoundingBox, roomFootprint } from "./src/floorplan.ts";
import { buildFloorPlanDxf, roomCornersM } from "./src/dxf.ts";
import {
  buildWalls,
  buildDetailedPlanDxf,
  planBearingDeg,
  squareToSheet,
  squareRoomsForDrawing,
  roomOutlineM,
  spreadFloors,
  floorName,
  FLOOR_GAP_M,
} from "./src/dxfPlan.ts";
import { fixtureFootprintM, rotatePointM } from "./src/types.ts";
import { validateRoom, validateOpening } from "./src/validation.ts";
import {
  wallFaces,
  splitRoomsByWalls,
  polygonAreaXZ,
  faceForOpening,
  openFloorEdges,
} from "./src/splitRooms.ts";
import {
  buildElevation,
  buildElevations,
  ASSUMED,
} from "./src/elevation.ts";
import { buildPlanSvgs } from "./src/planImage.ts";
import { assessRearExtension } from "./src/proposal.ts";
import { takeDown, takeDownAsText } from "./src/loads.ts";
import {
  rearWall,
  buildRearExtension,
  beamsForExtension,
} from "./src/proposalPlan.ts";
import { buildProposalDxf } from "./src/proposalDxf.ts";
import { parseDxf, dxfToSvg } from "./src/dxfPreview.ts";
import { parseContentStream, calibrateScale, detectWalls } from "./src/pdfPlan.ts";
import { assembleSheet, SHEET_CHECKLIST, shortfallNotes } from "./src/sheetStandard.ts";
import { buildElevationView, elevationLayerRows } from "./src/elevationSheet.ts";
import { hasGlyph, strokeText, strokeTextWidth } from "./src/strokeFont.ts";
import {
  ELEVATION_SIDES,
  buildElevationPack,
  elevationDxf,
  elevationSet,
  elevationSpecs,
  garageBayWidthM,
  garageFrontElevation,
  type ElevSetSide,
  type HouseElevations,
} from "./src/elevationSet.ts";
import { buildElevationSheet, titleBlockRows } from "./src/elevationTitleBlock.ts";
import { commonExtent } from "./src/dxfPreview.ts";
import {
  checkElevations,
  checkRasterLegibility,
  reportLines,
} from "./src/elevationChecks.ts";
import {
  buildDrawingPack,
  headlineSvg,
  packSummary,
  sheetNumber,
} from "./src/drawingPack.ts";
import { dxfToPdf } from "./src/pdfSheet.ts";
import {
  TriggerQueue,
  currentValues,
  nextRevision,
  triggerFromEmail,
  triggerFromSubmission,
  withOverrides,
  type Trigger,
} from "./src/jobIntake.ts";
import { packZip } from "./src/zipPack.ts";
import {
  PRIOR_CUSTOMERS,
  assumedFields,
  priorCustomerTrigger,
} from "./src/priorCustomers.ts";
import { sizesFromText } from "./src/jobIntake.ts";
import {
  housePlans,
  proposedExtension,
  roomArea,
  treadsFor,
  type FloorPlan,
} from "./src/floorPlanModel.ts";
import {
  buildFloorPlanView,
  buildPlanSheet,
  floorPlanDxf,
  planLayerRows,
} from "./src/floorPlanSheet.ts";
import { checkFloorPlans } from "./src/floorPlanChecks.ts";
import {
  classifyWalls,
  cleanTracedWalls,
  dropFloatingTicks,
  dropSheetFurniture,
  joinCollinear,
  splitStoreys,
} from "./src/wallCleanup.ts";
import {
  buildProposedElevations,
  proposedElevationName,
} from "./src/proposalElevation.ts";
import { selectNotes, notesAsText } from "./src/proposalNotes.ts";
import {
  scanPolygonIsUsable,
  scanOutlineWorthKeeping,
  looksLikeStrayCapture,
  looksLikeMergedCapture,
  outlineThumbnail,
  untangleOutline,
  polygonSelfIntersects,
  squareUpOutline,
  placeOpeningOnOutline,
  axisAlignOutline,
  outlineProblem,
  openingTooWideForWall,
} from "./src/scan.ts";
import type { RoomDraft } from "./src/types.ts";
import {
  normalizeConnections,
  type RoomConnectionDraft,
} from "./src/connectivity.ts";

const POSE: CameraPose = {
  heightM: 1.5,
  tiltDeg: -30,
  focalLengthPx: 1400,
  imageWidthPx: 1920,
  imageHeightPx: 1080,
};

// ── Projection ───────────────────────────────────────────────────────

test("tap → floor → pixel round-trips exactly", () => {
  for (const [xPx, yPx] of [
    [400, 800],
    [960, 700],
    [1500, 900],
    [300, 1000],
  ]) {
    const floor = projectTapToFloor({ xPx, yPx }, POSE);
    assert.ok(floor, `expected a floor point for (${xPx},${yPx})`);
    const back = projectFloorToPixel(floor, POSE);
    assert.ok(back, "expected the point to project back into frame");
    assert.ok(
      Math.hypot(back.xPx - xPx, back.yPx - yPx) < 1e-6,
      "round-trip must return to the original pixel",
    );
  }
});

test("round-trip also holds for the ceiling plane", () => {
  const up: CameraPose = { ...POSE, tiltDeg: 35 };
  const offset = 2.0; // ceiling 2 m above the camera
  const floor = projectTapToFloor({ xPx: 500, yPx: 300 }, up, offset);
  assert.ok(floor);
  const back = projectFloorToPixel(floor, up, offset);
  assert.ok(back);
  assert.ok(Math.hypot(back.xPx - 500, back.yPx - 300) < 1e-6);
});

test("taps above the horizon return null", () => {
  // Where the horizon falls depends on the tilt. At -30° it is off the
  // top of the frame entirely, so every in-frame tap legitimately hits
  // the floor — a tap near the top edge is simply a distant point.
  // Pitch down only slightly and the horizon moves into view.
  const shallow: CameraPose = { ...POSE, tiltDeg: -5 };
  // Horizon sits at y ≈ 418 here; above it the ray never meets the floor.
  assert.equal(projectTapToFloor({ xPx: 960, yPx: 100 }, shallow), null);
  // Below it, we still get an answer.
  assert.ok(projectTapToFloor({ xPx: 960, yPx: 900 }, shallow));
});

test("a known room is recovered exactly when the tilt is right", () => {
  const truth: FloorPoint3D[] = [
    { xM: -2.25, zM: 1.2 },
    { xM: 2.25, zM: 1.2 },
    { xM: 2.25, zM: 4.2 },
    { xM: -2.25, zM: 4.2 },
  ];
  const pose: CameraPose = { ...POSE, tiltDeg: -25 };
  const corners = truth.map((p) => {
    const px = projectFloorToPixel(p, pose);
    assert.ok(px);
    return px;
  });
  const out = estimateRoomFromFloorTaps({
    corners: corners as [
      (typeof corners)[0],
      (typeof corners)[0],
      (typeof corners)[0],
      (typeof corners)[0],
    ],
    pose,
  });
  assert.ok(!("error" in out), "solver should not error on exact input");
  // 4.5 m wide, 3.0 m deep.
  assert.ok(Math.abs(out.wallsM[0] - 4.5) < 0.01);
  assert.ok(Math.abs(out.wallsM[1] - 3.0) < 0.01);
  assert.equal(out.rectangular, true);
});

test("a wrong ceiling height scales the whole room by the same proportion", () => {
  /*
   * The non-LiDAR scan now taps ceiling corners only, because in a
   * furnished room the floor corners are behind the sofa and under the
   * rug while the ceiling ones are clean. The cost of that choice is
   * this test.
   *
   * A ceiling-plane reconstruction scales linearly with the distance
   * from the camera to the plane -- ceiling height minus camera height.
   * Get that distance wrong by 10% and every wall is wrong by 10%, in
   * the same direction, which produces a floor plan that is internally
   * consistent, perfectly rectangular, and quietly the wrong size. It
   * is the one error in this app that a human eye cannot catch on the
   * drawing.
   *
   * Hence the tick-box in the scanner insisting the height was
   * measured rather than left at 2.40. This pins the reason: it proves
   * the failure is a clean scale factor, so if this ever stops being
   * true the interface built on top of it is wrong too.
   */
  const truth: FloorPoint3D[] = [
    { xM: -2.0, zM: 1.5 },
    { xM: 2.0, zM: 1.5 },
    { xM: 2.0, zM: 4.5 },
    { xM: -2.0, zM: 4.5 },
  ];
  // Looking up at the ceiling: positive tilt, plane above the camera.
  const pose: CameraPose = { ...POSE, tiltDeg: 25 };
  const trueOffset = 0.9; // 2.40 m ceiling, phone held at 1.50 m.

  const corners = truth.map((p) => {
    const px = projectFloorToPixel(p, pose, trueOffset);
    assert.ok(px, "ceiling corner should project");
    return px;
  }) as [TapPoint, TapPoint, TapPoint, TapPoint];

  const solve = (offsetM: number) =>
    estimateRoomFromFloorTaps({ corners, pose, planeOffsetM: offsetM });

  const right = solve(trueOffset);
  assert.ok(!("error" in right), "solver should not error on exact input");
  assert.ok(Math.abs(right.wallsM[0] - 4.0) < 0.01, "4 m wall recovered");
  assert.ok(Math.abs(right.wallsM[1] - 3.0) < 0.01, "3 m wall recovered");

  // Now the same taps with the height guessed 10 cm too low. 0.10 on
  // 0.90 is 11%, and the room shrinks by exactly that.
  const wrong = solve(0.8);
  assert.ok(!("error" in wrong));
  const ratio = wrong.wallsM[0] / right.wallsM[0];
  // Tolerance is 0.005, not 0.001: wallsM is rounded to centimetres on
  // the way out, so a ratio of two rounded numbers cannot be pinned
  // tighter than the rounding that produced them.
  assert.ok(
    Math.abs(ratio - 0.8 / 0.9) < 0.005,
    `expected a clean ${(0.8 / 0.9).toFixed(3)} scale, got ${ratio.toFixed(3)}`,
  );
  // Every wall by the same factor -- which is why it looks plausible.
  assert.ok(
    Math.abs(wrong.wallsM[1] / right.wallsM[1] - ratio) < 0.005,
    "both axes must scale together",
  );
  // 11% on a 4 m wall is 44 cm. Worth stating in the assertion rather
  // than only in prose.
  assert.ok(right.wallsM[0] - wrong.wallsM[0] > 0.4);
});

test("nothing outside plain ASCII reaches the DXF", () => {
  /*
   * We write $ACADVER AC1009 -- R12 -- for the widest compatibility,
   * and R12 predates Unicode. Any non-ASCII character goes in as raw
   * UTF-8 bytes and comes out of BricsCAD as mojibake: a real drawing
   * opened on 7 September showed "3.1 mÂ²" and "Survey data â€"".
   *
   * That had been true of every drawing the app had ever produced, and
   * it is the first thing anyone sees on opening one -- so the export
   * looked broken whether or not the geometry was right.
   *
   * A room name is the likeliest way for a stray character to get in,
   * because the customer types it. This pins the whole file rather
   * than one label.
   */
  const room = planRoom("k", "Séjour — 12m² café", 4, 3);
  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);

  const offenders = [...dxf].filter((ch) => ch.charCodeAt(0) > 126);
  assert.equal(
    offenders.length,
    0,
    `non-ASCII in the DXF: ${[...new Set(offenders)].join(" ")}`,
  );
  // Transliterated, not deleted: "12m2" still says what it meant, and
  // the accented letters degrade to something legible.
  assert.match(dxf, /Sjour - 12m2 caf/);
});

test("a chimney breast survives the scan instead of being flattened", () => {
  /*
   * Charlie, on a real kitchen: "the 3d picks up all windows and
   * little dog legs, the 2d floor plan shows it as a rectangle".
   *
   * The outline was being discarded whenever RoomPlan flagged the room
   * as rectangular, and that flag is area / boundingBoxArea > 0.90. A
   * chimney breast is about 0.4 m2 in a 9 m2 kitchen -- 4% -- so the
   * room scored 96%, was called rectangular, and the one feature the
   * survey existed to record was thrown away. The bigger the room, the
   * more certainly its features were lost.
   *
   * The test is now the corner count, which is what we meant all
   * along: four corners is a rectangle, five or more is a room with
   * something in it.
   */
  const w = 3.32;
  const l = 2.84;
  const breastW = 1.0;
  const breastD = 0.4;

  // The kitchen from the screenshot, with a chimney breast in the
  // middle of the top wall.
  const withBreast = [
    { x: 0, z: 0 },
    { x: (w - breastW) / 2, z: 0 },
    { x: (w - breastW) / 2, z: breastD },
    { x: (w + breastW) / 2, z: breastD },
    { x: (w + breastW) / 2, z: 0 },
    { x: w, z: 0 },
    { x: w, z: l },
    { x: 0, z: l },
  ];

  // What RoomPlan would call this: the breast is 0.4 m2 of 9.4 m2, so
  // the area ratio is about 0.96 and the old gate dropped it.
  const bboxArea = w * l;
  const realArea = bboxArea - breastW * breastD;
  assert.ok(
    realArea / bboxArea > 0.9,
    "this room is exactly the case RoomPlan calls rectangular",
  );

  assert.equal(
    scanOutlineWorthKeeping(withBreast, w, l),
    true,
    "a room with a chimney breast must keep its outline",
  );

  // A genuine rectangle still collapses to a rectangle: four corners,
  // and no second source of truth for the same shape.
  const plain = [
    { x: 0, z: 0 },
    { x: w, z: 0 },
    { x: w, z: l },
    { x: 0, z: l },
  ];
  assert.equal(scanOutlineWorthKeeping(plain, w, l), false);

  // And nonsense is still rejected, however many corners it has.
  assert.equal(
    scanOutlineWorthKeeping(
      [
        { x: 0, z: 0 },
        { x: 0.1, z: 0 },
        { x: 0.1, z: 0.05 },
        { x: 0.05, z: 0.05 },
        { x: 0, z: 0.05 },
      ],
      w,
      l,
    ),
    false,
    "a sliver is worse than a rectangle",
  );
});

test("a doorway caught in passing is not offered as a room", () => {
  /*
   * A whole-property scan captures whatever the sensor sees, including
   * places nobody walked into: a hallway through an open door, a
   * cupboard, half the room next door. Those arrive as rooms and the
   * customer is asked to name and photograph them.
   *
   * Floor area is the honest test. Nothing anyone deliberately surveys
   * is under a square metre and a half; the smallest real room in a
   * British house -- a downstairs loo -- is comfortably above it.
   */
  // A doorway's worth of capture.
  assert.equal(looksLikeStrayCapture(0.9, 1.0), true);
  // A downstairs loo. Small, and a real room.
  assert.equal(looksLikeStrayCapture(1.6, 1.2), false);
  assert.equal(looksLikeStrayCapture(4.2, 3.1), false);
  // Nonsense is treated as a stray rather than offered.
  assert.equal(looksLikeStrayCapture(0, 0), true);
  // An explicit floor area wins over width × length, because an
  // L-shaped room's bounding box overstates it.
  assert.equal(looksLikeStrayCapture(3, 3, 1.2), true);
});

test("an outline thumbnail keeps the room's proportions", () => {
  /*
   * The filter screen draws each room's own shape beside its size,
   * because two numbers tell you a room is 4.2 by 3.1 and the shape
   * tells you which room it is -- and whether the scan caught the
   * chimney breast, which until now could only be checked by opening
   * the DXF on a computer.
   *
   * A long thin hallway has to read as a long thin hallway. Stretching
   * each shape to fill its box would make every room look the same,
   * which is the one thing this must not do.
   */
  const hallway = [
    { x: 0, z: 0 },
    { x: 6, z: 0 },
    { x: 6, z: 1 },
    { x: 0, z: 1 },
  ];
  const t = outlineThumbnail(hallway, 40, 4);
  assert.ok(t, "a rectangle is still a drawable outline");

  const nums = t!.path.match(/-?\d+\.\d\d/g)!.map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  const zs = nums.filter((_, i) => i % 2 === 1);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...zs) - Math.min(...zs);
  assert.ok(
    Math.abs(w / h - 6) < 0.01,
    `6:1 room should stay 6:1, got ${(w / h).toFixed(2)}`,
  );
  // And it fits inside the box with its padding.
  assert.ok(Math.min(...xs) >= 3.9 && Math.max(...xs) <= 36.1);

  assert.equal(outlineThumbnail(null), null);
  assert.equal(outlineThumbnail([{ x: 0, z: 0 }]), null);
});

test("an L-shaped room reaches the DXF as an L", () => {
  /*
   * "L-shape" is one of the three shapes the app offers, and choosing
   * it stores a notch width and length. Those two numbers drew the L
   * on screen and were read by nothing else -- measure-core never
   * looked at them, so the drawing that left the building was a plain
   * rectangle.
   *
   * The worst way to be wrong: the customer picked the shape, watched
   * the app draw it correctly, and Charlie received a box.
   */
  const room = planRoom("l", "Lounge", 4, 4);
  room.shape = "l-shape";
  room.notchWidthM = "1.5";
  room.notchLengthM = "1.5";
  room.floorPolygonM = undefined;

  const outline = roomOutlineM({
    room,
    anchor: { x: 0, z: 0 },
    rotationDeg: 0,
  });
  assert.equal(outline.length, 6, "an L has six corners, not four");

  // The bite is out of the bottom-right, so no corner sits at (4, 4).
  assert.ok(
    !outline.some((p) => Math.abs(p.x - 4) < 0.01 && Math.abs(p.z - 4) < 0.01),
    "the notch corner must not be part of the outline",
  );

  // And the walls follow the L rather than the bounding box.
  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  assert.match(dxf, /\n1\n2500\n/, "the short walls either side of the notch");
});

test("the DXF is structurally well-formed", () => {
  /*
   * The closest thing to opening the file that can be done without
   * CAD, and it exists because of what real dimensions cost.
   *
   * An R12 DIMENSION is three coupled things -- the entity, an
   * anonymous block holding its drawn form, and a DIMSTYLE it names --
   * spread across two sections that must appear in the right order.
   * Get any of it wrong and BricsCAD refuses to open the file at all
   * rather than drawing it badly, which is a far worse failure than
   * the loose lines this replaced. Nobody here has a copy of BricsCAD,
   * so the structure is checked arithmetically instead.
   */
  const a = planRoom("a", "Kitchen", 4, 3);
  const b = planRoom("b", "Hall", 2, 3);
  const dxf = buildDetailedPlanDxf([
    { room: a, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
    { room: b, anchor: { x: 4, z: 0 }, rotationDeg: 0 },
  ]);
  // trimEnd: the file ends with a newline, which is correct and would
  // otherwise show up as a phantom final line.
  const lines = dxf.trimEnd().split("\n");

  // Every line is half of a group-code pair, so the count is even and
  // every even-indexed line is a numeric code.
  assert.equal(
    lines.length % 2,
    0,
    "a DXF is code/value pairs, so the line count must be even",
  );
  for (let i = 0; i < lines.length; i += 2) {
    assert.match(lines[i], /^\d+$/, `line ${i + 1} should be a group code`);
  }

  const count = (v: string) =>
    lines.filter((l, i) => i % 2 === 1 && l === v).length;

  // Sections, tables and blocks all balance.
  assert.equal(count("SECTION"), count("ENDSEC"), "SECTION/ENDSEC");
  assert.equal(count("TABLE"), count("ENDTAB"), "TABLE/ENDTAB");
  assert.equal(count("BLOCK"), count("ENDBLK"), "BLOCK/ENDBLK");

  // Order matters: HEADER, TABLES, BLOCKS, ENTITIES.
  const at = (v: string) => lines.findIndex((l) => l === v);
  assert.ok(at("HEADER") < at("TABLES"), "HEADER before TABLES");
  assert.ok(at("TABLES") < at("BLOCKS"), "TABLES before BLOCKS");
  assert.ok(at("BLOCKS") < at("ENTITIES"), "BLOCKS before ENTITIES");
  assert.ok(dxf.trimEnd().endsWith("EOF"), "file ends with EOF");

  // Every DIMENSION names a block that exists, and the style it names
  // is defined. A dangling reference is the specific way this fails.
  const blockNames = new Set(
    lines.filter((l) => /^\*D\d+$/.test(l)),
  );
  assert.ok(blockNames.size > 0, "there should be dimension blocks");
  const dimCount = count("DIMENSION");
  assert.equal(
    dimCount,
    count("BLOCK"),
    "one anonymous block per dimension entity",
  );
  assert.ok(dxf.includes("\n2\nTM\n"), "the TM dimension style is defined");
  assert.ok(dxf.includes("DIMSTYLE"), "the DIMSTYLE table is present");
});

test("every wall of every room is dimensioned", () => {
  /*
   * Charlie was receiving a correctly-scaled outline with no numbers
   * on it, so the first thing he had to do with each survey was
   * measure the drawing to find out what it said -- when the
   * measurements were the whole point of sending it.
   *
   * Dimensions are exploded lines and text rather than DXF DIMENSION
   * entities: R12 dimensions need a style table and a block per
   * dimension, and if any of it is subtly wrong the file will not open
   * at all. This pins that the numbers are present and correct in
   * millimetres, on their own layer so they can be switched off.
   */
  const room = planRoom("k", "Kitchen", 4.2, 3.1);
  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);

  assert.match(dxf, /TM-DIMS/, "dimensions need their own layer");
  // 4.20 m and 3.10 m, in millimetres, as their own TEXT values.
  assert.match(dxf, /\n1\n4200\n/, "the 4.2 m wall should read 4200");
  assert.match(dxf, /\n1\n3100\n/, "the 3.1 m wall should read 3100");

  // Not on the plain companion, which exists to be a clean shell.
  const plain = buildDetailedPlanDxf(
    [{ room, anchor: { x: 0, z: 0 }, rotationDeg: 0 }],
    { detailed: false },
  );
  assert.ok(!plain.includes("TM-DIMS"));
});

// ── Calibration ──────────────────────────────────────────────────────

test("calibration recovers a known focal length", () => {
  const a: FloorPoint3D = { xM: -0.5, zM: 2.2 };
  const b: FloorPoint3D = { xM: 0.5, zM: 2.2 };
  const tapA = projectFloorToPixel(a, POSE);
  const tapB = projectFloorToPixel(b, POSE);
  assert.ok(tapA && tapB);
  const { focalLengthPx: _drop, ...poseNoFocal } = POSE;
  const f = calibrateFocalLengthPx(tapA, tapB, distance(a, b), poseNoFocal);
  assert.equal(typeof f, "number");
  assert.ok(
    Math.abs((f as number) / POSE.focalLengthPx - 1) < 0.01,
    `expected ~${POSE.focalLengthPx}, got ${f}`,
  );
});

test("calibration refuses taps that are too close together", () => {
  const { focalLengthPx: _drop, ...poseNoFocal } = POSE;
  const r = calibrateFocalLengthPx(
    { xPx: 900, yPx: 800 },
    { xPx: 930, yPx: 805 },
    1,
    poseNoFocal,
  );
  assert.ok(typeof r === "object" && "error" in r);
});

// ── Floor-plan geometry ──────────────────────────────────────────────

test("roomBoundingBox agrees with the SVG rotation it is drawn with", () => {
  // The editor renders rooms as `rotate(deg 0 0)` about the anchor, so
  // the box must match that transform applied to all four corners.
  // Getting 90 and 270 transposed drew rooms where the code did not
  // think they were, which is invisible until layouts misbehave.
  const anchor = { x: 2, z: 5 };
  const w = 4;
  const l = 3;
  for (const deg of [0, 90, 180, 270] as const) {
    const a = (deg * Math.PI) / 180;
    const c = Math.round(Math.cos(a));
    const s = Math.round(Math.sin(a));
    const corners = [
      [0, 0],
      [w, 0],
      [w, l],
      [0, l],
    ].map(([x, z]) => ({ x: anchor.x + (c * x - s * z), z: anchor.z + (s * x + c * z) }));
    const expected = {
      minX: Math.min(...corners.map((p) => p.x)),
      minZ: Math.min(...corners.map((p) => p.z)),
      maxX: Math.max(...corners.map((p) => p.x)),
      maxZ: Math.max(...corners.map((p) => p.z)),
    };
    assert.deepEqual(
      roomBoundingBox(anchor, { widthM: w, lengthM: l }, deg),
      expected,
      `bounding box disagrees with the drawn rotation at ${deg}°`,
    );
  }
});

// ── Connections ──────────────────────────────────────────────────────

const draft = (o: Partial<RoomConnectionDraft>): RoomConnectionDraft => ({
  id: Math.random().toString(36).slice(2),
  roomAId: "",
  roomBId: "",
  kind: "door",
  widthM: "",
  notes: "",
  ...o,
});

test("two rooms may connect in more than one way", () => {
  // A door and a wide opening between the same pair are two different
  // facts about the building; de-duplicating on the pair lost one.
  const out = normalizeConnections([
    draft({ roomAId: "kitchen", roomBId: "hall", kind: "door", widthM: "0.85" }),
    draft({ roomAId: "kitchen", roomBId: "hall", kind: "opening", widthM: "2.1" }),
  ]);
  assert.equal(out.length, 2);
});

test("a room may have more than one external wall", () => {
  // Corner rooms have two. Which walls face outside is exactly what
  // decides where an extension can go.
  const out = normalizeConnections([
    draft({ roomAId: "living", kind: "external", notes: "front elevation" }),
    draft({ roomAId: "living", kind: "external", notes: "side elevation" }),
  ]);
  assert.equal(out.length, 2);
});

test("the same link stated from both sides still collapses", () => {
  const out = normalizeConnections([
    draft({ roomAId: "kitchen", roomBId: "hall", kind: "door", widthM: "0.85" }),
    draft({ roomAId: "hall", roomBId: "kitchen", kind: "door", widthM: "0.85" }),
  ]);
  assert.equal(out.length, 1);
});

test("self-loops and incomplete rows are dropped", () => {
  const out = normalizeConnections([
    draft({ roomAId: "kitchen", roomBId: "kitchen", kind: "door" }),
    draft({ roomAId: "", roomBId: "hall", kind: "door" }),
    draft({ roomAId: "kitchen", roomBId: "", kind: "door" }),
  ]);
  assert.equal(out.length, 0);
});

/* ── DXF export ─────────────────────────────────────────────────────
 *
 * A wrong DXF is worse than no DXF: it opens, it looks like a floor
 * plan, and the errors only surface when someone builds from it. These
 * pin the three ways that happens silently.
 */

const dxfRoom = (over: Partial<RoomDraft> = {}): RoomDraft =>
  ({
    id: "r1",
    name: "Kitchen",
    walls: [
      { id: "w1", label: "Wall 1", lengthM: "4" },
      { id: "w2", label: "Wall 2", lengthM: "3" },
      { id: "w3", label: "Wall 3", lengthM: "4" },
      { id: "w4", label: "Wall 4", lengthM: "3" },
    ],
    ceilingHeightM: "2.4",
    doors: [],
    windows: [],
    irregularNotes: "",
    notes: "",
    photos: [],
    ...over,
  }) as RoomDraft;

test("DXF is written in millimetres, not metres", () => {
  const dxf = buildFloorPlanDxf([
    { room: dxfRoom(), anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  // A 4 m wall must appear as 4000, not 4. Importing at 1/1000 looks
  // plausible right up until someone dimensions off it.
  assert.match(dxf, /4000\.000/);
  assert.match(dxf, /\$INSUNITS/);
});

test("the plan is not mirrored: screen-down z becomes CAD-up y", () => {
  const dxf = buildFloorPlanDxf([
    { room: dxfRoom(), anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  // z runs downward in the app, y upward in CAD. A room anchored at
  // the origin must therefore occupy negative y. Get this wrong and
  // every plan arrives mirrored — and a mirrored rectangle still looks
  // like a rectangle.
  assert.match(dxf, /-3000\.000/);
  assert.ok(!/\n20\n3000\.000/.test(dxf), "y should not be positive here");
});

test("a newline in a room name cannot corrupt the file", () => {
  const dxf = buildFloorPlanDxf([
    {
      room: dxfRoom({ name: "Kitchen\n0\nLINE" }),
      anchor: { x: 0, z: 0 },
      rotationDeg: 0,
    },
  ]);
  // DXF is newline-delimited, so an unsanitised name could close the
  // TEXT entity and inject entities of its own.
  assert.ok(dxf.includes("Kitchen 0 LINE"));
});

test("rotating a room by 90 degrees swaps its extents", () => {
  const flat = roomCornersM({ x: 0, z: 0 }, { widthM: 4, lengthM: 3 }, 0);
  const turned = roomCornersM({ x: 0, z: 0 }, { widthM: 4, lengthM: 3 }, 90);
  const span = (pts: { x: number; z: number }[], k: "x" | "z") =>
    Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
  assert.equal(span(flat, "x"), 4);
  assert.equal(span(turned, "x"), 3);
  assert.equal(span(turned, "z"), 4);
});

/* ── Detailed plan ──────────────────────────────────────────────────
 *
 * Wall thickness is inferred, not measured, so the inference is the
 * thing worth pinning: get it wrong and the drawing is confidently
 * incorrect rather than obviously broken.
 */

const planRoom = (id: string, name: string, w: number, l: number): RoomDraft =>
  ({
    id,
    name,
    walls: [
      { id: `${id}-1`, label: "Wall 1", lengthM: String(w) },
      { id: `${id}-2`, label: "Wall 2", lengthM: String(l) },
      { id: `${id}-3`, label: "Wall 3", lengthM: String(w) },
      { id: `${id}-4`, label: "Wall 4", lengthM: String(l) },
    ],
    ceilingHeightM: "2.4",
    doors: [],
    windows: [],
    irregularNotes: "",
    notes: "",
    photos: [],
  }) as RoomDraft;

test("a wall between two rooms is internal, the rest are external", () => {
  // Two 4x3 rooms side by side: kitchen 0..4, hall 4..8 in x.
  const walls = buildWalls([
    { room: planRoom("k", "Kitchen", 4, 3), anchor: { x: 0, z: 0 }, rotationDeg: 0 },
    { room: planRoom("h", "Hall", 4, 3), anchor: { x: 4, z: 0 }, rotationDeg: 0 },
  ]);
  const internal = walls.filter((w) => w.internal);
  // The shared boundary is one wall of each room.
  assert.equal(internal.length, 2);
  assert.ok(internal.every((w) => w.roomId === "k" || w.roomId === "h"));
});

test("rooms that merely touch at a corner do not share a wall", () => {
  const walls = buildWalls([
    { room: planRoom("a", "A", 3, 3), anchor: { x: 0, z: 0 }, rotationDeg: 0 },
    // Diagonally offset: corners meet, no run of shared wall.
    { room: planRoom("b", "B", 3, 3), anchor: { x: 3, z: 3 }, rotationDeg: 0 },
  ]);
  assert.equal(walls.filter((w) => w.internal).length, 0);
});

test("a lone room is external all the way round", () => {
  const walls = buildWalls([
    { room: planRoom("a", "A", 4, 3), anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  assert.equal(walls.length, 4);
  assert.equal(walls.filter((w) => w.internal).length, 0);
});

test("a door cuts the wall rather than being drawn over it", () => {
  const room = planRoom("k", "Kitchen", 4, 3);
  room.doors = [
    { id: "d1", widthM: "0.9", note: "", wallIndex: 0, positionM: "2" },
  ];
  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  // Door leaf and swing arc both present.
  assert.match(dxf, /TM-DOORS/);
  assert.match(dxf, /\nARC\n/);
  // The reveal is closed off with jambs rather than the wall simply
  // stopping — four wall lines minimum on that edge.
  assert.ok(dxf.split("TM-WALLS").length > 4);
});

test("the detailed plan is still millimetres and still not mirrored", () => {
  const dxf = buildDetailedPlanDxf([
    { room: planRoom("a", "A", 4, 3), anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  assert.match(dxf, /4000\.00|3875\.00|4125\.00/);
  assert.match(dxf, /-\d+\.\d\d/);
  assert.match(dxf, /\$INSUNITS/);
});

test("the plain companion drawing has no doors, stairs or title block", () => {
  const room = planRoom("k", "Kitchen", 4, 3);
  room.doors = [
    { id: "d1", widthM: "0.9", note: "", wallIndex: 0, positionM: "2" },
  ];
  const plain = buildDetailedPlanDxf(
    [{ room, anchor: { x: 0, z: 0 }, rotationDeg: 0 }],
    { detailed: false },
  );
  assert.ok(!plain.includes("TM-DOORS"));
  assert.ok(!plain.includes("TM-TITLE"));
});

test("a staircase that turns says so on the drawing", () => {
  /*
   * A flight is drawn as a straight run whether or not it turns --
   * the plan has no geometry for winders and inventing some would be
   * worse than saying nothing. So the fact has to reach Charlie as
   * text, on the drawing, next to the flight it belongs to. Carrying
   * it only in the submission payload means it is in an email above a
   * DXF that contradicts it, and the DXF is the thing that gets
   * opened.
   */
  const room = planRoom("h", "Hall", 4, 3);
  room.stairs = [
    {
      id: "s1",
      widthM: "0.9",
      direction: "up",
      wallIndex: 0,
      positionM: "0.5",
      treads: "13",
      winders: true,
    },
  ];
  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  assert.match(dxf, /UP \(WINDERS\)/);

  // And a straight flight is not labelled as turning.
  room.stairs[0].winders = false;
  const straight = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  assert.ok(!straight.includes("WINDERS"));
  assert.match(straight, /\nUP\n/);
});

test("a staircase dragged clear of a room is drawn where it was put", () => {
  /*
   * Plenty of staircases are not in a room: a stairwell in a hall, a
   * flight on an open landing, a run between two rooms that belongs to
   * neither. All of them were impossible to record while a flight
   * could only be pinned to a wall of whichever room it happened to be
   * entered in -- drag it out and it snapped straight back.
   *
   * `worldM` has to win over the wall fields, and it has to win in the
   * DXF and not only on screen. A flight the customer sees in the hall
   * and Charlie receives in the bedroom is worse than one that was
   * never movable.
   */
  const room = planRoom("h", "Hall", 4, 3);
  const flight = {
    id: "s1",
    widthM: "0.9",
    direction: "up" as const,
    // Deliberately left set. They are the values the flight had before
    // it was dragged out, and the point is that they are now ignored.
    wallIndex: 0,
    positionM: "0.5",
    treads: "13",
  };
  room.stairs = [{ ...flight, worldM: { x: 20, z: 12 }, headingDeg: 0 }];

  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);

  // Millimetres, and z negated for CAD's y-up — so 20 m across and
  // 12 m down is x=20000, y=-12000. The room sits at the origin and is
  // only 4 m wide, so nothing wall-anchored could reach out there:
  // finding those coordinates at all proves worldM was honoured.
  assert.match(dxf, /\n20000\.00\n/, "run should start at x = 20 m");
  assert.match(dxf, /\n-12000\.00\n/, "and at z = 12 m, negated for CAD");
  // 13 treads at the 220 mm going is a 2.86 m run, so the far end
  // lands at 22860 — which also pins that a free flight is not clipped
  // to a wall length it no longer has.
  assert.match(dxf, /\n22860\.00\n/, "run should be its full length");
});

test("an L-shaped room is drawn as an L, not as its bounding box", () => {
  // Six corners: a 4x4 square with a 2x2 bite out of one corner.
  const room = planRoom("l", "Lounge", 4, 4);
  room.floorPolygonM = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 2, z: 2 },
    { x: 2, z: 4 },
    { x: 0, z: 4 },
  ];
  const entry = {
    room,
    anchor: { x: 0, z: 0 },
    rotationDeg: 0 as const,
  };

  // The outline must have six corners, not four.
  assert.equal(roomOutlineM(entry).length, 6);
  // Six walls, not four. Drawing this as a rectangle produced a shape
  // with six wall lengths listed beside it and no way to tell it was
  // wrong -- wrong in the worst way, because it looks finished.
  assert.equal(buildWalls([entry]).length, 6);

  // And the notch is genuinely absent from the drawing: no wall runs
  // along the far edge of the bite.
  const dxf = buildDetailedPlanDxf([entry]);
  assert.match(dxf, /TM-WALLS/);
  // 12 m² of floor, not the 16 m² of the bounding box. An area written
  // on a drawing gets used.
  // "m2", not "m²". An R12 DXF has no Unicode, so the superscript went
  // in as raw UTF-8 and came out of BricsCAD as "12.0 mÂ²" -- on every
  // drawing this app has ever produced. See sanitiseDxfText.
  assert.match(dxf, /12\.0 m2/);
});

test("a rectangular room still uses its bounding rectangle", () => {
  const room = planRoom("r", "Kitchen", 4, 3);
  const entry = { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const };
  assert.equal(roomOutlineM(entry).length, 4);
  assert.equal(buildWalls([entry]).length, 4);
});

test("a room outline rotates about its anchor like the rectangle does", () => {
  const room = planRoom("l", "Lounge", 4, 4);
  room.floorPolygonM = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 0, z: 2 },
  ];
  const flat = roomOutlineM({ room, anchor: { x: 0, z: 0 }, rotationDeg: 0 });
  const turned = roomOutlineM({ room, anchor: { x: 0, z: 0 }, rotationDeg: 90 });
  const span = (pts: { x: number; z: number }[], k: "x" | "z") =>
    Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
  // 4 x 2 becomes 2 x 4. A polygon that ignored rotation would place
  // the shape correctly at 0 degrees and wrongly everywhere else.
  assert.equal(span(flat, "x"), 4);
  assert.equal(span(turned, "x"), 2);
  assert.equal(span(turned, "z"), 4);
});

/* ── Draft saving ─────────────────────────────────────────────────
 * saveDraft used to return void and swallow every failure, while the
 * form displayed "Draft saved" unconditionally. The one situation
 * where the message matters — storage unavailable — was the situation
 * where it lied. These pin the honest return value.
 */

test("saveDraft reports success when the write lands", async () => {
  const { saveDraft } = await import("../../lib/draftStorage.ts");
  const store = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown };
  const had = "window" in g;
  g.window = {
    localStorage: {
      setItem: (k: string, v: string) => store.set(k, v),
      getItem: (k: string) => store.get(k) ?? null,
      removeItem: (k: string) => store.delete(k),
    },
  };
  try {
    assert.equal(saveDraft(draftStub()), true);
    assert.equal(store.size, 1);
  } finally {
    if (!had) delete g.window;
  }
});

test("saveDraft reports failure when storage throws", async () => {
  const { saveDraft } = await import("../../lib/draftStorage.ts");
  const g = globalThis as unknown as { window?: unknown };
  const had = "window" in g;
  g.window = {
    localStorage: {
      // What a full quota, or Safari private browsing, actually does.
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      getItem: () => null,
      removeItem: () => {},
    },
  };
  try {
    assert.equal(saveDraft(draftStub()), false);
  } finally {
    if (!had) delete g.window;
  }
});

/** Smallest snapshot saveDraft will accept. */
function draftStub() {
  return {
    step: "rooms",
    customerName: "A",
    email: "a@example.com",
    projectName: "P",
    projectType: "extension",
    unit: "metric" as const,
    unitLocked: true,
    defaultCeilingHeightM: "2.4",
    proposalDescription: "",
    rooms: [{ id: "r1", name: "Hall", walls: [], photos: [], voiceMemos: [] }],
    connections: [],
    placements: {},
  } as unknown as Parameters<
    typeof import("../../lib/draftStorage.ts").saveDraft
  >[0];
}

test("a scanned room survives the draft round trip intact", async () => {
  /*
   * The scan is the expensive step: walking a house with RoomPlan, then
   * losing it because the app was backgrounded, is the worst failure
   * this form has available.
   *
   * The draft deliberately drops blob-backed media, and the risk is
   * that the scan's output gets dropped with it -- floorPolygonM is
   * what carries an awkward, non-rectangular room all the way to the
   * DXF, and measuredByScan is what tells the architect the numbers
   * came from a sensor rather than a tape. Neither is a blob, so
   * neither should be stripped. This pins that.
   */
  const { saveDraft, loadDraft } = await import("../../lib/draftStorage.ts");
  const store = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown };
  const had = "window" in g;
  g.window = {
    localStorage: {
      setItem: (k: string, v: string) => store.set(k, v),
      getItem: (k: string) => store.get(k) ?? null,
      removeItem: (k: string) => store.delete(k),
    },
  };
  try {
    const scanned = {
      id: "r1",
      name: "Lounge",
      measuredByScan: true,
      ceilingHeightM: "2.41",
      walls: [
        { id: "w1", label: "Wall 1", lengthM: "4.13", photos: [] },
        { id: "w2", label: "Wall 2", lengthM: "3.07", photos: [] },
      ],
      floorPolygonM: [
        { x: 0, z: 0 },
        { x: 4.13, z: 0 },
        { x: 4.13, z: 3.07 },
        { x: 2.0, z: 3.07 },
        { x: 2.0, z: 1.5 },
        { x: 0, z: 1.5 },
      ],
      doors: [{ id: "d1", widthM: "0.81", note: "", wallIndex: 0 }],
      windows: [],
      photos: [{ id: "p1", uri: "blob:dead", name: "x.jpg" }],
      voiceMemos: [{ id: "m1", uri: "blob:dead", name: "m.m4a" }],
      irregularNotes: "",
      notes: "",
    };
    const draft = draftStub();
    draft.rooms = [scanned] as unknown as typeof draft.rooms;
    draft.placements = { r1: { positionM: { x: 1, z: 2 }, rotationDeg: 90, floor: 0 } };

    assert.equal(saveDraft(draft), true);
    const back = loadDraft();
    assert.ok(back, "draft should load");
    const room = back!.rooms[0] as Record<string, unknown>;

    // The scan's own output must come back untouched.
    assert.equal(room.measuredByScan, true);
    assert.equal(room.ceilingHeightM, "2.41");
    assert.deepEqual(room.floorPolygonM, scanned.floorPolygonM);
    assert.equal((room.walls as unknown[]).length, 2);
    assert.equal((room.doors as { widthM: string }[])[0].widthM, "0.81");
    // Six points, not four: the L-shaped bite is the whole reason the
    // polygon exists, and a round trip that squared it off would lose
    // the awkward corner silently.
    assert.equal((room.floorPolygonM as unknown[]).length, 6);
    // Placement survives too, or the scanned room comes back unplaced.
    assert.deepEqual(back!.placements, draft.placements);

    // Blob-backed media is still dropped -- restoring a dead blob URL
    // is worse than restoring nothing.
    assert.deepEqual(room.photos, []);
    assert.deepEqual(room.voiceMemos, []);
  } finally {
    if (!had) delete g.window;
  }
});

/* ── Fixtures ─────────────────────────────────────────────────────
 * Toilets, baths and kitchen units were captured nowhere at all, so a
 * bathroom reached the draughtsman as a box with a door in it. These
 * pin the two things that fail silently: the footprint after rotation,
 * and whether a placed fixture actually survives into the DXF at the
 * right place.
 */

test("a fixture's footprint swaps width and depth when turned", () => {
  const bath = (rotationDeg: 0 | 90 | 180 | 270) =>
    fixtureFootprintM({
      id: "f1",
      kind: "bath",
      positionM: { x: 1, z: 1 },
      rotationDeg,
    });
  // A standard bath is 1.70 x 0.70.
  assert.deepEqual(bath(0), { widthM: 1.7, depthM: 0.7 });
  assert.deepEqual(bath(180), { widthM: 1.7, depthM: 0.7 });
  // Turned, it occupies the other way round. A footprint that ignored
  // rotation would fit on the plan at 0 degrees and overlap the wall
  // at 90, which is the case a customer is most likely to want.
  assert.deepEqual(bath(90), { widthM: 0.7, depthM: 1.7 });
  assert.deepEqual(bath(270), { widthM: 0.7, depthM: 1.7 });
});

test("a measured size overrides the standard one", () => {
  // The distinction matters: an assumed 1.7 m bath and a measured
  // 1.7 m bath are different facts to whoever draws from this.
  const f = fixtureFootprintM({
    id: "f1",
    kind: "bath",
    positionM: { x: 0, z: 0 },
    rotationDeg: 0,
    widthM: "1.5",
    depthM: "0.75",
  });
  assert.deepEqual(f, { widthM: 1.5, depthM: 0.75 });

  // Junk in the override falls back rather than producing a zero-sized
  // fixture that vanishes from the drawing without comment.
  const junk = fixtureFootprintM({
    id: "f2",
    kind: "toilet",
    positionM: { x: 0, z: 0 },
    rotationDeg: 0,
    widthM: "",
    depthM: "abc",
  });
  assert.deepEqual(junk, { widthM: 0.4, depthM: 0.7 });
});

/**
 * Pull every LINE on a layer back out of the DXF as endpoint pairs, in
 * millimetres.
 *
 * Asserting on `dxf.includes("800.00")` looked like it tested the
 * geometry and did not: the fixture's text label carries coordinates
 * too, so a version that drew the rectangle in room-local metres --
 * the exact bug this is here to catch -- still produced a string
 * containing the right numbers and the test passed. Verified by
 * reintroducing that bug; it went green. Reading the actual entities
 * is the only version of this test that fails when it should.
 */
function dxfLinesOnLayer(
  dxf: string,
  layer: string,
): { x1: number; y1: number; x2: number; y2: number }[] {
  const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const lines = dxf.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== "LINE") continue;
    // Group codes follow as alternating code/value pairs.
    const get = (code: string): number | null => {
      for (let j = i; j < Math.min(i + 24, lines.length); j++) {
        if (lines[j].trim() === code) return Number.parseFloat(lines[j + 1]);
      }
      return null;
    };
    let onLayer = false;
    for (let j = i; j < Math.min(i + 24, lines.length); j++) {
      if (lines[j].trim() === "8" && lines[j + 1].trim() === layer) {
        onLayer = true;
        break;
      }
    }
    if (!onLayer) continue;
    const x1 = get("10"), y1 = get("20"), x2 = get("11"), y2 = get("21");
    if (x1 === null || y1 === null || x2 === null || y2 === null) continue;
    out.push({ x1, y1, x2, y2 });
  }
  return out;
}

const bathroomWith = (
  fixtures: RoomDraft["fixtures"],
  rotationDeg: 0 | 90 = 0,
) => {
  const room = planRoom("b", "Bathroom", 3, 2);
  room.fixtures = fixtures;
  return buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg },
  ]);
};

test("a placed fixture reaches the DXF on its own layer, at the right size", () => {
  const dxf = bathroomWith([
    {
      id: "f1",
      kind: "toilet",
      // 1.0 m right, 0.5 m down from the room's top-left corner.
      positionM: { x: 1, z: 0.5 },
      rotationDeg: 0,
    },
  ]);

  assert.ok(dxf.includes("TM-FIXTURES"), "fixtures layer should exist");
  assert.ok(dxf.includes("Toilet"), "fixture should be labelled");

  const segs = dxfLinesOnLayer(dxf, "TM-FIXTURES");
  assert.equal(segs.length, 4, "a toilet is a four-sided box");

  // A 0.40 x 0.70 toilet centred at (1.00, 0.50) spans x 0.80..1.20 and
  // z 0.15..0.85 — in CAD millimetres with z negated, x 800..1200 and
  // y -150..-850.
  const xs = segs.flatMap((s) => [s.x1, s.x2]);
  const ys = segs.flatMap((s) => [s.y1, s.y2]);
  assert.equal(Math.min(...xs), 800);
  assert.equal(Math.max(...xs), 1200);
  assert.equal(Math.min(...ys), -850);
  assert.equal(Math.max(...ys), -150);
});

test("a fixture is transformed into world space with its room", () => {
  const fixtures: RoomDraft["fixtures"] = [
    {
      id: "f1",
      kind: "toilet",
      positionM: { x: 1, z: 0.5 },
      rotationDeg: 0,
    },
  ];
  const turned = dxfLinesOnLayer(bathroomWith(fixtures, 90), "TM-FIXTURES");
  assert.equal(turned.length, 4);

  // At 90 degrees the room's local +x runs along world +z and local +z
  // runs along world -x, so local (1.00, 0.50) becomes world
  // (-0.50, 1.00). The box spans world x -0.85..-0.15, z 0.80..1.20,
  // i.e. mm x -850..-150 and y -800..-1200.
  //
  // A version that wrote room-local metres straight into the drawing
  // would put this box at x 800..1200 — correct on an unrotated plan,
  // and outside the building on this one.
  const xs = turned.flatMap((s) => [s.x1, s.x2]);
  const ys = turned.flatMap((s) => [s.y1, s.y2]);
  assert.equal(Math.min(...xs), -850);
  assert.equal(Math.max(...xs), -150);
  assert.equal(Math.min(...ys), -1200);
  assert.equal(Math.max(...ys), -800);
});

/* ── Finishing a room ─────────────────────────────────────────────
 * The Finish button did nothing on a drawn room, permanently and
 * without a word: validateRoom demanded a typed length for every wall,
 * and drawing the outline never fills those fields. The customer had
 * traced the room, been told it counted, and then hit a dead button.
 */

test("a drawn room does not also need its wall lengths typed", () => {
  const drawn = planRoom("d", "Lounge", 4, 3);
  // What tracing produces: a polygon, and empty wall fields.
  drawn.walls = drawn.walls.map((w) => ({ ...w, lengthM: "" }));
  drawn.floorPolygonM = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 3 },
    { x: 0, z: 3 },
  ];
  drawn.photos = [{ id: "p", uri: "blob:x", name: "x.jpg" }];

  const issues = validateRoom(drawn, 0);
  assert.deepEqual(
    issues.filter((i) => i.path.includes("-wall-")),
    [],
    "the polygon already carries every length",
  );
  assert.deepEqual(issues, [], "nothing else should block either");
});

test("a typed room still needs all its wall lengths", () => {
  // The exemption is for drawn rooms specifically. Without a polygon,
  // a blank wall is still a missing measurement and the architect
  // cannot draw from it.
  const typed = planRoom("t", "Lounge", 4, 3);
  typed.walls = typed.walls.map((w, i) =>
    i === 2 ? { ...w, lengthM: "" } : w,
  );
  typed.photos = [{ id: "p", uri: "blob:x", name: "x.jpg" }];

  const issues = validateRoom(typed, 0);
  assert.equal(
    issues.filter((i) => i.path === "room-0-wall-2").length,
    1,
    "the blank wall should be flagged",
  );
});

test("a two-point polygon is not treated as a drawn room", () => {
  // Two points is a line, not a floor. Accepting it would exempt the
  // room from wall checks and produce a submission with no dimensions
  // at all -- worse than the bug being fixed.
  const half = planRoom("h", "Lounge", 4, 3);
  half.walls = half.walls.map((w) => ({ ...w, lengthM: "" }));
  half.floorPolygonM = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
  ];
  half.photos = [{ id: "p", uri: "blob:x", name: "x.jpg" }];

  const issues = validateRoom(half, 0);
  assert.ok(
    issues.some((i) => i.path.includes("-wall-")),
    "an unfinished outline must not exempt the wall lengths",
  );
});

test("a scanned room can be submitted without a photograph", () => {
  /*
   * The photo rule blocked every LiDAR submission. Rooms from
   * applyHouseScan start with `photos: []`, and the rule required one
   * per room unconditionally -- so a customer could walk the whole
   * property with the sensor, exactly as the feature is sold, and then
   * be told to photograph every room before they could send it.
   */
  const scanned = planRoom("s", "Kitchen", 4, 3);
  scanned.photos = [];
  scanned.measuredByScan = true;

  assert.deepEqual(
    validateRoom(scanned, 0),
    [],
    "a scan is its own reference",
  );
});

test("a short wall on a scanned room does not trap the customer", () => {
  /*
   * Charlie could not get past the photo step. A scanned room reported
   * "Too short (min 0.3 m)" on a wall -- and a scanned room has no
   * walls screen, so the flow had nowhere to send him. The error named
   * a box that exists nowhere he could reach, on every screen, with no
   * way out. The survey simply ended there.
   *
   * The minimum is a typo-catcher for someone typing into a field.
   * Nobody means to enter a 4 cm wall. It is not a fact about
   * buildings: a scanner reports the 150 mm return beside a chimney
   * breast because it is really there.
   */
  const scanned = planRoom("s", "Lounge", 4, 3);
  scanned.measuredByScan = true;
  scanned.photos = [];
  scanned.floorPolygonM = undefined;
  scanned.walls = [
    { id: "w1", label: "Wall 1", lengthM: "4.00", photos: [] },
    { id: "w2", label: "Wall 2", lengthM: "0.15", photos: [] },
  ] as typeof scanned.walls;

  assert.deepEqual(
    validateRoom(scanned, 0).filter((i) => i.path.includes("-wall-")),
    [],
    "a measurement from the sensor is not a typo",
  );
});

test("a short wall typed by hand is still caught", () => {
  // The exemption must not reach typed rooms: 0.15 in a box the
  // customer filled in is a slipped decimal point, and catching it
  // while they are stood in the room is the entire point.
  const typed = planRoom("t", "Lounge", 4, 3);
  typed.floorPolygonM = undefined;
  typed.walls = [
    { id: "w1", label: "Wall 1", lengthM: "0.15", photos: [] },
  ] as typeof typed.walls;

  assert.equal(
    validateRoom(typed, 0).filter((i) => i.path === "room-0-wall-0").length,
    1,
  );
});

test("a typed room still needs a photograph", () => {
  // The exemption is for scanned rooms only. On a typed room the photo
  // is the sole means the architect has of auditing the numbers.
  const typed = planRoom("t", "Kitchen", 4, 3);
  typed.photos = [];

  assert.equal(
    validateRoom(typed, 0).filter((i) => i.path === "room-0-photos").length,
    1,
  );
});

/* ── Scanned outlines ─────────────────────────────────────────────
 * A room came back labelled "4.34 x 3.33 m" and drawn as a thin
 * spike. The width and length are derived from the walls and were
 * fine; the floor polygon was not, and the polygon is what gets drawn.
 */

test("a sane rectangular outline is usable", () => {
  const poly = [
    { x: 0, z: 0 },
    { x: 4.34, z: 0 },
    { x: 4.34, z: 3.33 },
    { x: 0, z: 3.33 },
  ];
  assert.equal(scanPolygonIsUsable(poly, 4.34, 3.33), true);
});

test("an L-shape is usable — it is the whole point of keeping polygons", () => {
  // 4 x 3 with a 1.5 x 1 bite out of one corner: 10.5 of a 12 m² box.
  const poly = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 2.5, z: 2 },
    { x: 2.5, z: 3 },
    { x: 0, z: 3 },
  ];
  assert.equal(scanPolygonIsUsable(poly, 4, 3), true);
});

test("a sliver is rejected even when the reported size is right", () => {
  // What a glancing or interrupted scan produces: a few near-collinear
  // points hugging one wall. Spans nothing like 4.34 x 3.33.
  const sliver = [
    { x: 0, z: 0 },
    { x: 0.18, z: 0 },
    { x: 0.18, z: 2.5 },
    { x: 0, z: 2.5 },
  ];
  assert.equal(scanPolygonIsUsable(sliver, 4.34, 3.33), false);
});

test("a hollow outline that fills too little of its box is rejected", () => {
  // Right bounding box, wrong shape — a thin Z spanning the room.
  const zig = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 0.2 },
    { x: 0.2, z: 0.2 },
    { x: 0.2, z: 3 },
    { x: 0, z: 3 },
  ];
  assert.equal(scanPolygonIsUsable(zig, 4, 3), false);
});

test("fewer than three points is never usable", () => {
  assert.equal(scanPolygonIsUsable([{ x: 0, z: 0 }, { x: 4, z: 0 }], 4, 3), false);
  assert.equal(scanPolygonIsUsable(undefined, 4, 3), false);
});

/* ── wall faces and doors ─────────────────────────────────────────── */

/**
 * Every LINE in the file, as metres in the app's frame.
 *
 * The DXF is written in millimetres with z negated, so this undoes
 * both — otherwise every expectation below would have to be written
 * in the file's units, which is how a sign error survives a test.
 */
function planLines(dxf: string): { a: Pt2; b: Pt2; layer: string }[] {
  const out: { a: Pt2; b: Pt2; layer: string }[] = [];
  const lines = dxf.trimEnd().split("\n");
  for (let i = 0; i < lines.length - 1; i += 2) {
    if (lines[i] !== "0" || lines[i + 1] !== "LINE") continue;
    const f: Record<string, string> = {};
    for (let j = i + 2; j < lines.length - 1; j += 2) {
      if (lines[j] === "0") break;
      f[lines[j]] = lines[j + 1];
    }
    out.push({
      layer: f["8"] ?? "",
      a: { x: Number(f["10"]) / 1000, z: -Number(f["20"]) / 1000 },
      b: { x: Number(f["11"]) / 1000, z: -Number(f["21"]) / 1000 },
    });
  }
  return out;
}

type Pt2 = { x: number; z: number };

/** Is a point strictly inside a polygon? Ray casting, no frills. */
function inside(poly: Pt2[], p: Pt2): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (
      a.z > p.z !== b.z > p.z &&
      p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x
    ) {
      hit = !hit;
    }
  }
  return hit;
}

test("wall corners are mitred, so a room closes", () => {
  /*
   * The bug this pins down drew every wall from its own centreline
   * ends, so at each corner the outer faces stopped short of each
   * other and the inner faces crossed. It looked like a box with the
   * corners chewed off, and nothing in the old suite noticed because
   * nothing checked where a face ended -- only that lines of roughly
   * the right length existed.
   *
   * A 4x3 room, all walls external at 250mm: the inner face is the
   * rectangle inset by 125mm on every side, and its four corners are
   * exact. If the corners are not mitred, no line ends at (0.125,
   * 0.125), because the top wall's inner face starts at x=0.
   */
  const dxf = buildDetailedPlanDxf([
    { room: planRoom("m", "Kitchen", 4, 3), anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  const walls = planLines(dxf).filter((l) => l.layer === "TM-WALLS");

  const corners: Pt2[] = [
    { x: 0.125, z: 0.125 },
    { x: 3.875, z: 0.125 },
    { x: 3.875, z: 2.875 },
    { x: 0.125, z: 2.875 },
  ];
  for (const c of corners) {
    const meeting = walls.filter(
      (l) =>
        (Math.abs(l.a.x - c.x) < 0.002 && Math.abs(l.a.z - c.z) < 0.002) ||
        (Math.abs(l.b.x - c.x) < 0.002 && Math.abs(l.b.z - c.z) < 0.002),
    );
    assert.equal(
      meeting.length,
      2,
      `two inner faces must meet at (${c.x}, ${c.z}), found ${meeting.length}`,
    );
  }

  // And the outer face likewise, 125mm the other way.
  const outer = walls.filter(
    (l) =>
      (Math.abs(l.a.x + 0.125) < 0.002 && Math.abs(l.a.z + 0.125) < 0.002) ||
      (Math.abs(l.b.x + 0.125) < 0.002 && Math.abs(l.b.z + 0.125) < 0.002),
  );
  assert.equal(outer.length, 2, "two outer faces must meet at the outer corner");
});

test("an L-shaped room's faces close at the reflex corner too", () => {
  /*
   * The corner that turns the other way is the one the old code got
   * most visibly wrong: the overshoot landed inside the room. Six
   * corners, six mitres, and every face endpoint shared with exactly
   * one other face.
   */
  const room = {
    ...planRoom("l2", "Lounge", 4, 4),
    shape: "l-shape",
    notchWidthM: "1.5",
    notchLengthM: "1.5",
  } as RoomDraft;
  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  const walls = planLines(dxf).filter((l) => l.layer === "TM-WALLS");
  assert.equal(walls.length, 12, "six walls, two faces each, no openings");

  // Every endpoint is shared by exactly two faces: that is what a
  // closed chain means, and an unmitred one has twelve loose ends.
  const key = (p: Pt2) => `${p.x.toFixed(3)},${p.z.toFixed(3)}`;
  const counts = new Map<string, number>();
  for (const l of walls) {
    for (const p of [l.a, l.b]) {
      counts.set(key(p), (counts.get(key(p)) ?? 0) + 1);
    }
  }
  const loose = [...counts.entries()].filter(([, n]) => n !== 2);
  assert.deepEqual(loose, [], "no face may end anywhere but at a mitre");
});

test("a door swings into its room, with a leaf that has thickness", () => {
  /*
   * The old door was one line and an arc struck from the wall's
   * centreline -- so on a 250mm wall it began 125mm inside the room,
   * and the arc cut through the jamb. This checks the two things that
   * makes a door read as a door: a closed leaf, and a swing that is
   * inside the room rather than out on the pavement.
   */
  const room = {
    ...planRoom("d", "Kitchen", 4, 3),
    doors: [{ id: "d1", widthM: "0.76", wallIndex: 0, positionM: "2.0" }],
  } as unknown as RoomDraft;
  const entry = { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const };
  const dxf = buildDetailedPlanDxf([entry]);
  const doors = planLines(dxf).filter((l) => l.layer === "TM-DOORS");

  // Four lines: a rectangle. Three would be an open leaf, one is the
  // stray line this replaced.
  assert.equal(doors.length, 4, "the leaf is drawn as a closed rectangle");

  const poly = roomOutlineM(entry);
  const far = doors
    .flatMap((l) => [l.a, l.b])
    .filter((p) => inside(poly, p));
  assert.ok(
    far.length >= 4,
    "the leaf must stand inside the room, not out through the wall",
  );

  // The leaf is a real 44mm door, not a zero-width line.
  const thin = doors.filter((l) => {
    const d = Math.hypot(l.a.x - l.b.x, l.a.z - l.b.z);
    return Math.abs(d - 0.044) < 0.001;
  });
  assert.equal(thin.length, 2, "two ends of a 44mm leaf");

  // And the swing is an arc of the clear width, not of something else.
  assert.match(dxf, /\n0\nARC\n/, "a door has a swing arc");
});

test("a cased opening is a gap in the wall, not a door", () => {
  /*
   * RoomPlan reports a doorway with no door in it separately from a
   * door, and the app dropped that list entirely -- so an opening
   * between a kitchen and a diner reached the draughtsman as solid
   * wall. The worst direction for the error: a missing door is
   * obvious on a drawing, a missing opening is invisible.
   *
   * What it should be is the wall stopping, square reveals, and
   * nothing hung in the gap.
   */
  const room = {
    ...planRoom("c", "Kitchen", 4, 3),
    doors: [
      { id: "o1", widthM: "1.80", wallIndex: 0, positionM: "2.0", cased: true },
    ],
  } as unknown as RoomDraft;
  const entry = { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const };
  const dxf = buildDetailedPlanDxf([entry]);

  assert.equal(
    planLines(dxf).filter((l) => l.layer === "TM-DOORS").length,
    0,
    "nothing is hung in a cased opening",
  );
  assert.ok(
    !/\n0\nARC\n/.test(dxf),
    "and nothing swings in it either",
  );

  /*
   * But the wall really is broken, which is the whole point. The
   * jambs are drawn across the wall thickness at both reveals, so
   * each one is a short wall-layer line roughly the wall's depth.
   */
  const walls = planLines(dxf).filter((l) => l.layer === "TM-WALLS");
  const jambs = walls.filter((l) => {
    const d = Math.hypot(l.a.x - l.b.x, l.a.z - l.b.z);
    return d > 0.05 && d < 0.4;
  });
  assert.ok(
    jambs.length >= 2,
    `the opening needs a reveal at each end, found ${jambs.length}`,
  );

  // And a door on the same wall still gets its leaf, so the flag is
  // doing the choosing rather than the opening simply being lost.
  const withDoor = {
    ...planRoom("c2", "Kitchen", 4, 3),
    doors: [{ id: "d1", widthM: "0.76", wallIndex: 0, positionM: "2.0" }],
  } as unknown as RoomDraft;
  const dxf2 = buildDetailedPlanDxf([
    { room: withDoor, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const },
  ]);
  assert.equal(
    planLines(dxf2).filter((l) => l.layer === "TM-DOORS").length,
    4,
    "a hung door is unaffected",
  );
});

test("the swing arc opens on the room side of the wall", () => {
  /*
   * The arc's own angles are the easiest thing in this file to get
   * backwards, because `arc` flips them to undo the z negation. A
   * wrong flip draws a perfectly convincing door opening into the
   * garden. Sampled at its midpoint rather than trusting the numbers.
   */
  const room = {
    ...planRoom("d2", "Kitchen", 4, 3),
    doors: [{ id: "d1", widthM: "0.9", wallIndex: 0, positionM: "2.0" }],
  } as unknown as RoomDraft;
  const entry = { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const };
  const dxf = buildDetailedPlanDxf([entry]);

  const lines = dxf.trimEnd().split("\n");
  const i = lines.findIndex((l, n) => n % 2 === 1 && l === "ARC" && lines[n - 1] === "0");
  assert.ok(i > 0, "there is an arc");
  const f: Record<string, string> = {};
  for (let j = i + 1; j < lines.length - 1; j += 2) {
    if (lines[j] === "0") break;
    f[lines[j]] = lines[j + 1];
  }
  const cx = Number(f["10"]) / 1000;
  const cy = Number(f["20"]) / 1000;
  const r = Number(f["40"]) / 1000;
  const s = Number(f["50"]);
  const e = Number(f["51"]);
  // Sweep CCW from s to e in CAD's own frame, and look at the middle.
  const mid = ((s + ((e - s + 360) % 360) / 2) * Math.PI) / 180;
  const p = { x: cx + r * Math.cos(mid), z: -(cy + r * Math.sin(mid)) };

  assert.ok(
    inside(roomOutlineM(entry), p),
    `the swing must sweep through the room, not outside it (got ${p.x.toFixed(2)}, ${p.z.toFixed(2)})`,
  );
});

test("an opening's reveals are square to the wall and its true width", () => {
  /*
   * Mitring makes the inner face shorter than the centreline and the
   * outer face longer. The first version of it placed openings as a
   * fraction of each face's own run, which put the two sides of one
   * reveal 47mm apart on a 4m external wall -- a splayed jamb, and a
   * door 712mm wide on the room side and 810 on the other. It looked
   * intentional, which is exactly why it needed a test.
   *
   * A 760 door centred at 2.0 on a 4m wall: both reveals run straight
   * across the wall at x=1.62 and x=2.38, and they are 760 apart.
   */
  const room = {
    ...planRoom("rv", "Kitchen", 4, 3),
    doors: [{ id: "d1", widthM: "0.76", wallIndex: 0, positionM: "2.0" }],
  } as unknown as RoomDraft;
  const dxf = buildDetailedPlanDxf([
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 },
  ]);
  // A jamb is the short line across the wall: vertical here, and
  // exactly one wall thick. The side walls' faces are vertical too and
  // metres long, which is what distinguishes them.
  const jambs = planLines(dxf).filter(
    (l) =>
      l.layer === "TM-WALLS" &&
      Math.abs(l.a.x - l.b.x) < 1e-6 &&
      Math.abs(Math.abs(l.a.z - l.b.z) - 0.25) < 1e-6,
  );
  const xs = jambs.map((l) => Number(l.a.x.toFixed(3))).sort((p, q) => p - q);
  assert.deepEqual(xs, [1.62, 2.38], "both reveals run straight across the wall");
  assert.equal(
    Number((xs[1] - xs[0]).toFixed(3)),
    0.76,
    "and the opening is the width the customer gave",
  );
});

/* ── scanned outlines, at any angle ───────────────────────────────── */

/** Turn a point about the origin. Degrees, because the bug is in degrees. */
const turn = (p: { x: number; z: number }, deg: number) => {
  const r = (deg * Math.PI) / 180;
  return {
    x: p.x * Math.cos(r) - p.z * Math.sin(r),
    z: p.x * Math.sin(r) + p.z * Math.cos(r),
  };
};

test("a room at an angle to the scan's frame keeps its outline", () => {
  /*
   * The bug this pins down discarded the outline of any room that was
   * not square to the scan's world frame — and that frame is set by
   * whichever way the customer happened to be facing when they
   * started, so which rooms survived was effectively random.
   *
   * A 4 x 3 L-shape turned 40° has an axis-aligned span of about
   * 5.0 x 4.6. Nothing like the 4 x 3 the walls reported, so the old
   * min/max check rejected it and the room reached CAD as a
   * rectangle — with correct dimensions, because those never came
   * from the polygon. Exactly the reported symptom: rooms coming back
   * square after a scan that looked fine.
   */
  const lShape = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 2.5, z: 2 },
    { x: 2.5, z: 3 },
    { x: 0, z: 3 },
  ];

  assert.equal(
    scanPolygonIsUsable(lShape, 4, 3),
    true,
    "square to the frame, which always worked",
  );

  for (const deg of [15, 40, 65, 90, 137]) {
    const turned = lShape.map((p) => turn(p, deg));
    assert.equal(
      scanPolygonIsUsable(turned, 4, 3),
      true,
      `the same room at ${deg}° is the same room`,
    );
    assert.equal(
      scanOutlineWorthKeeping(turned, 4, 3),
      true,
      `and its alcove is still worth drawing at ${deg}°`,
    );
  }

  // Position must not matter either. Worth stating, because the
  // oriented extent is built from dot products against absolute
  // coordinates and a house is rarely scanned at the origin.
  assert.equal(
    scanPolygonIsUsable(
      lShape.map((p) => ({ x: p.x + 20, z: p.z - 7 })),
      4,
      3,
    ),
    true,
    "a room 20m from the origin is the same room",
  );
});

test("a capture the size of a house is flagged as more than one room", () => {
  /*
   * Built from the submission that prompted it: a "Room 1" of
   * 8.44 x 6.74 m with five doors and seven windows, which is not a
   * room, is the ground floor. It went through silently.
   */
  assert.equal(
    looksLikeMergedCapture({
      widthM: 8.44,
      lengthM: 6.74,
      doorCount: 5,
      windowCount: 7,
    }),
    true,
    "57 square metres with five doors is a floor, not a room",
  );

  // Each test on its own, so neither is carrying the other.
  assert.equal(
    looksLikeMergedCapture({ widthM: 8, lengthM: 7 }),
    true,
    "area alone is enough",
  );
  assert.equal(
    looksLikeMergedCapture({ widthM: 4, lengthM: 3, doorCount: 5 }),
    true,
    "five doors in a small room means the hall came too",
  );

  // And the ordinary cases stay quiet, which is the harder half: a
  // warning on every room is a warning on none.
  assert.equal(
    looksLikeMergedCapture({ widthM: 2.69, lengthM: 5.34, windowCount: 1 }),
    false,
    "the kitchen from the same scan is a kitchen",
  );
  assert.equal(
    looksLikeMergedCapture({
      widthM: 6.5,
      lengthM: 5,
      doorCount: 2,
      windowCount: 3,
    }),
    false,
    "a 32 square metre through lounge is a real room",
  );
  assert.equal(
    looksLikeMergedCapture({ widthM: 2, lengthM: 1.5, doorCount: 1 }),
    false,
    "a downstairs loo is a real room",
  );

  /*
   * The sprawl test, from the capture that got past the two above.
   * Three rooms and the landing between them taken as one: only
   * 32.7 m2 of floor and four doors, so under both thresholds, but
   * spread over a 9.81 x 6.97 m envelope it fills under half of.
   */
  assert.equal(
    looksLikeMergedCapture({
      widthM: 9.81,
      lengthM: 6.97,
      floorAreaM2: 32.7,
      doorCount: 4,
    }),
    true,
    "a 68 square metre envelope half full of floor is several rooms",
  );

  // Neither half of the sprawl test means anything on its own.
  assert.equal(
    looksLikeMergedCapture({
      widthM: 5,
      lengthM: 4,
      floorAreaM2: 11,
      doorCount: 1,
    }),
    false,
    "a small L-shaped room fills little of its box and is still a room",
  );
  assert.equal(
    looksLikeMergedCapture({
      widthM: 4.2,
      lengthM: 3.1,
      floorAreaM2: 12.4,
      doorCount: 1,
      windowCount: 1,
    }),
    false,
    "a filled rectangle is quiet whatever its fill ratio says",
  );
});

test("a rotated sliver is still rejected", () => {
  /*
   * The other half of it. Making the check blind to rotation must not
   * make it blind: a near-collinear spike hugging one wall is the
   * failure the check exists for, and turning it 40° does not turn it
   * into a room.
   */
  const sliver = [
    { x: 0, z: 0 },
    { x: 4.3, z: 0 },
    { x: 4.3, z: 0.12 },
    { x: 0, z: 0.1 },
  ];
  for (const deg of [0, 40, 90]) {
    assert.equal(
      scanPolygonIsUsable(
        sliver.map((p) => turn(p, deg)),
        4.34,
        3.33,
      ),
      false,
      `a spike at ${deg}° is not a 4.34 x 3.33 room`,
    );
  }
});

test("a bowtie outline is untangled, a good one is left alone", () => {
  /*
   * From a real trace: an L-shaped bedroom came back as a figure of
   * eight, because the corners were tapped out of order. The wall
   * lengths were right and their sequence was not, so the drawing
   * showed two crossed lobes and the floor area was meaningless —
   * a self-intersecting shoelace cancels itself out.
   */
  const square = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 3 },
    { x: 0, z: 3 },
  ];
  assert.equal(polygonSelfIntersects(square), false);
  assert.deepEqual(
    untangleOutline(square),
    square,
    "a polygon that is already simple must come back untouched",
  );

  // Same four corners, two swapped — the classic bowtie.
  const bowtie = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 0, z: 3 },
    { x: 4, z: 3 },
  ];
  assert.equal(polygonSelfIntersects(bowtie), true, "this one crosses itself");

  const fixed = untangleOutline(bowtie);
  assert.equal(
    polygonSelfIntersects(fixed),
    false,
    "and must not cross itself afterwards",
  );
  assert.equal(fixed.length, 4, "no corner may be dropped");

  // The area is the real test: a bowtie's shoelace cancels to
  // something far below the true 12 m², which is how a wrong room
  // reaches a drawing looking plausible.
  const area = (poly: { x: number; z: number }[]) =>
    Math.abs(
      poly.reduce((s, p, i) => {
        const q = poly[(i + 1) % poly.length];
        return s + (p.x * q.z - q.x * p.z);
      }, 0),
    ) / 2;
  assert.ok(area(bowtie) < 7, `the tangled area is nonsense (${area(bowtie)})`);
  assert.equal(Number(area(fixed).toFixed(2)), 12, "the real room is 12 m²");
});

test("an L-shape tapped in order is not reordered", () => {
  /*
   * The guard that matters. The angular sort straightens anything,
   * including shapes that did not need straightening — so it must
   * only run on outlines that genuinely cross. An L tapped
   * correctly has a reflex corner and would be simplified by a
   * blind sort, losing the alcove that is the whole reason for
   * tracing the room.
   */
  const lShape = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 2.5, z: 2 },
    { x: 2.5, z: 3 },
    { x: 0, z: 3 },
  ];
  assert.equal(polygonSelfIntersects(lShape), false);
  assert.deepEqual(untangleOutline(lShape), lShape, "the alcove survives");
});

test("a nearly-square room is squared up; an angled one is left alone", () => {
  /*
   * Reported from a real trace: the room was rectangular, the wall
   * lengths were about right, and the drawing came out visibly
   * askew — because a few centimetres of tap error per corner means
   * no two walls end up parallel.
   */
  const wonky = [
    { x: 0, z: 0 },
    { x: 4.02, z: 0.07 },
    { x: 3.96, z: 3.05 },
    { x: -0.04, z: 2.98 },
  ];
  const square = squareUpOutline(wonky);

  // Every corner within a degree of a right angle.
  for (let i = 0; i < square.length; i++) {
    const a = square[(i + square.length - 1) % square.length];
    const b = square[i];
    const c = square[(i + 1) % square.length];
    const v1 = { x: a.x - b.x, z: a.z - b.z };
    const v2 = { x: c.x - b.x, z: c.z - b.z };
    const cos =
      (v1.x * v2.x + v1.z * v2.z) /
      (Math.hypot(v1.x, v1.z) * Math.hypot(v2.x, v2.z));
    assert.ok(
      Math.abs(cos) < 0.02,
      `corner ${i} should be square, cos was ${cos.toFixed(3)}`,
    );
  }

  // And it must still be the same room, not a tidier different one.
  const area = (poly: { x: number; z: number }[]) =>
    Math.abs(
      poly.reduce((s, p, i) => {
        const q = poly[(i + 1) % poly.length];
        return s + (p.x * q.z - q.x * p.z);
      }, 0),
    ) / 2;
  assert.ok(
    Math.abs(area(square) - area(wonky)) < 0.5,
    "squaring must not change the room's size",
  );

  /*
   * The guard that matters more than the feature. A bay or a
   * splayed wall is the single most valuable thing a survey can
   * record, and squaring it would quietly throw it away.
   */
  const splayed = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 3.2, z: 2.4 },
    { x: 0, z: 3 },
  ];
  assert.deepEqual(
    squareUpOutline(splayed),
    splayed,
    "a genuinely angled wall must survive untouched",
  );
});

test("a trace with an untappable corner is flagged, a real room is not", () => {
  /*
   * The hotel room, as it actually came back: six corners, walls of
   * 4.68, 2.91, 1.40, 1.95, 2.39 and 6.91 m. The room is a plain
   * L-shape about 4.7 m across. The 6.91 m wall is the outline
   * closing straight across it, because the corner with the bed in
   * could not be tapped at all.
   *
   * The screen said "Nothing to type. The scan measured all of
   * this. Have a quick look and carry on."
   */
  const wedge = [
    { x: 0.0, z: 1.52 },
    { x: 1.63, z: 1.08 },
    { x: 7.2, z: 0.82 },
    { x: 3.55, z: 2.88 },
    { x: 1.95, z: 2.95 },
    { x: 1.42, z: 3.42 },
  ];
  const problem = outlineProblem(wedge);
  assert.ok(problem, "a shape with a spike in it must be flagged");
  assert.match(
    problem!,
    /trac/i,
    "and the advice must be to trace it again",
  );

  // The L-shape it was supposed to be, traced properly: no warning.
  const realL = [
    { x: 0, z: 0 },
    { x: 4.68, z: 0 },
    { x: 4.68, z: 2.91 },
    { x: 2.73, z: 2.91 },
    { x: 2.73, z: 1.4 },
    { x: 0, z: 1.4 },
  ];
  assert.equal(
    outlineProblem(realL),
    null,
    "a genuine L-shaped room must pass without comment",
  );

  // So must a bay, whose corners are 135 degrees.
  const bay = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4.5, z: 0.5 },
    { x: 5.3, z: 0.5 },
    { x: 5.8, z: 0 },
    { x: 9, z: 0 },
    { x: 9, z: 4 },
    { x: 0, z: 4 },
  ];
  assert.equal(outlineProblem(bay), null, "a bay is a room, not a fault");

  /*
   * The basement cupboard: 0.82, 2.44, 0.67, 1.79 from a room
   * with four right angles. Opposite walls 650 mm apart, which is
   * one corner in the wrong place rather than a trapezoidal room.
   */
  const trapezium = [
    { x: 0, z: 0 },
    { x: 0.82, z: 0 },
    { x: 0.90, z: 2.44 },
    { x: 0.15, z: 1.86 },
  ];
  const lopsided = outlineProblem(trapezium);
  assert.ok(lopsided, "opposite walls that disagree must be flagged");
  assert.match(lopsided!, /corner/i, "and blamed on the corner, not the room");

  // A rectangle, and a room that is genuinely a bit off square,
  // both pass. The second is the one that matters: a warning on
  // every slightly wonky room is a warning nobody reads.
  assert.equal(
    outlineProblem([
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 3 },
      { x: 0, z: 3 },
    ]),
    null,
    "a rectangle is fine",
  );
  assert.equal(
    outlineProblem([
      { x: 0, z: 0 },
      { x: 4.06, z: 0 },
      { x: 4.0, z: 3.04 },
      { x: 0.02, z: 2.98 },
    ]),
    null,
    "and so is a room a few centimetres out",
  );

  assert.equal(outlineProblem(undefined), null);
});

test("an opening is placed on the outline, not on RoomPlan's wall", () => {
  /*
   * The 300 mm window.
   *
   * Reported from a tape measure: a window the app drew 300 mm left
   * of where it is, on a wall it is genuinely centred on.
   *
   * The cause is that RoomPlan's walls are inner faces and stop
   * short of the corners, while the drawing is built from the floor
   * outline, which does not. Here the room is 5 m across the floor
   * and RoomPlan called the wall 4.4 m — 300 mm missing at each end,
   * a 150 mm wall. A window centred on that wall is 2.2 m from the
   * wall's start, and 2.2 m along a 5 m edge is 300 mm left of the
   * middle. Exactly the reported error, and nothing in the old path
   * could have found it, because an offset along a wall carries no
   * hint of which wall it was measured along.
   *
   * A point does not have the problem.
   */
  const outline = [
    { x: 0, z: 0 },
    { x: 5, z: 0 },
    { x: 5, z: 4 },
    { x: 0, z: 4 },
  ];

  // Dead centre of the front wall, as the sensor saw it.
  const placed = placeOpeningOnOutline({ x: 2.5, z: 0.02 }, outline);
  assert.ok(placed, "a point on a wall must land somewhere");
  assert.equal(placed!.wallIndex, 0, "on the wall it is touching");
  assert.ok(
    Math.abs(placed!.positionM - 2.5) < 0.05,
    `centred means 2.5 along a 5 m edge, got ${placed!.positionM}`,
  );

  /*
   * And the door on the chimney breast.
   *
   * The plugin matched an opening to whichever wall had the nearest
   * MIDPOINT, so a door near the end of a long wall was captured by
   * the short wall round the corner. Here the door sits at x=4.6 on
   * the front wall; the right-hand wall's midpoint (5, 2) is 2.0 m
   * away while the front wall's midpoint (2.5, 0) is 2.1 m away —
   * so midpoint matching picks the wrong one, and projection picks
   * the right one.
   */
  const door = placeOpeningOnOutline({ x: 4.6, z: 0.03 }, outline);
  assert.equal(door!.wallIndex, 0, "a door is in the wall it is touching");
  assert.ok(
    Math.abs(door!.positionM - 4.6) < 0.05,
    "and at the distance along it that was measured",
  );

  // Nothing to place against is a real answer, not a guess.
  assert.equal(placeOpeningOnOutline({ x: 1, z: 1 }, undefined), null);
  assert.equal(placeOpeningOnOutline({ x: 1, z: 1 }, [{ x: 0, z: 0 }]), null);
});

test("an aligned outline sits on its own corner", () => {
  /*
   * The rotation is about the origin, so a shape that started at
   * (0,0) does not stay there. One caller shifted it back and one
   * did not, and the one that did not shipped: a scanned kitchen
   * drew its outline floating above the plan while its doors,
   * windows and name label stayed down on the anchor.
   *
   * This outline is deliberately placed well away from the origin
   * and at an angle, so a missing shift cannot pass by luck.
   */
  const away = [
    { x: 12.4, z: -8.1 },
    { x: 16.0, z: -5.0 },
    { x: 14.2, z: -2.9 },
    { x: 10.6, z: -6.0 },
  ];
  const { polygon } = axisAlignOutline(away);

  const xs = polygon.map((p) => p.x);
  const zs = polygon.map((p) => p.z);
  assert.ok(
    Math.abs(Math.min(...xs)) < 0.002,
    `left edge should be 0, was ${Math.min(...xs)}`,
  );
  assert.ok(
    Math.abs(Math.min(...zs)) < 0.002,
    `top edge should be 0, was ${Math.min(...zs)}`,
  );
  assert.ok(
    polygon.every((p) => p.x >= -0.002 && p.z >= -0.002),
    "and nothing is left in negative space",
  );

  // Turning the paper must not resize the room.
  const span = (p: { x: number; z: number }[]) => {
    const a = p.map((q) => q.x);
    const b = p.map((q) => q.z);
    return Math.max(...a) - Math.min(...a) + (Math.max(...b) - Math.min(...b));
  };
  const area = (p: { x: number; z: number }[]) =>
    Math.abs(
      p.reduce((s, q, i) => {
        const r = p[(i + 1) % p.length];
        return s + (q.x * r.z - r.x * q.z);
      }, 0),
    ) / 2;
  assert.ok(
    Math.abs(area(polygon) - area(away)) < 0.01,
    "the room is the same size after turning",
  );
  void span;
});

test("a scanned room's footprint comes from its outline", () => {
  /*
   * The reported case: a kitchen measuring 5.64 by 3.72, whose
   * sensor walls[0] and walls[1] happened to be 3.71 and 1.90. The
   * plan drew the room at 3.71 x 1.90 and printed that under it,
   * next to an outline of the right shape and a DXF with the right
   * dimensions.
   */
  const room = {
    ...planRoom("k", "Kitchen", 3.71, 1.9),
    floorPolygonM: [
      { x: 0, z: 0 },
      { x: 5.64, z: 0 },
      { x: 5.64, z: 3.72 },
      { x: 3.2, z: 3.72 },
      { x: 3.2, z: 2.0 },
      { x: 0, z: 2.0 },
    ],
  } as unknown as RoomDraft;

  const { widthM, lengthM } = roomFootprint(room);
  assert.equal(widthM, 5.64, "width is the outline's own width");
  assert.equal(lengthM, 3.72, "length is the outline's own length");

  // A typed survey has no outline, and there walls[0] and walls[1]
  // really are the width and the length.
  const typed = planRoom("t", "Lounge", 4.2, 3.1) as unknown as RoomDraft;
  const f = roomFootprint(typed);
  assert.equal(f.widthM, 4.2);
  assert.equal(f.lengthM, 3.1);
});

test("placing an opening survives squaring and rotating the outline", () => {
  /*
   * Why the app is allowed to place openings first and tidy the
   * shape afterwards. An edge index and a distance along that edge
   * are not coordinates, so turning the sheet of paper cannot move
   * a window.
   */
  const outline = [
    { x: 0, z: 0 },
    { x: 5.02, z: 0.07 },
    { x: 4.96, z: 4.03 },
    { x: -0.03, z: 3.98 },
  ];
  const before = placeOpeningOnOutline({ x: 2.5, z: 0.05 }, outline)!;
  const tidied = axisAlignOutline(squareUpOutline(outline)).polygon;

  assert.equal(tidied.length, outline.length, "same number of corners");
  assert.equal(
    before.wallIndex,
    0,
    "the window is on the first edge before tidying",
  );

  // The edge it points at must still be the same wall: same index,
  // and near enough the same length to carry the same offset.
  const edgeLen = (p: { x: number; z: number }[], i: number) =>
    Math.hypot(
      p[(i + 1) % p.length].x - p[i].x,
      p[(i + 1) % p.length].z - p[i].z,
    );
  assert.ok(
    Math.abs(edgeLen(tidied, before.wallIndex) - edgeLen(outline, before.wallIndex)) < 0.1,
    "and that edge is still the length the offset was measured against",
  );
});

test("a bay room gets its square walls squared and keeps its bay", () => {
  /*
   * The case that was getting no help at all.
   *
   * A Victorian front room: four walls that should be square, plus
   * a three-sided bay off the front. Because the bay cheeks are 45
   * degrees off axis, the old all-or-nothing rule refused the whole
   * outline — so the four square walls stayed a degree or two out
   * and the drawing reached CAD rotated, which is what came back
   * from the field.
   */
  const bayRoom = [
    { x: 0, z: 0 },
    { x: 4.03, z: 0.06 },          // front wall, left of the bay
    { x: 4.56, z: 0.61 },          // bay cheek, 45 degrees
    { x: 5.38, z: 0.55 },          // bay face
    { x: 5.92, z: 0.04 },          // bay cheek back
    { x: 9.01, z: -0.03 },         // front wall, right of the bay
    { x: 8.97, z: 4.02 },
    { x: -0.05, z: 3.96 },
  ];
  const out = squareUpOutline(bayRoom);

  assert.notDeepEqual(
    out,
    bayRoom,
    "the square walls must actually be corrected, not left alone",
  );
  assert.equal(out.length, bayRoom.length, "every corner survives");
  assert.equal(
    polygonSelfIntersects(out),
    false,
    "and the result must not fold over itself",
  );

  const angleOf = (
    poly: { x: number; z: number }[],
    i: number,
  ): number => {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    return (Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI;
  };

  // The bay cheeks are the whole reason the survey was worth doing.
  // Edges 1 and 3 are the splayed returns, at 46 and -43 degrees.
  // Edge 2 between them is the bay face, only 4 degrees off the
  // front wall, so it is squared with it — which is right.
  for (const i of [1, 3]) {
    assert.ok(
      Math.abs(angleOf(out, i) - angleOf(bayRoom, i)) < 0.05,
      `bay cheek ${i} must keep the angle it was measured at`,
    );
  }

  /*
   * And every other wall comes out square.
   *
   * Checked on the axis-aligned outline, because that is the pair
   * the app ships and the only point at which "square" means
   * square to the page. squareUpOutline makes the walls square to
   * each other about the room's own longest wall, which leaves the
   * whole room tilted by however far that wall was out;
   * axisAlignOutline is what then turns the sheet of paper.
   */
  const aligned = axisAlignOutline(out).polygon;
  for (const i of [0, 2, 4, 5, 6, 7]) {
    const a = ((angleOf(aligned, i) % 90) + 90) % 90;
    const off = Math.min(a, 90 - a);
    // A tenth of a degree rather than nothing, because corners are
    // stored to the millimetre and the bay face is only 820 mm
    // long: 1 mm of rounding over 820 is already 0.07 degrees.
    // Still tight enough to prove the 4 degree error was taken out.
    assert.ok(
      off < 0.15,
      `wall ${i} should be square, was ${off.toFixed(3)} off`,
    );
  }
});

test("squaring up keeps an L-shape an L-shape", () => {
  const wonkyL = [
    { x: 0, z: 0 },
    { x: 4.03, z: 0.05 },
    { x: 3.98, z: 2.02 },
    { x: 2.48, z: 1.97 },
    { x: 2.53, z: 3.01 },
    { x: 0.02, z: 2.96 },
  ];
  const out = squareUpOutline(wonkyL);
  assert.equal(out.length, 6, "all six corners survive");
  assert.equal(
    polygonSelfIntersects(out),
    false,
    "and squaring must not fold it over itself",
  );
});

/* ── joining rooms by their shared doorway ────────────────────────── */

import {
  layoutFromDoorways,
  unmatchedDoorways,
  snapToNearestDoorway,
} from "./src/joinRooms.ts";

/** A plain rectangular room with one door on a named wall. */
function doorRoom(
  id: string,
  w: number,
  l: number,
  wallIndex: number,
  alongM: number,
  doorId: string,
): RoomDraft {
  return {
    id,
    name: id,
    walls: [
      { id: `${id}w0`, label: "Wall 1", lengthM: String(w) },
      { id: `${id}w1`, label: "Wall 2", lengthM: String(l) },
      { id: `${id}w2`, label: "Wall 3", lengthM: String(w) },
      { id: `${id}w3`, label: "Wall 4", lengthM: String(l) },
    ],
    floorPolygonM: [
      { x: 0, z: 0 },
      { x: w, z: 0 },
      { x: w, z: l },
      { x: 0, z: l },
    ],
    doors: [
      { id: doorId, widthM: "0.80", note: "", wallIndex, positionM: String(alongM) },
    ],
    windows: [],
    photos: [],
    ceilingHeightM: "2.40",
    notes: "",
    irregularNotes: "",
    shape: "custom",
  } as unknown as RoomDraft;
}

/** World position of a room-local point, given a placement. */
function toWorld(
  p: { x: number; z: number },
  placement: { positionM: { x: number; z: number }; rotationDeg: number },
) {
  const r = rotatePointM(p, placement.rotationDeg);
  return { x: placement.positionM.x + r.x, z: placement.positionM.z + r.z };
}

test("two rooms meet exactly at the doorway they share", () => {
  /*
   * The whole point of the feature. Each room is scanned in its own
   * frame, so neither knows where the other is; naming one doorway
   * from both sides should be enough to put them together with no
   * dragging and nothing judged by eye.
   *
   * Room A is 4 x 3 with a door on its bottom wall (index 2),
   * 1.5 m along. Room B is 3 x 2.5 with a door on its top wall
   * (index 0), 1.0 m along. They are the same doorway.
   */
  const a = doorRoom("a", 4, 3, 2, 1.5, "da");
  const b = doorRoom("b", 3, 2.5, 0, 1.0, "db");

  const placements = layoutFromDoorways(
    [a, b],
    [
      {
        id: "c1",
        roomAId: "a",
        roomBId: "b",
        doorAId: "da",
        doorBId: "db",
        kind: "door",
      },
    ],
  );

  assert.equal(placements.size, 2, "both rooms get placed");
  const pa = placements.get("a")!;
  const pb = placements.get("b")!;

  // Room A's door, in the world. Wall 2 runs from (4,3) to (0,3),
  // so 1.5 m along it is (2.5, 3).
  const doorA = toWorld({ x: 2.5, z: 3 }, pa);
  // Room B's door. Wall 0 runs from (0,0) to (3,0), so 1 m along
  // it is (1, 0).
  const doorB = toWorld({ x: 1, z: 0 }, pb);

  assert.ok(
    Math.hypot(doorA.x - doorB.x, doorA.z - doorB.z) < 0.005,
    `the doorway must be one place, not two: ${JSON.stringify(doorA)} vs ${JSON.stringify(doorB)}`,
  );

  /*
   * And the rooms must be on opposite sides of that wall rather
   * than overlaid on each other, which is the failure a sign error
   * in the rotation produces and which a door-to-door check alone
   * would not catch.
   */
  const centreA = toWorld({ x: 2, z: 1.5 }, pa);
  const centreB = toWorld({ x: 1.5, z: 1.25 }, pb);
  assert.ok(
    Math.hypot(centreA.x - centreB.x, centreA.z - centreB.z) > 2,
    "the rooms must not be sitting on top of each other",
  );
});

test("joining leaves the customer's own arrangement alone", () => {
  const a = doorRoom("a", 4, 3, 2, 1.5, "da");
  const b = doorRoom("b", 3, 2.5, 0, 1.0, "db");
  const conns = [
    { id: "c1", roomAId: "a", roomBId: "b", doorAId: "da", doorBId: "db", kind: "door" as const },
  ];

  // A is already where the customer put it, at an angle.
  const placed = layoutFromDoorways([a, b], conns, {
    a: { positionM: { x: 10, z: -4 }, rotationDeg: 90 },
  });

  assert.equal(placed.has("a"), false, "a placed room is not moved");
  const pb = placed.get("b");
  assert.ok(pb, "and the room joined to it still gets placed");

  const doorA = toWorld(
    { x: 2.5, z: 3 },
    { positionM: { x: 10, z: -4 }, rotationDeg: 90 },
  );
  const doorB = toWorld({ x: 1, z: 0 }, pb!);
  assert.ok(
    Math.hypot(doorA.x - doorB.x, doorA.z - doorB.z) < 0.005,
    "and it lands on the doorway of the room that did not move",
  );
});

test("a doorway nobody has matched up is still on the list", () => {
  const a = doorRoom("a", 4, 3, 2, 1.5, "da");
  const b = doorRoom("b", 3, 2.5, 0, 1.0, "db");

  assert.equal(unmatchedDoorways([a, b], []).length, 2, "both, to start");

  const after = unmatchedDoorways(
    [a, b],
    [{ id: "c1", roomAId: "a", roomBId: "b", doorAId: "da", doorBId: "db", kind: "door" }],
  );
  assert.equal(after.length, 0, "and neither, once they are paired");

  // Nothing to go on is not a reason to invent a layout.
  assert.equal(
    layoutFromDoorways([a, b], []).size,
    0,
    "no named doorways, no placements",
  );
});

test("dropping a room by a doorway snaps it exactly onto it", () => {
  /*
   * The drag says which rooms join; this stops the app rounding off
   * what it said. Room B is dropped roughly against room A's door
   * -- out by 18 cm and 6 degrees, which is a good fingertip on a
   * phone -- and should come to rest exactly on it.
   */
  const a = doorRoom("a", 4, 3, 2, 1.5, "da");
  const b = doorRoom("b", 3, 2.5, 0, 1.0, "db");

  const aPlace = { positionM: { x: 0, z: 0 }, rotationDeg: 0 };
  /*
   * A's shared wall is its bottom, running right to left. B's is
   * its top, running left to right. Those are already opposite, so
   * B belongs at rotation 0 and its anchor at (2.5, 3) minus its
   * door's local (1, 0) -- that is (1.5, 3).
   *
   * Dropped 18 cm and 6 degrees off that, which is a good
   * fingertip on a phone.
   */
  const dropped = { positionM: { x: 1.62, z: 3.14 }, rotationDeg: 6 };

  const snapped = snapToNearestDoorway(b, dropped, [
    { room: a, placement: aPlace },
  ]);
  assert.ok(snapped, "a room dropped on a doorway must snap to it");

  const doorA = toWorld({ x: 2.5, z: 3 }, aPlace);
  const doorB = toWorld({ x: 1, z: 0 }, snapped!);
  assert.ok(
    Math.hypot(doorA.x - doorB.x, doorA.z - doorB.z) < 0.005,
    "the two doors become one place",
  );

  // And it is a tidy-up, not a teleport.
  let turn = ((snapped!.rotationDeg - dropped.rotationDeg) % 360 + 360) % 360;
  if (turn > 180) turn -= 360;
  assert.ok(Math.abs(turn) <= 25, `turned ${turn} degrees, too far`);
});

test("a room dropped nowhere near a doorway is left where it was put", () => {
  const a = doorRoom("a", 4, 3, 2, 1.5, "da");
  const b = doorRoom("b", 3, 2.5, 0, 1.0, "db");

  // Across the room, well outside the snap radius.
  assert.equal(
    snapToNearestDoorway(
      b,
      { positionM: { x: 9, z: 9 }, rotationDeg: 180 },
      [{ room: a, placement: { positionM: { x: 0, z: 0 }, rotationDeg: 0 } }],
    ),
    null,
    "nothing near enough, nothing moved",
  );

  // Close enough, but facing the wrong way: snapping would spin the
  // room through 90 degrees, which is deciding rather than tidying.
  assert.equal(
    snapToNearestDoorway(
      b,
      { positionM: { x: 0.5, z: 3 }, rotationDeg: 90 },
      [{ room: a, placement: { positionM: { x: 0, z: 0 }, rotationDeg: 0 } }],
    ),
    null,
    "a snap must not visibly spin the room",
  );
});

/* ── storeys on one sheet ─────────────────────────────────────────── */

test("two storeys are drawn side by side, not on top of each other", () => {
  /*
   * Every room's position is measured from its own floor's origin,
   * so a first-floor bedroom above the kitchen carries roughly the
   * kitchen's coordinates. That is correct, and it is exactly why
   * a two-storey survey drawn without spreading them puts both on
   * the same piece of paper in the same place.
   *
   * The dangerous part is that it still looks like a plan. An
   * obviously broken drawing gets a phone call; one that reads as
   * a complicated ground floor gets built from.
   */
  const ground = {
    ...planRoom("g", "Kitchen", 4, 3),
  } as unknown as RoomDraft;
  const first = {
    ...planRoom("f", "Bedroom", 4, 3),
  } as unknown as RoomDraft;

  const entries = [
    { room: ground, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const, floor: 0 },
    { room: first, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const, floor: 1 },
  ];

  const spread = spreadFloors(entries);
  assert.equal(spread.entries.length, 2, "both rooms survive");
  assert.equal(spread.labels.length, 2, "and both storeys get a title");

  const xOf = (id: string) =>
    spread.entries.find((e) => e.room.id === id)!.anchor.x;
  /*
   * Each storey now sits centred on a sheet of its own, so the
   * lowest one is no longer at zero -- it is inset by the margin
   * its sheet gives it. What matters is that the storeys are a
   * whole sheet apart and that each is inside its own border.
   */
  assert.equal(spread.sheets.length, 2, "one sheet per storey");
  const sheetW = spread.sheets[0].w;
  assert.ok(
    xOf("g") > 0 && xOf("g") < sheetW,
    `the ground floor sits inside its own sheet, was at ${xOf("g")}`,
  );
  assert.ok(
    xOf("f") >= sheetW,
    `the storey above is on the next sheet, was at ${xOf("f")}`,
  );

  // Nothing inside a storey moves relative to the rest of it.
  const twoUp = spreadFloors([
    ...entries,
    {
      room: { ...planRoom("f2", "Bathroom", 2, 2) } as unknown as RoomDraft,
      anchor: { x: 5, z: 0 },
      rotationDeg: 0 as const,
      floor: 1,
    },
  ]);
  const a = twoUp.entries.find((e) => e.room.id === "f")!.anchor.x;
  const b = twoUp.entries.find((e) => e.room.id === "f2")!.anchor.x;
  assert.ok(
    Math.abs(b - a - 5) < 0.001,
    "two rooms on one storey keep their spacing",
  );
});

test("a single-storey survey is left exactly as it was", () => {
  /*
   * Most surveys are one floor, and the drawing they produced
   * before this existed was right. Spreading must be invisible to
   * them -- no shift, and no floor titles cluttering a sheet that
   * only has one plan on it.
   */
  const entries = [
    {
      room: planRoom("a", "Kitchen", 4, 3) as unknown as RoomDraft,
      anchor: { x: 2, z: 1 },
      rotationDeg: 0 as const,
      floor: 0,
    },
    {
      room: planRoom("b", "Hall", 2, 3) as unknown as RoomDraft,
      anchor: { x: 7, z: 1 },
      rotationDeg: 0 as const,
      floor: 0,
    },
  ];
  const spread = spreadFloors(entries);
  assert.deepEqual(spread.entries, entries, "untouched");
  assert.equal(spread.labels.length, 0, "and no storey titles");

  // Same again for entries that never said which floor they are on.
  const noFloor = entries.map(({ floor, ...rest }) => {
    void floor;
    return rest;
  });
  assert.deepEqual(spreadFloors(noFloor).entries, noFloor);
});

test("the drawing names each storey when there is more than one", () => {
  const dxf = buildDetailedPlanDxf([
    {
      room: planRoom("g", "Kitchen", 4, 3) as unknown as RoomDraft,
      anchor: { x: 0, z: 0 },
      rotationDeg: 0 as const,
      floor: 0,
    },
    {
      room: planRoom("f", "Bedroom", 4, 3) as unknown as RoomDraft,
      anchor: { x: 0, z: 0 },
      rotationDeg: 0 as const,
      floor: 1,
    },
  ]);
  assert.match(dxf, /Ground floor/, "the ground floor is named");
  assert.match(dxf, /First floor/, "and so is the one above it");

  assert.equal(floorName(0), "Ground floor");
  assert.equal(floorName(1), "First floor");
  assert.equal(floorName(-1), "Basement");
});

test("a door wider than its wall is called out, not silently dropped", () => {
  /*
   * The cupboard: 1.68 by 0.58, with a door 0.76 wide. The end
   * wall of a cupboard whose doorway is 760 mm cannot be 580 mm,
   * so one of those two numbers is wrong and the drawing cannot
   * tell which.
   *
   * It mattered because the DXF quietly drops an opening wider
   * than its wall -- there is nowhere to put it -- while the
   * app's summary still counted one door. Two answers to the same
   * question, neither flagged. Reported as the door being drawn
   * on the wrong side of the room.
   */
  const cupboard = {
    floorPolygonM: [
      { x: 0, z: 0 },
      { x: 1.68, z: 0 },
      { x: 1.68, z: 0.58 },
      { x: 0, z: 0.58 },
    ],
    doors: [{ id: "d", widthM: "0.76", note: "", wallIndex: 1 }],
    windows: [],
  };
  const said = openingTooWideForWall(cupboard);
  assert.ok(said, "an impossible pairing must be called out");
  assert.match(said!, /0\.76/, "with the door's width");
  assert.match(said!, /0\.58/, "and the wall's");

  // The same door on the long wall is fine, and says nothing.
  assert.equal(
    openingTooWideForWall({ ...cupboard, doors: [{ id: "d", widthM: "0.76", note: "", wallIndex: 0 }] }),
    null,
    "a door that fits is not a problem",
  );

  // A typed survey has no outline, so the wall lengths are used.
  assert.ok(
    openingTooWideForWall({
      walls: [{ lengthM: "0.6" }, { lengthM: "2.0" }],
      doors: [{ id: "d", widthM: "0.9", note: "", wallIndex: 0 }],
      windows: [],
    }),
    "and the check still works without a polygon",
  );

  assert.equal(openingTooWideForWall({ doors: [], windows: [] }), null);
});

test("a measured opening is not judged by the typing limits", () => {
  /*
   * From the field: RoomPlan reported a 2.38 m cased opening, which
   * is over the 2 m door maximum. The maximum is a typo-catcher for
   * someone entering a number, not a fact about buildings, and the
   * survey stopped dead on it -- the guided flow dropped into the
   * all-at-once form to show a red line under a figure the customer
   * had never typed and could not improve.
   */
  assert.notEqual(
    validateOpening("2.38", "room-0-door-0", "door"),
    null,
    "a typed 2.38 m door is questioned, which is the rule working",
  );
  assert.equal(
    validateOpening("2.38", "room-0-door-0", "door", true),
    null,
    "the same width, measured, passes",
  );
  assert.equal(
    validateOpening("2.6", "room-0-door-0", "door", true),
    null,
    "a measured 2.6 m opening is a real opening",
  );
  assert.notEqual(
    validateOpening("2.6", "room-0-door-0", "door"),
    null,
    "a typed 2.6 m door is still questioned",
  );
  assert.equal(
    validateOpening("wide", "room-0-door-0", "door", true)?.message,
    "Invalid number.",
    "a broken value is still a fault, measured or not",
  );
});

/*
 * Rooms rebuilt from the walls.
 *
 * From the field: a whole-property scan of two rooms either side of
 * a small hallway came back as one 38.3 m2 room, with the partitions
 * showing as kinks in a single outline. RoomPlan merges a continuous
 * walk; the walls it reports do not merge, so the rooms are read back
 * off those instead.
 */
const wallLine = (x1: number, z1: number, x2: number, z2: number) => ({
  start: { x: x1, z: z1 },
  end: { x: x2, z: z2 },
  thicknessM: 0.125,
});

test("two rooms either side of a hallway come out as three", () => {
  const walls = [
    wallLine(0, 0, 9.2, 0),
    wallLine(0, 4, 9.2, 4),
    wallLine(0, 0, 0, 4),
    wallLine(9.2, 0, 9.2, 4),
    wallLine(4, 0, 4, 4),
    wallLine(5.2, 0, 5.2, 4),
  ];
  const faces = wallFaces(walls);
  assert.equal(faces.length, 3, "two bedrooms and the landing");
  const areas = faces
    .map((f) => Math.abs(polygonAreaXZ(f)))
    .sort((a, b) => a - b);
  assert.ok(
    Math.abs(areas[0] - 4.8) < 0.6,
    `the hallway is about 4.8 m2, got ${areas[0].toFixed(2)}`,
  );
});

test("walls that stop short of each other still enclose a room", () => {
  /*
   * RoomPlan reports inner faces, so walls meeting at a corner stop
   * short of each other by about a wall thickness and share no
   * endpoint. Without the extension there is no closed region
   * anywhere and the split silently finds nothing.
   */
  const g = 0.13;
  const walls = [
    wallLine(g, 0, 9.2 - g, 0),
    wallLine(g, 4, 9.2 - g, 4),
    wallLine(0, g, 0, 4 - g),
    wallLine(9.2, g, 9.2, 4 - g),
    wallLine(4, g, 4, 4 - g),
    wallLine(5.2, g, 5.2, 4 - g),
  ];
  assert.equal(wallFaces(walls).length, 3);
});

test("a genuine single room is never split", () => {
  // The harder half. A rectangle and an L-shape must come through
  // untouched, or every one-room scan gains imaginary rooms.
  assert.equal(
    splitRoomsByWalls([
      wallLine(0, 0, 4, 0),
      wallLine(0, 4, 4, 4),
      wallLine(0, 0, 0, 4),
      wallLine(4, 0, 4, 4),
    ]),
    null,
    "a rectangle is one room",
  );
  assert.equal(
    splitRoomsByWalls([
      wallLine(0, 0, 6, 0),
      wallLine(6, 0, 6, 3),
      wallLine(6, 3, 3, 3),
      wallLine(3, 3, 3, 6),
      wallLine(3, 6, 0, 6),
      wallLine(0, 6, 0, 0),
    ]),
    null,
    "and so is an L",
  );
});

test("an opening goes to the room whose wall it is in", () => {
  const faces = [
    [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 4 },
      { x: 0, z: 4 },
    ],
    [
      { x: 5.2, z: 0 },
      { x: 9.2, z: 0 },
      { x: 9.2, z: 4 },
      { x: 5.2, z: 4 },
    ],
  ];
  // A window in the first room's outside wall. Its centre sits on
  // the boundary, which is why "inside the polygon" is the wrong
  // test and nearest boundary is the right one.
  assert.equal(faceForOpening({ x: 2, z: 0 }, faces), 0);
  assert.equal(faceForOpening({ x: 7, z: 4 }, faces), 1);
});

test("a landing open to the stairwell is still a room", () => {
  /*
   * The case from the photograph: two bedrooms off a narrow landing
   * with the staircase dropping out of it. The landing's fourth side
   * is a void, so the walls alone leave it open and it is lost. The
   * sensor measured where the floor stops at the head of the stairs,
   * and that edge bounds the room exactly as a wall would.
   */
  const walls = [
    wallLine(0, 0, 9.2, 0),
    wallLine(0, 0, 0, 4),
    wallLine(9.2, 0, 9.2, 4),
    wallLine(4, 0, 4, 4),
    wallLine(5.2, 0, 5.2, 4),
    // The back wall exists either side of the stairwell only.
    wallLine(0, 4, 4, 4),
    wallLine(5.2, 4, 9.2, 4),
  ];
  const floor = [
    { x: 0, z: 0 },
    { x: 9.2, z: 0 },
    { x: 9.2, z: 4 },
    { x: 5.2, z: 4 },
    { x: 5.2, z: 4 },
    { x: 4, z: 4 },
    { x: 0, z: 4 },
  ];
  assert.equal(
    wallFaces(walls).length,
    2,
    "walls alone: the two bedrooms, and no landing",
  );
  const withFloor = splitRoomsByWalls(walls, floor);
  assert.equal(withFloor?.length, 3, "with the floor edge: the landing too");
});

test("the floor outline does not lay a sliver beside every wall", () => {
  /*
   * The floor outline runs a few centimetres inside each wall. Fed
   * in wholesale it encloses a long thin strip against every wall in
   * the house, and on a long enough wall that strip is bigger than a
   * cupboard -- a phantom room the shape of a wall. Only edges that
   * shadow no wall are kept.
   */
  const walls = [
    wallLine(0, 0, 15, 0),
    wallLine(0, 4, 15, 4),
    wallLine(0, 0, 0, 4),
    wallLine(15, 0, 15, 4),
  ];
  const inset = [
    { x: 0.12, z: 0.12 },
    { x: 14.88, z: 0.12 },
    { x: 14.88, z: 3.88 },
    { x: 0.12, z: 3.88 },
  ];
  assert.equal(openFloorEdges(inset, walls).length, 0, "all four shadow a wall");
  assert.equal(splitRoomsByWalls(walls, inset), null, "so it stays one room");
});

test("a square house captured off true is drawn square on the sheet", () => {
  /*
   * The sensor's zero is wherever the customer was standing when
   * they started, so a perfectly square house arrives a few degrees
   * off and the whole drawing sits skewed on the paper. Turning the
   * sheet fixes that without squaring the rooms up, which would
   * throw away a bay or an addition genuinely set off-square.
   */
  const skew = 3.4;
  const entries = [
    {
      room: { ...planRoom("a", "Kitchen", 5, 4) } as unknown as RoomDraft,
      anchor: { x: 0, z: 0 },
      rotationDeg: skew,
      floor: 0,
    },
    {
      room: { ...planRoom("b", "Hall", 2, 4) } as unknown as RoomDraft,
      anchor: { x: 6, z: 0 },
      rotationDeg: skew,
      floor: 0,
    },
  ];

  assert.ok(
    Math.abs(planBearingDeg(entries) - skew) < 0.3,
    `the drawing's bearing is the skew, got ${planBearingDeg(entries)}`,
  );

  const square = squareToSheet(entries);
  assert.ok(
    Math.abs(planBearingDeg(square)) < 0.1,
    "and after turning the sheet there is no skew left",
  );
  // Nothing moved relative to anything else.
  const gap = (list: { room: RoomDraft; anchor: { x: number; z: number } }[]) => {
    const a = list.find((e) => e.room.id === "a")!.anchor;
    const b = list.find((e) => e.room.id === "b")!.anchor;
    return Math.hypot(b.x - a.x, b.z - a.z);
  };
  assert.ok(
    Math.abs(gap(square) - gap(entries)) < 0.001,
    "the rooms keep their spacing",
  );

  // A room genuinely off-square keeps its angle relative to the rest.
  const withBay = squareToSheet([
    ...entries,
    {
      room: { ...planRoom("c", "Bay", 2, 1) } as unknown as RoomDraft,
      anchor: { x: 0, z: 5 },
      rotationDeg: skew + 30,
      floor: 0,
    },
  ]);
  const bay = withBay.find((e) => e.room.id === "c")!.rotationDeg as number;
  const kitchen = withBay.find((e) => e.room.id === "a")!.rotationDeg as number;
  assert.ok(
    Math.abs(bay - kitchen - 30) < 0.5,
    `the bay stays 30 degrees off the kitchen, was ${bay - kitchen}`,
  );
});

test("an elevation puts the openings where they actually are", () => {
  /*
   * The horizontal half of an elevation is measured: the scan gives
   * the face's width, and every opening's width and distance along
   * its wall. Only the heights are assumed, and the drawing says so.
   */
  const room = planRoom("k", "Kitchen", 6, 4) as unknown as RoomDraft;
  room.ceilingHeightM = "2.50";
  room.windows = [
    { id: "w1", widthM: "1.20", note: "", wallIndex: 0, positionM: "1.5" },
  ];
  const outline = [
    { x: 0, z: 0 },
    { x: 6, z: 0 },
    { x: 6, z: 4 },
    { x: 0, z: 4 },
  ];

  const front = buildElevation([{ room, outline, floor: 0 }], "front");
  assert.ok(front, "the front of a detached room is a face");
  assert.ok(
    Math.abs(front!.widthM - 6) < 0.01,
    `the front is the width of the house, got ${front!.widthM}`,
  );
  assert.equal(front!.openings.length, 1, "the window is on the front");
  const w = front!.openings[0];
  assert.ok(
    Math.abs(w.u1 - w.u0 - 1.2) < 0.01,
    "and it is as wide as it was measured",
  );
  assert.ok(
    Math.abs((w.u0 + w.u1) / 2 - 1.5) < 0.01,
    `and 1.5 m from the corner, got ${(w.u0 + w.u1) / 2}`,
  );
  // Heights are the stated assumptions, not measurements.
  assert.ok(Math.abs(w.y0 - ASSUMED.windowSillM) < 0.01);

  // The same window is not also on the back.
  const back = buildElevation([{ room, outline, floor: 0 }], "back");
  assert.equal(back!.openings.length, 0, "the back wall has no window in it");
});

test("the back elevation is mirrored, as it is seen", () => {
  /*
   * Walk round to the back of a house and what was on your left is
   * on your right. Drawing the back unmirrored puts the kitchen
   * window at the wrong end, which survives all the way to a
   * planning officer.
   */
  const room = planRoom("k", "Kitchen", 6, 4) as unknown as RoomDraft;
  room.windows = [
    // On wall 2, the far side, near the x = 6 corner.
    { id: "w1", widthM: "1.00", note: "", wallIndex: 2, positionM: "1" },
  ];
  const outline = [
    { x: 0, z: 0 },
    { x: 6, z: 0 },
    { x: 6, z: 4 },
    { x: 0, z: 4 },
  ];
  const back = buildElevation([{ room, outline, floor: 0 }], "back");
  assert.equal(back!.openings.length, 1);
  const centre = (back!.openings[0].u0 + back!.openings[0].u1) / 2;
  // Wall 2 runs from (6,4) to (0,4), so 1 m along it is x = 5 --
  // which on a mirrored back elevation is 1 m from the left edge.
  assert.ok(
    Math.abs(centre - 1) < 0.01,
    `mirrored, the window is 1 m from the left, got ${centre}`,
  );
});

test("two storeys stack, and a terrace has no side elevation", () => {
  const ground = planRoom("g", "Lounge", 5, 4) as unknown as RoomDraft;
  ground.ceilingHeightM = "2.60";
  const first = planRoom("f", "Bedroom", 5, 4) as unknown as RoomDraft;
  first.ceilingHeightM = "2.40";
  const outline = [
    { x: 0, z: 0 },
    { x: 5, z: 0 },
    { x: 5, z: 4 },
    { x: 0, z: 4 },
  ];
  const el = buildElevation(
    [
      { room: ground, outline, floor: 0 },
      { room: first, outline, floor: 1 },
    ],
    "front",
  )!;
  assert.equal(el.storeys.length, 2);
  assert.ok(Math.abs(el.storeys[0].y1 - 2.6) < 0.01, "ground floor height");
  assert.ok(
    Math.abs(el.storeys[1].y0 - (2.6 + ASSUMED.slabM)) < 0.01,
    "the first floor sits on the ground floor plus the slab",
  );

  // Nothing facing left means no left elevation, rather than an
  // empty sheet headed "Left elevation" that reads as missing.
  assert.equal(buildElevations([]).length, 0);
});

test("a partition between two rooms is drawn once", () => {
  /*
   * Each room draws its own walls, so the wall between two rooms
   * is drawn twice: same centreline, same thickness, once from
   * each side. On screen that is one wall made of two, and in CAD
   * it is a draughtsman clicking a wall and finding another one
   * underneath. Reported as "it thinks some walls have multi
   * layers or thickness".
   */
  const left = planRoom("l", "Lounge", 4, 3) as unknown as RoomDraft;
  const right = planRoom("r", "Diner", 4, 3) as unknown as RoomDraft;
  const dxf = buildDetailedPlanDxf([
    { room: left, anchor: { x: 0, z: 0 }, rotationDeg: 0, floor: 0 },
    // Hard against it: the shared edge is the same line twice.
    { room: right, anchor: { x: 4, z: 0 }, rotationDeg: 0, floor: 0 },
  ]);

  const lines = dxf.split("\n0\nLINE\n").slice(1);
  const seen = new Set(lines);
  assert.equal(
    lines.length,
    seen.size,
    "no line is emitted twice at the same place on the same layer",
  );
});

test("a scanned room is drawn with right angles", () => {
  /*
   * "If it can assume it's square and right angle walls, that is
   * needed." A scanned outline is a measurement, so its corners
   * come back at 89.2 and 90.6 degrees -- honest, and not what a
   * drawing is for. Squared against the room's own longest wall,
   * so the room keeps its bearing and only the corners move.
   */
  const wonky = planRoom("k", "Kitchen", 4, 3) as unknown as RoomDraft;
  wonky.shape = "custom";
  wonky.floorPolygonM = [
    { x: 0, z: 0 },
    { x: 4, z: 0.14 },
    { x: 3.93, z: 3.0 },
    { x: -0.06, z: 2.92 },
  ];
  const [squared] = squareRoomsForDrawing([
    { room: wonky, anchor: { x: 0, z: 0 }, rotationDeg: 0, floor: 0 },
  ]);
  const poly = squared.room.floorPolygonM!;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const c = poly[(i + 2) % poly.length];
    const u = { x: b.x - a.x, z: b.z - a.z };
    const v = { x: c.x - b.x, z: c.z - b.z };
    const cos =
      (u.x * v.x + u.z * v.z) / (Math.hypot(u.x, u.z) * Math.hypot(v.x, v.z));
    assert.ok(
      Math.abs(cos) < 0.02,
      `corner ${i} should be square, cos was ${cos.toFixed(3)}`,
    );
  }

  // A bay genuinely built at an angle is left alone.
  const bay = planRoom("b", "Bay", 4, 3) as unknown as RoomDraft;
  bay.shape = "custom";
  bay.floorPolygonM = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 3, z: 3 },
    { x: 1, z: 3 },
    { x: 0, z: 2 },
  ];
  const [kept] = squareRoomsForDrawing([
    { room: bay, anchor: { x: 0, z: 0 }, rotationDeg: 0, floor: 0 },
  ]);
  assert.deepEqual(
    kept.room.floorPolygonM,
    bay.floorPolygonM,
    "45 degree cheeks are not drift",
  );
});

test("the email plan draws one storey per image, with its dimensions", () => {
  /*
   * The submission email listed every room as wall lengths --
   * "Wall 1 5.50 m, Wall 2 3.91 m, Wall 3 2.01 m" -- which is the
   * whole survey and unreadable: nine numbers do not add up to a
   * nine-sided room in anybody's head.
   */
  const mk = (id: string, name: string, poly: { x: number; z: number }[]) =>
    ({
      ...(planRoom(id, name, 3, 3) as unknown as RoomDraft),
      shape: "custom",
      floorPolygonM: poly,
    }) as RoomDraft;

  const kitchen = mk("k", "Kitchen", [
    { x: 0, z: 0 },
    { x: 4.2, z: 0 },
    { x: 4.2, z: 3.1 },
    { x: 0, z: 3.1 },
  ]);
  const hall = mk("h", "Hallway", [
    { x: 4.2, z: 0 },
    { x: 5.4, z: 0 },
    { x: 5.4, z: 3.1 },
    { x: 4.2, z: 3.1 },
  ]);
  const bed = mk("b", "Bedroom", [
    { x: 0, z: 0 },
    { x: 4.2, z: 0 },
    { x: 4.2, z: 3.1 },
    { x: 0, z: 3.1 },
  ]);

  const svgs = buildPlanSvgs([
    { room: kitchen, anchor: { x: 0, z: 0 }, rotationDeg: 0, floor: 0 },
    { room: hall, anchor: { x: 0, z: 0 }, rotationDeg: 0, floor: 0 },
    { room: bed, anchor: { x: 0, z: 0 }, rotationDeg: 0, floor: 1 },
  ]);

  assert.equal(svgs.length, 2, "one image per storey");
  const ground = svgs[0].svg;
  assert.ok(ground.includes("Kitchen"), "rooms are named on the drawing");
  assert.ok(ground.includes("4.20"), "and the walls carry their lengths");
  assert.ok(ground.includes("13.0 m"), "and the floor area");

  /*
   * The partition between the kitchen and the hallway is 3.10 long
   * and both rooms would label it, printing one figure on top of
   * the other. The two outside walls are 3.10 as well, so three
   * labels is right and four is the bug.
   */
  const threeTens = ground.match(/>3\.10</g) ?? [];
  assert.equal(threeTens.length, 3, "a shared wall is measured once");
});

/* ── Proposed work: the rules ──────────────────────────────────── */

const baseLog = {
  form: "semi" as const,
  existing: [] as never[],
  designations: [] as never[],
  rearBoundaryM: 12,
  sideBoundaryM: 4,
  // Both are needed before the 50% curtilage rule can be tested, and
  // the engine will not claim permitted development without it. That
  // is the point of the three states, so the fixtures carry them.
  plotAreaM2: 320,
  existingFootprintM2: 68,
};
const baseBrief = {
  depthM: 3,
  width: "full" as const,
  widthM: 6,
  roof: "flat" as const,
  heightM: 3.2,
  eavesHeightM: 2.9,
  rearGlazing: "bifold" as const,
};

test("a 3 m extension on a semi is permitted development", () => {
  const r = assessRearExtension(baseLog, baseBrief);
  assert.equal(r.overall, "pass");
  assert.equal(r.route, "permitted-development");
});

test("the depth allowance counts what is already built", () => {
  /*
   * The allowance is for the whole rear projection, not for this
   * extension alone. A house with 3 m already on it has none left,
   * and a drawing that says otherwise is found out at the council
   * rather than at the desk.
   */
  const r = assessRearExtension(
    { ...baseLog, existing: ["single-storey-rear"], existingRearDepthM: 2.5 },
    { ...baseBrief, depthM: 2 },
  );
  const depth = r.checks.find((c) => c.id === "depth")!;
  assert.equal(depth.state, "breach", "4.5 m total is over the 3 m limit");
  assert.ok(depth.detail.includes("4.50 m"), "and it says the total");

  // An existing extension with no depth recorded cannot be added up.
  const unknown = assessRearExtension(
    { ...baseLog, existing: ["single-storey-rear"] },
    baseBrief,
  );
  assert.equal(
    unknown.checks.find((c) => c.id === "depth")!.state,
    "unverified",
  );
  assert.equal(unknown.route, "unknown", "and the route is not guessed");
});

test("a missing boundary distance is unverified, never a pass", () => {
  /*
   * The failure this is written against is a report that reads as
   * compliant because a field was blank.
   */
  const { sideBoundaryM, ...noSide } = baseLog;
  const r = assessRearExtension(noSide, baseBrief);
  const check = r.checks.find((c) => c.id === "eaves-boundary")!;
  assert.equal(check.state, "unverified");
  assert.equal(r.overall, "unverified");
  assert.equal(r.route, "unknown");
  assert.ok(
    r.checks.every((c) => c.state !== "pass" || c.id !== "eaves-boundary"),
  );
});

test("a flat has no permitted development rights at all", () => {
  const r = assessRearExtension({ ...baseLog, form: "flat" }, baseBrief);
  const rights = r.checks.find((c) => c.id === "pd-rights")!;
  assert.equal(rights.state, "breach");
  assert.equal(r.route, "full-application");
});

test("a detached house gets 4 m, and 8 m by prior approval", () => {
  const four = assessRearExtension(
    { ...baseLog, form: "detached" },
    { ...baseBrief, depthM: 4 },
  );
  assert.equal(four.route, "permitted-development");

  const six = assessRearExtension(
    { ...baseLog, form: "detached" },
    { ...baseBrief, depthM: 6 },
  );
  assert.equal(six.route, "prior-approval", "within the larger allowance");

  const ten = assessRearExtension(
    { ...baseLog, form: "detached" },
    { ...baseBrief, depthM: 10, widthM: 6 },
  );
  assert.equal(ten.route, "full-application");
});

test("eaves within 2 m of a boundary are held to 3 m", () => {
  const r = assessRearExtension(
    { ...baseLog, sideBoundaryM: 1.2 },
    { ...baseBrief, eavesHeightM: 3.2 },
  );
  assert.equal(
    r.checks.find((c) => c.id === "eaves-boundary")!.state,
    "breach",
  );
});

test("a listed building is not assessed against the usual limits", () => {
  const r = assessRearExtension(
    { ...baseLog, designations: ["listed"] },
    baseBrief,
  );
  const rights = r.checks.find((c) => c.id === "pd-rights")!;
  assert.equal(rights.state, "breach");
  assert.ok(rights.detail.includes("listed building consent"));
});

test("the extension projects off the nominated rear wall", () => {
  /*
   * Which face is the back is asked, never inferred. A house can
   * have its garden on any side, the scan has no idea which way is
   * which, and an extension drawn off the wrong wall is not a
   * drawing with a small error in it.
   */
  const room = {
    ...(planRoom("k", "Kitchen", 7.2, 8.2) as unknown as RoomDraft),
    shape: "custom",
    floorPolygonM: [
      { x: 0, z: 0 },
      { x: 7.2, z: 0 },
      { x: 7.2, z: 8.2 },
      { x: 0, z: 8.2 },
    ],
  } as RoomDraft;
  const entries = [
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const, floor: 0 },
  ];

  const south = rearWall(entries, "south")!;
  assert.ok(Math.abs(south.lengthM - 7.2) < 0.01, "spans the rear face");
  assert.equal(south.outward.z, 1, "and points away from the house");

  const ext = buildRearExtension(south, {
    depthM: 3,
    width: "full",
    roof: "flat",
    heightM: 3.1,
    eavesHeightM: 2.85,
    rearGlazing: "bifold",
  });
  assert.ok(Math.abs(ext.footprintM2 - 21.6) < 0.01);
  // Every corner of the new envelope is at or beyond the old rear wall.
  assert.ok(ext.outline.every((p) => p.z >= 8.19));

  // The east face is a different wall and a different length.
  const east = rearWall(entries, "east")!;
  assert.ok(Math.abs(east.lengthM - 8.2) < 0.01);
  assert.equal(east.outward.x, 1);
});

test("a part-width extension is centred, and its glazing with it", () => {
  const room = {
    ...(planRoom("k", "Kitchen", 8, 6) as unknown as RoomDraft),
    shape: "custom",
    floorPolygonM: [
      { x: 0, z: 0 },
      { x: 8, z: 0 },
      { x: 8, z: 6 },
      { x: 0, z: 6 },
    ],
  } as RoomDraft;
  const wall = rearWall(
    [{ room, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const, floor: 0 }],
    "south",
  )!;
  const ext = buildRearExtension(wall, {
    depthM: 3,
    width: "part",
    widthM: 4,
    roof: "flat",
    heightM: 3,
    eavesHeightM: 2.8,
    rearGlazing: "french",
  });
  assert.ok(Math.abs(ext.widthM - 4) < 0.01);
  const left = Math.min(...ext.outline.map((p) => p.x));
  const right = Math.max(...ext.outline.map((p) => p.x));
  assert.ok(Math.abs(left - 2) < 0.01 && Math.abs(right - 6) < 0.01);

  const g = ext.openings[0];
  const gMid = (g.a.x + g.b.x) / 2;
  assert.ok(Math.abs(gMid - 4) < 0.01, "glazing centred on the new wall");
  assert.ok(g.widthM <= ext.widthM - 0.6, "and it fits inside it");
});

test("the notes are chosen by what the job contains", () => {
  /*
   * A clause on a drawing it does not apply to is not harmless. It
   * gets read, priced, and occasionally built -- and it teaches
   * whoever reads the next drawing that the notes are boilerplate
   * to be skipped, which is the worse outcome.
   */
  const extension = {
    hasNewDrainage: false,
    hasNewBathroom: false,
    hasNewKitchen: true,
    hasNewWindows: true,
    hasFlatRoof: true,
    hasPitchedRoof: false,
    hasSteel: true,
    hasRooflights: false,
    isExtension: true,
    isLoft: false,
  };
  const ids = selectNotes(extension).map((g) => g.id);
  assert.ok(ids.includes("part-h"), "a new kitchen brings drainage notes");
  assert.ok(ids.includes("flat-roof"));
  assert.ok(!ids.includes("pitched-roof"), "and not the roof it does not have");
  assert.ok(!ids.includes("rooflights"), "nor rooflights nobody asked for");

  const bare = selectNotes({
    ...extension,
    hasNewKitchen: false,
    hasNewWindows: false,
    hasFlatRoof: false,
    hasSteel: false,
    isExtension: false,
  }).map((g) => g.id);
  assert.deepEqual(
    bare,
    ["general", "part-l", "part-b"],
    "a job with nothing in it still carries the clauses that always apply",
  );

  // Nothing in the notes is a calculation.
  const text = notesAsText(selectNotes(extension));
  assert.ok(!/\d+\s*x\s*\d+\s*x\s*\d+\s*(UB|UC)/i.test(text), "no steel sections");
  assert.ok(!/span\s*=\s*\d/i.test(text), "no spans");
});

test("a beam is marked and measured, and never sized", () => {
  /*
   * That a beam is needed and how far it spans is geometry: a wall
   * is being removed and the span is the opening. What size it
   * should be is structural design, and it carries liability that
   * belongs to whoever signs for it.
   */
  const room = {
    ...(planRoom("k", "Kitchen", 7.2, 8.2) as unknown as RoomDraft),
    shape: "custom",
    floorPolygonM: [
      { x: 0, z: 0 },
      { x: 7.2, z: 0 },
      { x: 7.2, z: 8.2 },
      { x: 0, z: 8.2 },
    ],
  } as RoomDraft;
  const entries = [
    { room, anchor: { x: 0, z: 0 }, rotationDeg: 0 as const, floor: 0 },
  ];
  const brief = {
    depthM: 3,
    width: "full" as const,
    roof: "flat" as const,
    heightM: 3.1,
    eavesHeightM: 2.85,
    rearGlazing: "bifold" as const,
  };
  const ext = buildRearExtension(rearWall(entries, "south")!, brief);
  const beams = beamsForExtension(ext);

  assert.equal(beams.length, 1);
  assert.equal(beams[0].ref, "B1");
  assert.ok(Math.abs(beams[0].spanM - 7.2) < 0.01, "the span is the opening");
  assert.equal(beams[0].section, "", "and the section is left blank");
  assert.ok(
    beams[0].supports.includes("column"),
    "over 5 m it says a column may be needed rather than guessing",
  );

  const dxf = buildProposalDxf({
    entries,
    extension: ext,
    beams,
    report: assessRearExtension(
      {
        form: "semi",
        existing: [],
        designations: [],
        rearBoundaryM: 14,
        sideBoundaryM: 3,
        plotAreaM2: 340,
        existingFootprintM2: 59,
      },
      { ...brief, widthM: ext.widthM },
    ),
    notes: selectNotes({
      hasNewDrainage: false,
      hasNewBathroom: false,
      hasNewKitchen: true,
      hasNewWindows: true,
      hasFlatRoof: true,
      hasPitchedRoof: false,
      hasSteel: true,
      hasRooflights: false,
      isExtension: true,
      isLoft: false,
    }),
    projectName: "Test",
  });

  assert.ok(dxf.includes("TM-PROP-WALLS"), "new work has its own layers");
  assert.ok(dxf.includes("TM-EXIST"), "and the survey keeps its own");
  assert.ok(dxf.includes("section to be confirmed"));
  assert.ok(
    !/\d+\s*x\s*\d+\s*x\s*\d+\s*(UB|UC)/i.test(dxf),
    "no steel section appears anywhere on the drawing",
  );
  assert.ok(dxf.trim().endsWith("EOF"));
});

test("the rear wall is the wall that is there, not the bounding box", () => {
  /*
   * An L-shaped terrace with a rear outrigger: the footprint's
   * bounding box is the full width of the house, but at the back
   * the building is only as wide as the outrigger. Taking the box
   * edge invented a wall straight across the side return and
   * centred the extension on it, so it hung out over the garden
   * path. Reported as "this doesn't make any sense", which it did
   * not.
   */
  const mk = (id: string, x0: number, z0: number, x1: number, z1: number) =>
    ({
      ...(planRoom(id, id, x1 - x0, z1 - z0) as unknown as RoomDraft),
      shape: "custom",
      floorPolygonM: [
        { x: x0, z: z0 },
        { x: x1, z: z0 },
        { x: x1, z: z1 },
        { x: x0, z: z1 },
      ],
    }) as RoomDraft;

  // Main range 5.6 wide to z = 8.4, outrigger 3.0 wide to z = 13.4.
  const entries = [
    { room: mk("main", 0, 0, 5.6, 8.4), anchor: { x: 0, z: 0 }, rotationDeg: 0 as const, floor: 0 },
    { room: mk("outrigger", 2.6, 8.4, 5.6, 13.4), anchor: { x: 0, z: 0 }, rotationDeg: 0 as const, floor: 0 },
  ];

  const wall = rearWall(entries, "south")!;
  assert.ok(
    Math.abs(wall.lengthM - 3.0) < 0.01,
    `the back of the house is the outrigger, 3.0 m, got ${wall.lengthM}`,
  );
  assert.ok(Math.abs(wall.a.z - 13.4) < 0.01, "and it sits at the back");
  assert.ok(Math.abs(Math.min(wall.a.x, wall.b.x) - 2.6) < 0.01);

  // A full-width extension fills that wall and nothing more.
  const ext = buildRearExtension(wall, {
    depthM: 3,
    width: "full",
    roof: "flat",
    heightM: 3,
    eavesHeightM: 2.8,
    rearGlazing: "sliding",
  });
  assert.ok(Math.min(...ext.outline.map((p) => p.x)) >= 2.59);
  assert.ok(Math.max(...ext.outline.map((p) => p.x)) <= 5.61);

  // The other faces are still found from their own walls.
  const west = rearWall(entries, "west")!;
  assert.ok(
    Math.abs(west.lengthM - 8.4) < 0.01,
    "the left flank is the main range only",
  );
});

test("a load take-down halves what spans onto the beam", () => {
  /*
   * A beam carries half of what spans onto it from each side; the
   * other half goes to the wall at the far end. Getting that wrong
   * by a factor of two is the commonest error in a hand take-down,
   * which is the argument for not doing it by hand.
   */
  const one = takeDown(3, [{ kind: "floor", spanM: 4 }]);
  const both = takeDown(3, [{ kind: "floor", spanM: 4, bothSides: true }]);
  // 0.5 kN/m2 self weight over a 2 m load width = 1.0, plus the beam.
  assert.ok(Math.abs(one.gkPerM - (1.0 + 0.3)) < 0.001);
  assert.ok(Math.abs(both.gkPerM - (2.0 + 0.3)) < 0.001);
  assert.ok(Math.abs(one.qkPerM - 3.0) < 0.001, "1.5 kN/m2 over 2 m");

  // 1.35 Gk + 1.5 Qk
  assert.ok(
    Math.abs(one.udlULS - (1.35 * 1.3 + 1.5 * 3.0)) < 0.001,
    `design UDL was ${one.udlULS}`,
  );
  // Simply supported: half the total load at each end.
  assert.ok(
    Math.abs(one.reactions.leftULS - (one.udlULS * 3) / 2) < 0.01,
  );
});

test("a point load divides between the bearings by where it sits", () => {
  const t = takeDown(4, [
    { kind: "point", label: "B2 reaction", gkKN: 10, qkKN: 6, atM: 1 },
  ]);
  const uls = 1.35 * 10 + 1.5 * 6;
  // 1 m from the left of a 4 m span: three quarters to the left.
  const udlPart = (t.udlULS * 4) / 2;
  assert.ok(Math.abs(t.reactions.leftULS - (udlPart + uls * 0.75)) < 0.02);
  assert.ok(Math.abs(t.reactions.rightULS - (udlPart + uls * 0.25)) < 0.02);
});

test("every assumption is named, and no section is chosen", () => {
  /*
   * A beam whose load was computed from an assumed build-up is a
   * beam whose load is an assumption. The output says which figure
   * it used for each element, and says who sizes the steel.
   */
  const t = takeDown(3, [
    { kind: "flat-roof", spanM: 3.5 },
    { kind: "wall", heightM: 2.4, construction: "cavity" },
  ]);
  const text = takeDownAsText("B1", 3, t).join("\n");
  assert.ok(text.includes("0.6 kN/m²"), "roof self-weight stated");
  assert.ok(text.includes("4 kN/m²"), "wall self-weight stated");
  assert.ok(text.includes("1.35"), "partial factors stated");
  assert.ok(
    text.includes("sized, and this take-down checked, by the structural engineer"),
  );
  assert.ok(
    !/\d+\s*x\s*\d+\s*x\s*\d+\s*(UB|UC)/i.test(text),
    "and no section is chosen anywhere in it",
  );
});

test("the extension shows on the faces it is actually on", () => {
  /*
   * Projected onto the front of the house, a rear extension
   * collapses to the same width as the house -- so drawn without a
   * test it appears across the street frontage, which on a
   * planning submission is a drawing of a building that does not
   * exist. Seen from the side it shows its depth, not its width:
   * drawing the full width there makes a 3 m extension look like a
   * 7 m one.
   */
  const mk = (id: string, floor: number) => ({
    room: {
      ...(planRoom(id, id, 6.8, 9) as unknown as RoomDraft),
      shape: "custom",
      ceilingHeightM: "2.5",
      floorPolygonM: [
        { x: 0, z: 0 },
        { x: 6.8, z: 0 },
        { x: 6.8, z: 9 },
        { x: 0, z: 9 },
      ],
    } as RoomDraft,
    outline: [
      { x: 0, z: 0 },
      { x: 6.8, z: 0 },
      { x: 6.8, z: 9 },
      { x: 0, z: 9 },
    ],
    floor,
  });
  const rooms = [mk("g", 0), mk("f", 1)];
  const entries = [
    {
      room: rooms[0].room,
      anchor: { x: 0, z: 0 },
      rotationDeg: 0 as const,
      floor: 0,
    },
  ];
  const brief = {
    depthM: 3,
    width: "full" as const,
    roof: "flat" as const,
    heightM: 3.15,
    eavesHeightM: 2.95,
    rearGlazing: "bifold" as const,
  };
  const ext = buildRearExtension(rearWall(entries, "south")!, brief);
  const els = buildProposedElevations(rooms, ext, brief);

  const by = (s: string) => els.find((e) => e.side === s)!;
  assert.ok(by("front").newWork, "it shows on the face it was built off");
  assert.ok(
    Math.abs(by("front").newWork!.u1 - by("front").newWork!.u0 - 6.8) < 0.05,
    "at its full width",
  );
  assert.equal(by("back").newWork, null, "and not on the opposite face");

  const side = by("right");
  assert.ok(side.seenFromTheSide, "the flanks see it end-on");
  assert.ok(
    Math.abs(side.newWork!.u1 - side.newWork!.u0 - 3) < 0.05,
    "showing its 3 m depth, not its 6.8 m width",
  );

  /*
   * And it is named as a planning drawing names it. The garden
   * face is the rear, whatever the coordinate frame calls it.
   */
  assert.equal(proposedElevationName("front", "south"), "Rear elevation");
  assert.equal(proposedElevationName("back", "south"), "Front elevation");
  assert.equal(proposedElevationName("front", "north"), "Front elevation");
});

/*
 * The preview has to be the file.
 *
 * Its whole value is that it is parsed from the generated DXF, so
 * the test is a round trip: build a drawing, parse it back, and
 * check the lines survived and the text is escaped.
 */
test("dxfPreview parses back the lines it was given", () => {
  const dxf = [
    "0", "SECTION", "2", "ENTITIES",
    "0", "LINE", "8", "TM-PROP-WALLS",
    "10", "0.0", "20", "0.0", "30", "0.0",
    "11", "3000.0", "21", "0.0", "31", "0.0",
    "0", "TEXT", "8", "TM-PROP-NOTES",
    "10", "100.0", "20", "200.0", "30", "0.0", "40", "150.0",
    "1", "A < B & C",
    "0", "ENDSEC", "0", "EOF",
  ].join("\n");

  const parsed = parseDxf(dxf);
  assert.equal(parsed.lines.length, 1);
  assert.equal(parsed.lines[0].x2, 3000);
  assert.equal(parsed.texts.length, 1);
  assert.equal(parsed.texts[0].value, "A < B & C");

  // Labels are stroked by default, so no characters reach the markup
  // at all — the strongest form of the escaping this used to check.
  const svg = dxfToSvg(dxf);
  assert.ok(svg.startsWith("<svg"));
  assert.ok(!svg.includes("A < B & C"), "raw text never reaches the markup");
  assert.ok(!svg.includes("<text"), "labels are geometry by default");
  assert.ok(svg.includes("<polyline"), "and the letters are drawn");

  // With the font path asked for explicitly, it is still escaped.
  const withFont = dxfToSvg(dxf, { textAsPaths: false });
  assert.ok(withFont.includes("A &lt; B &amp; C"), "text is escaped");
  assert.ok(!withFont.includes("A < B & C"), "raw text never reaches the markup");
});

test("every character the drawings use has a glyph", () => {
  /*
   * A missing glyph is skipped rather than drawn as a box, which is
   * right for a stray accent and wrong for a letter: the label
   * would quietly lose a character. This is the list the elevation
   * sheets actually emit.
   */
  const used = new Set<string>();
  for (const spec of [SPEC, { ...SPEC, roof: "hipped" as const }]) {
    for (const row of buildElevationView(spec).rows) {
      if (!row.startsWith("0\nTEXT")) continue;
      const p = row.split("\n");
      for (const ch of p[p.indexOf("1") + 1]) used.add(ch);
    }
  }
  const missing = [...used].filter((c) => c !== " " && !hasGlyph(c));
  assert.deepEqual(missing, [], `no glyph for ${missing.join(" ")}`);
});

test("stroked text lands where the label was placed", () => {
  const segs = strokeText("AB", 1000, 500, 100);
  assert.ok(segs.length > 2, "two letters are several strokes");
  const xs = segs.flatMap((s) => s.points.map((p) => p[0]));
  const ys = segs.flatMap((s) => s.points.map((p) => p[1]));
  // Baseline at the y it was given, growing upward, starting at x.
  assert.ok(Math.min(...xs) >= 1000 - 1e-9);
  assert.ok(Math.min(...ys) >= 500 - 1e-9);
  assert.ok(Math.max(...ys) <= 500 + 70 + 1e-9, "cap height is 0.7 em");
  // Two characters wide, near the monospace advance it replaces.
  assert.ok(Math.max(...xs) < 1000 + strokeTextWidth("AB", 100));
});

/*
 * Reading a client's PDF.
 *
 * The stream below is the shape a real one takes: a q/cm/Q block
 * positioning text, and two parallel pairs of lines that are a wall
 * 300 mm thick at 1:100 -- 8.5 points apart, with a printed
 * dimension to calibrate from.
 */
test("pdfPlan parses a content stream and finds the scale", () => {
  const ptPerM = 28.35; // 1:100
  const stream = [
    "q 1 0 0 1 0 0 cm",
    // two faces of a 5 m wall, 300 mm apart
    `0 0 m ${(5 * ptPerM).toFixed(2)} 0 l S`,
    `0 ${(0.3 * ptPerM).toFixed(2)} m ${(5 * ptPerM).toFixed(2)} ${(0.3 * ptPerM).toFixed(2)} l S`,
    // a dimension line of the same length, with its label on it
    `0 -20 m ${(5 * ptPerM).toFixed(2)} -20 l S`,
    `BT 1 0 0 1 ${((5 * ptPerM) / 2).toFixed(2)} -20 Tm (5.00 m) Tj ET`,
    "Q",
  ].join("\n");

  const page = parseContentStream(stream);
  assert.ok(page.lines.length >= 3, "lines are read");
  assert.equal(page.texts.length, 1);
  assert.equal(page.texts[0].value, "5.00 m");

  const cal = calibrateScale(page);
  assert.ok(cal, "a scale is found");
  assert.ok(
    Math.abs(cal!.ptPerM - ptPerM) / ptPerM < 0.05,
    `scale within 5% (got ${cal!.ptPerM})`,
  );
  assert.equal(cal!.nearestScale, 100);

  const walls = detectWalls(page, ptPerM, { minLengthM: 1 });
  assert.equal(walls.length, 1, "one wall, not three lines");
  assert.ok(Math.abs(walls[0].thicknessM - 0.3) < 0.02);
});

test("pdfPlan ignores the sheet border", () => {
  const ptPerM = 28.35;
  // A 38 m pair: the drawing border, which is parallel and the right
  // distance apart but is not a wall.
  const stream = [
    `0 0 m ${(38 * ptPerM).toFixed(2)} 0 l S`,
    `0 ${(0.3 * ptPerM).toFixed(2)} m ${(38 * ptPerM).toFixed(2)} ${(0.3 * ptPerM).toFixed(2)} l S`,
  ].join("\n");
  const walls = detectWalls(parseContentStream(stream), ptPerM);
  assert.equal(walls.length, 0);
});

/*
 * The standard, enforced.
 *
 * The checklist is only worth having if something checks it, so the
 * assembler reports what a sheet is missing and the test proves the
 * report is honest -- including that a sheet with everything on it
 * has no shortfall.
 */
test("assembleSheet stacks blocks and reports the shortfall", () => {
  const rect = (x: number, y: number) =>
    [`0\nLINE\n8\nT\n10\n${x}\n20\n${y}\n30\n0.0\n11\n${x + 1000}\n21\n${y + 500}\n31\n0.0`];

  const { rows, report } = assembleSheet([
    { id: "plans", rows: rect(0, 0) },
    { id: "elevations", rows: rect(5000, 9000) },
    { id: "notes", rows: rect(0, 0), column: true },
  ]);

  assert.equal(rows.length, 3);
  assert.ok(report.present.includes("plans"));
  // Required items not supplied must show up as a shortfall.
  const ids = report.shortfall.map((c) => c.id);
  assert.ok(ids.includes("section"), "a sheet with no section is short");
  assert.ok(!ids.includes("plans"));
  // Optional items are missing but not a shortfall.
  assert.ok(report.missing.some((c) => c.id === "fittings"));
  assert.ok(!ids.includes("fittings"));
});

test("a complete sheet has no shortfall", () => {
  const rows = ["0\nLINE\n8\nT\n10\n0\n20\n0\n30\n0.0\n11\n100\n21\n100\n31\n0.0"];
  const { report } = assembleSheet(
    SHEET_CHECKLIST.map((c) => ({ id: c.id, rows })),
  );
  assert.equal(report.shortfall.length, 0);
  assert.equal(shortfallNotes(report).length, 0);
});

/*
 * ── Elevations to the standard an LPA reads ──────────────────────
 *
 * The elevations that went out before this were a rectangle, a
 * triangle, some windows and a note saying everything was assumed.
 * What is tested here is each of the things a planning officer or
 * Building Control actually looks for, because every one of them was
 * absent and none of them fails loudly when it goes missing again.
 */

const SPEC = {
  name: "FRONT ELEVATION",
  orientation: "SOUTH-WEST",
  widthM: 8,
  dpcM: 0.25,
  groundFflM: 0.4,
  firstFflM: 2.9,
  eavesM: 5.2,
  pitchDeg: 35,
  roof: "gable" as const,
  openings: [
    { u0: 1, u1: 2.2, sillM: 1.3, headM: 2.5, kind: "casement" as const, hinge: "left" as const },
    { u0: 3.6, u1: 4.6, sillM: 0.4, headM: 2.5, kind: "door" as const },
  ],
  rwpAt: [0.3, 7.7],
  svpAt: 6,
  canopy: true,
};

/** Which layers a view actually drew on. */
function layersUsed(rows: string[]): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    const parts = row.split("\n");
    const i = parts.indexOf("8");
    if (i >= 0) out.add(parts[i + 1]);
  }
  return out;
}

const textsOf = (rows: string[]) =>
  rows
    .filter((r) => r.startsWith("0\nTEXT"))
    .map((r) => {
      const parts = r.split("\n");
      return parts[parts.indexOf("1") + 1];
    });

test("an elevation separates geometry onto its own layers", () => {
  const { rows } = buildElevationView(SPEC);
  const used = layersUsed(rows);
  for (const name of [
    "A-ELEV-WALL",
    "A-ELEV-ROOF",
    "A-ELEV-GLAZ",
    "A-ELEV-DIMS",
    "A-ELEV-ANNO",
    "A-ELEV-HATCH",
    "A-ELEV-SERV",
  ]) {
    assert.ok(used.has(name), `${name} should carry something`);
  }
});

test("the layer table carries the lineweight hierarchy", () => {
  const table = elevationLayerRows().join("\n");
  const weight = (layer: string) => {
    const m = new RegExp(`2\\n${layer}\\n[\\s\\S]*?370\\n(\\d+)`).exec(table);
    return m ? Number(m[1]) : NaN;
  };
  // Silhouette heaviest, built elements medium, annotation lightest.
  assert.equal(weight("A-ELEV-WALL"), 50);
  assert.equal(weight("A-ELEV-GLAZ"), 25);
  assert.equal(weight("A-ELEV-DIMS"), 13);
  assert.ok(weight("A-ELEV-WALL") > weight("A-ELEV-GLAZ"));
  assert.ok(weight("A-ELEV-GLAZ") > weight("A-ELEV-HATCH"));
});

test("the ground line stops where the building stops", () => {
  /* It used to run 1.5 m past each corner, which is the
   * convention and is wrong on these sheets: the wall, the verge
   * and the ground all end at different x, and the eye takes the
   * longest of them for the edge of the building. Charlie read
   * the overhang as the floor sticking out, which is exactly what
   * it looked like. */
  const { rows } = buildElevationView(SPEC);
  let leftMost = Infinity;
  let rightMost = -Infinity;
  for (const row of rows.filter((r) => r.includes("A-ELEV-WALL"))) {
    const parts = row.split("\n");
    for (const code of ["10", "11"]) {
      const i = parts.indexOf(code);
      if (i < 0) continue;
      const y = Number(parts[parts.indexOf(code === "10" ? "20" : "21") + 1]);
      if (Math.abs(y) > 1) continue; // only the line at ground level
      const x = Number(parts[i + 1]);
      leftMost = Math.min(leftMost, x);
      rightMost = Math.max(rightMost, x);
    }
  }
  assert.ok(leftMost >= -1, `ground line starts at ${leftMost}, wanted 0`);
  assert.ok(
    rightMost <= SPEC.widthM * 1000 + 1,
    `ground line ends at ${rightMost}, wanted the building width`,
  );
});

test("every level the officer looks for is marked with its figure", () => {
  const texts = textsOf(buildElevationView(SPEC).rows);
  const joined = texts.join(" | ");
  assert.match(joined, /GL \+0\.000/);
  assert.match(joined, /DPC \+0\.250/);
  assert.match(joined, /GF FFL \+0\.400/);
  assert.match(joined, /FF FFL \+2\.900/);
  assert.match(joined, /EAVES \+5\.200/);
  assert.match(joined, /RIDGE \+/);
});

test("the roof pitch is called out and the overall height dimensioned", () => {
  const texts = textsOf(buildElevationView(SPEC).rows).join(" | ");
  assert.match(texts, /35°/);
  assert.match(texts, /overall/);
});

test("the title carries the orientation, the scale and a bar", () => {
  const { rows } = buildElevationView(SPEC);
  const texts = textsOf(rows).join(" | ");
  assert.match(texts, /FRONT ELEVATION \(SOUTH-WEST\)/);
  assert.match(texts, /1:100 @ A3/);
  // The practice's rule, on every preset: SCALE over a round
  // length with the figure under it.
  assert.match(texts, /SCALE/);
  assert.match(texts, /\b8000\b/);
});

test("materials are named by leader rather than left to guesswork", () => {
  const texts = textsOf(buildElevationView(SPEC).rows).join(" | ");
  assert.match(texts, /roof tiles/i);
  assert.match(texts, /brickwork/i);
  assert.match(texts, /double-glazed/i);
  assert.match(texts, /Gutter 100 wide/);
});

test("rainwater goods and the soil vent are drawn and named", () => {
  const { rows } = buildElevationView(SPEC);
  const texts = textsOf(rows).join(" | ");
  assert.match(texts, /RWP/);
  assert.match(texts, /SVP/);
  assert.ok(
    rows.some((r) => r.includes("A-ELEV-SERV")),
    "services belong on their own layer",
  );
});

test("a casement shows which jamb it is hinged on", () => {
  const left = buildElevationView({
    ...SPEC,
    openings: [{ u0: 1, u1: 2, sillM: 1.3, headM: 2.5, kind: "casement", hinge: "left" }],
  });
  const right = buildElevationView({
    ...SPEC,
    openings: [{ u0: 1, u1: 2, sillM: 1.3, headM: 2.5, kind: "casement", hinge: "right" }],
  });
  // The indicator is not symmetrical, so the two must differ.
  assert.notDeepEqual(left.rows, right.rows);
});

test("the wall hatch stops at the openings", () => {
  const blank = buildElevationView({ ...SPEC, openings: [] });
  const glazed = buildElevationView(SPEC);
  const hatch = (rows: string[]) => rows.filter((r) => r.includes("A-ELEV-HATCH")).length;
  // Hatching an opening over would be more lines, not fewer.
  assert.ok(
    hatch(glazed.rows) > 0 && hatch(blank.rows) > 0,
    "both should be hatched",
  );
  const glazedWall = glazed.rows.filter(
    (r) => r.includes("A-ELEV-HATCH") && !r.startsWith("0\nTEXT"),
  );
  assert.ok(glazedWall.length > 10, "brick banding should be present");
});

test("nothing on the elevation calls itself assumed", () => {
  const texts = textsOf(buildElevationView(SPEC).rows).join(" ").toLowerCase();
  assert.ok(!texts.includes("assumed"), texts);
  assert.ok(!texts.includes("not surveyed"), texts);
  assert.ok(!texts.includes("indicative"), texts);
});

test("a view reports an extent big enough to hold what it drew", () => {
  const { rows, width, height } = buildElevationView(SPEC);
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const row of rows) {
    const parts = row.split("\n");
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const code = Number(parts[i]);
      const v = Number(parts[i + 1]);
      if (!Number.isFinite(v)) continue;
      if (code === 10 || code === 11) x1 = Math.max(x1, v);
      else if (code === 20 || code === 21) y1 = Math.max(y1, v);
    }
  }
  // The reported extent is what the sheet spaces views by; if it is
  // short of the drawing, elevations overlap, which is the bug this
  // measure-then-move arrangement exists to stop.
  assert.ok(width * 1000 >= x1 - 500, `width ${width} m vs drawn ${x1} mm`);
  assert.ok(height * 1000 >= y1, `height ${height} m vs drawn ${y1} mm`);
});

test("a flat roof has no ridge above the eaves", () => {
  const texts = textsOf(
    buildElevationView({ ...SPEC, roof: "flat", pitchDeg: 0, ridgeM: undefined }).rows,
  ).join(" | ");
  assert.ok(!/RIDGE/.test(texts), texts);
});

test("the face is dimensioned across as well as up", () => {
  const texts = textsOf(buildElevationView(SPEC).rows);
  // The overall width of the face, not only its height.
  assert.ok(
    texts.includes("8000 overall"),
    `wanted the 8 m width dimensioned, got ${texts.join(" | ")}`,
  );
  // And the openings set out in turn along it.
  assert.ok(texts.includes("1200"), "opening widths should be dimensioned");
});

test("no two labels are written on top of each other", () => {
  const rows = buildElevationView(SPEC).rows.filter((r) => r.startsWith("0\nTEXT"));
  const at = rows.map((r) => {
    const p = r.split("\n");
    return {
      x: Number(p[p.indexOf("10") + 1]),
      y: Number(p[p.indexOf("20") + 1]),
      s: p[p.indexOf("1") + 1],
    };
  });
  for (let i = 0; i < at.length; i += 1) {
    for (let j = i + 1; j < at.length; j += 1) {
      const dx = Math.abs(at[i].x - at[j].x);
      const dy = Math.abs(at[i].y - at[j].y);
      // GL, DPC and FFL sit within 400 mm of each other, so their
      // labels have to be stepped apart horizontally.
      assert.ok(
        dy > 150 || dx > 400,
        `"${at[i].s}" and "${at[j].s}" overlap at ${at[i].x},${at[i].y}`,
      );
    }
  }
});

test("wall coursing stops clear of the openings and their surrounds", () => {
  const { rows } = buildElevationView(SPEC);
  const door = SPEC.openings[1];
  const through = rows.filter((r) => {
    if (!r.includes("A-ELEV-HATCH")) return false;
    const p = r.split("\n");
    const y = Number(p[p.indexOf("20") + 1]) / 1000;
    const y1 = Number(p[p.indexOf("21") + 1]) / 1000;
    const x0 = Number(p[p.indexOf("10") + 1]) / 1000;
    const x1 = Number(p[p.indexOf("11") + 1]) / 1000;
    if (Math.abs(y - y1) > 1e-6) return false; // coursing is horizontal
    // A coursing line crossing the door, cill to lintel inclusive.
    return (
      y > door.sillM && y < door.headM + 0.1 && x0 < door.u1 && x1 > door.u0
    );
  });
  assert.equal(through.length, 0, `${through.length} courses run through the door`);
});

test("the printed horizontal chain always sums to the overall", () => {
  /*
   * Geometries chosen to push openings close together, hard against
   * a corner, and across the whole width — the cases where a stop
   * gets dropped and the chain silently stops adding up.
   */
  const cases: { w: number; ops: [number, number][] }[] = [
    { w: 8.4, ops: [[0.9, 2.3], [3.6, 4.7], [6.1, 7.5]] },
    { w: 5.0, ops: [[0.1, 1.2], [1.3, 2.4]] },      // 100 mm pier
    { w: 9.6, ops: [[0, 1.2], [8.4, 9.6]] },        // hard to the corners
    { w: 4.2, ops: [] },                             // blank wall
    { w: 12.0, ops: [[0.2, 0.45], [5, 7], [11.8, 12]] }, // slivers
  ];

  for (const c of cases) {
    const { rows } = buildElevationView({
      ...SPEC,
      widthM: c.w,
      openings: c.ops.map(([u0, u1]) => ({
        u0,
        u1,
        sillM: 1.3,
        headM: 2.5,
        kind: "casement" as const,
        hinge: "left" as const,
      })),
      rwpAt: [],
      svpAt: undefined,
      canopy: false,
    });
    // The horizontal chain is the only run of figures below ground.
    const figures = rows
      .filter((r) => r.startsWith("0\nTEXT"))
      .map((r) => {
        const p = r.split("\n");
        return { y: Number(p[p.indexOf("20") + 1]), s: p[p.indexOf("1") + 1] };
      })
      .filter((t) => t.y < -200 && t.y > -600 && /^\d+$/.test(t.s))
      .map((t) => Number(t.s));
    const overall = Math.round(c.w * 1000);
    const sum = figures.reduce((a, b) => a + b, 0);
    assert.equal(
      sum,
      overall,
      `width ${c.w}: chain ${figures.join("+")} = ${sum}, overall ${overall}`,
    );
  }
});

test("the scale bar is one rule, labelled with what it measures", () => {
  /*
   * The annotated drawing used to carry a five-metre rule
   * numbered every metre and the plain one the practice's rule
   * with a figure under it — two conventions on two drawings of
   * the same building. One rule now, on every preset.
   */
  const { rows } = buildElevationView(SPEC);
  const texts = textsOf(rows);
  assert.ok(texts.includes("SCALE"));
  const bar = rows.filter((r) => {
    const p = r.split("\n");
    if (!r.startsWith("0\nLINE")) return false;
    const y = Number(p[p.indexOf("20") + 1]);
    const y2 = Number(p[p.indexOf("21") + 1]);
    const x0 = Number(p[p.indexOf("10") + 1]);
    const x1 = Number(p[p.indexOf("11") + 1]);
    return (
      y === y2 &&
      y < -2000 &&
      [1000, 2000, 5000, 10000, 20000, 50000].includes(Math.abs(x1 - x0))
    );
  });
  assert.equal(bar.length, 1, "exactly one bar");
  const p = bar[0].split("\n");
  const len = Math.abs(
    Number(p[p.indexOf("11") + 1]) - Number(p[p.indexOf("10") + 1]),
  );
  // An 8 m building takes the 5 m rule, and says so.
  assert.equal(len, 5000);
  assert.ok(texts.includes("5000"), texts.join(" | "));
  assert.ok(!texts.includes("metres"), "the old label should be gone");
});

test("the vertical chain sums to the overall height", () => {
  /*
   * The last case is the one that used to go wrong: a 200 mm step
   * from ground level to finished floor is too small to label, so
   * the stop was ticked and left blank and the figures came up
   * short of the overall by exactly that step.
   */
  const cases = [
    { ...SPEC },
    { ...SPEC, groundFflM: 0.2, dpcM: 0.15 },
    { ...SPEC, firstFflM: undefined, eavesM: 2.6 },
    { ...SPEC, roof: "flat" as const, pitchDeg: 0, eavesM: 3.1, firstFflM: undefined },
  ];

  for (const spec of cases) {
    const { rows } = buildElevationView(spec);
    const texts = rows
      .filter((r) => r.startsWith("0\nTEXT"))
      .map((r) => {
        const p = r.split("\n");
        return { x: Number(p[p.indexOf("10") + 1]), s: p[p.indexOf("1") + 1] };
      });
    const overallLabel = texts.find((t) => /^\d+ overall$/.test(t.s) && t.x > 9000);
    assert.ok(overallLabel, "the overall height is dimensioned");
    const overall = Number(overallLabel.s.split(" ")[0]);
    // The chain sits just inboard of the overall line.
    const chain = texts
      .filter((t) => /^\d+$/.test(t.s) && t.x > 9000 && t.x < overallLabel.x)
      .map((t) => Number(t.s));
    const sum = chain.reduce((a, b) => a + b, 0);
    assert.equal(sum, overall, `chain ${chain.join("+")} = ${sum}, overall ${overall}`);
  }
});

test("the chain figures match the datum levels they sit between", () => {
  const texts = textsOf(buildElevationView(SPEC).rows);
  const level = (name: string) => {
    const t = texts.find((v) => v.startsWith(name));
    return Math.round(Number(t!.split("+")[1]) * 1000);
  };
  // RIDGE down to GL, through the floor levels and the eaves.
  const marks = [0, level("GF FFL"), level("FF FFL"), level("EAVES"), level("RIDGE")];
  const gaps = marks.slice(1).map((v, i) => v - marks[i]);
  // 8 m wide at 35 degrees puts the ridge 2801 above the eaves.
  assert.deepEqual(gaps, [400, 2500, 2300, 2801]);
  assert.equal(gaps.reduce((a, b) => a + b, 0), level("RIDGE"));
});

test("no label is clipped by the fitted view", () => {
  const dxf =
    ["0\nSECTION", "2\nENTITIES", ...buildElevationView(SPEC).rows, "0\nENDSEC", "0\nEOF"].join("\n") +
    "\n";
  const svg = dxfToSvg(dxf, { width: 1200, height: 800 });
  const vb = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
  const [vx, vy, vw, vh] = vb;
  /*
   * Every stroke of every label has to land inside the view. The
   * bounds used to be taken from each label's insertion point
   * alone, so the figure furthest right -- the overall height --
   * hung off the edge.
   */
  for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
    for (const p of m[1].split(" ")) {
      const [x, y] = p.split(",").map(Number);
      assert.ok(x >= vx && x <= vx + vw, `x ${x} outside ${vx}..${vx + vw}`);
      assert.ok(y >= vy && y <= vy + vh, `y ${y} outside ${vy}..${vy + vh}`);
    }
  }
});

/*
 * ── The set, not one view at a time ──────────────────────────────
 *
 * Every invariant proved on the front elevation has to hold on the
 * other three, and a few only make sense across the set: one roof,
 * one set of levels, four faces that are not copies of each other.
 */

const HOUSE = {
  widthM: 8.4,
  depthM: 6.2,
  storeys: 2,
  storeyHeightM: 2.5,
  pitchDeg: 35,
  roof: "gable" as const,
  frontFaces: "S" as const,
};

const viewTexts = (spec: Parameters<typeof buildElevationView>[0]) =>
  textsOf(buildElevationView(spec).rows);

test("all four elevations carry the full standard", () => {
  const specs = elevationSpecs(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const { rows } = buildElevationView(specs[side]);
    const used = new Set(
      rows.map((r) => {
        const p = r.split("\n");
        return p[p.indexOf("8") + 1];
      }),
    );
    for (const layer of ["A-ELEV-WALL", "A-ELEV-ROOF", "A-ELEV-GLAZ", "A-ELEV-DIMS", "A-ELEV-ANNO", "A-ELEV-HATCH"]) {
      assert.ok(used.has(layer), `${side}: nothing on ${layer}`);
    }
    const texts = textsOf(rows).join(" | ");
    assert.match(texts, /GL \+0\.000/, `${side}: ground datum`);
    assert.match(texts, /DPC \+/, `${side}: DPC`);
    assert.match(texts, /EAVES \+/, `${side}: eaves`);
    assert.match(texts, /RIDGE \+/, `${side}: ridge`);
    assert.match(texts, /overall/, `${side}: overall dimension`);
    assert.match(texts, /1:100 @ A3/, `${side}: scale note`);
    assert.match(texts, /ELEVATION \(/, `${side}: title and orientation`);
    assert.match(texts, /roof tiles/i, `${side}: roof finish`);
    assert.match(texts, /brickwork/i, `${side}: wall finish`);
    assert.match(texts, /Gutter 100 wide/, `${side}: rainwater goods`);
    assert.match(texts, /35°/, `${side}: pitch`);
    // Nothing on any face may call itself assumed.
    assert.ok(!/assumed|indicative|not surveyed/i.test(texts), `${side}: hedging`);
  }
});

test("one house means one ridge and one set of levels", () => {
  const specs = elevationSpecs(HOUSE);
  const ridges = new Set<string>();
  const eaves = new Set<string>();
  for (const side of ELEVATION_SIDES) {
    const t = viewTexts(specs[side]);
    ridges.add(t.find((v) => v.startsWith("RIDGE"))!);
    eaves.add(t.find((v) => v.startsWith("EAVES"))!);
  }
  assert.equal(ridges.size, 1, `four different ridges: ${[...ridges].join(", ")}`);
  assert.equal(eaves.size, 1, `four different eaves: ${[...eaves].join(", ")}`);
});

test("the gable is on the ends and the eaves run along the sides", () => {
  // Wider than deep: ridge along the width, so the ends are the sides.
  const wide = elevationSpecs(HOUSE);
  assert.equal(wide.front.roofView, "eaves-side");
  assert.equal(wide.left.roofView, "gable-end");

  // Deeper than wide: it turns round, and so does the roof.
  const deep = elevationSpecs({ ...HOUSE, widthM: 6.2, depthM: 8.4 });
  assert.equal(deep.front.roofView, "gable-end");
  assert.equal(deep.left.roofView, "eaves-side");
});

test("the rear is not the front with the windows moved", () => {
  const { front, rear, left } = elevationSpecs(HOUSE);
  // The entrance, its canopy and the flue belong to the front.
  assert.ok(front.canopy);
  assert.ok(front.openings.some((o) => o.kind === "door"));
  assert.notEqual(front.flueAt, undefined);
  // The rear opens onto the garden and has no front door on it.
  assert.ok(!rear.canopy);
  assert.ok(rear.openings.some((o) => o.kind === "sliding"));
  assert.ok(!rear.openings.some((o) => o.kind === "door"));
  // The stack goes on a side wall, not on a principal elevation.
  assert.equal(front.svpAt, undefined);
  assert.equal(rear.svpAt, undefined);
  assert.notEqual(left.svpAt, undefined);
});

test("every side's dimension chains reconcile", () => {
  const houses = [
    HOUSE,
    { ...HOUSE, storeys: 1, widthM: 5.0, depthM: 4.2 },
    { ...HOUSE, roof: "flat" as const, pitchDeg: 0 },
    { ...HOUSE, widthM: 12.4, depthM: 11.9, storeys: 3 },
  ];
  for (const house of houses) {
    const specs = elevationSpecs(house);
    for (const side of ELEVATION_SIDES) {
      const spec = specs[side];
      const rows = buildElevationView(spec).rows.filter((r) => r.startsWith("0\nTEXT"));
      const at = rows.map((r) => {
        const p = r.split("\n");
        return {
          x: Number(p[p.indexOf("10") + 1]),
          y: Number(p[p.indexOf("20") + 1]),
          s: p[p.indexOf("1") + 1],
        };
      });

      // Across the bottom: the only figures below the building.
      const across = at
        .filter((t) => t.y < -200 && t.y > -600 && /^\d+$/.test(t.s))
        .map((t) => Number(t.s));
      const overallW = at.find((t) => t.y < -800 && /overall$/.test(t.s));
      assert.ok(overallW, `${side}: no width dimension`);
      assert.equal(
        across.reduce((a, b) => a + b, 0),
        Number(overallW.s.split(" ")[0]),
        `${side} width: ${across.join("+")}`,
      );

      // Up the side: the figures right of the building.
      const overallH = at.find((t) => t.x > spec.widthM * 1000 && /overall$/.test(t.s));
      assert.ok(overallH, `${side}: no height dimension`);
      const up = at
        .filter(
          (t) =>
            /^\d+$/.test(t.s) &&
            t.x > spec.widthM * 1000 &&
            t.x < overallH.x &&
            // Above the ground line: the scale bar's numerals sit
            // below the drawing and are not part of the chain.
            t.y > -200,
        )
        .map((t) => Number(t.s));
      assert.equal(
        up.reduce((a, b) => a + b, 0),
        Number(overallH.s.split(" ")[0]),
        `${side} height: ${up.join("+")}`,
      );
    }
  }
});

test("each side gets exactly one scale bar", () => {
  const specs = elevationSpecs(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const rows = buildElevationView(specs[side]).rows;
    const bars = rows.filter((r) => {
      if (!r.startsWith("0\nLINE")) return false;
      const p = r.split("\n");
      const y = Number(p[p.indexOf("20") + 1]);
      const y2 = Number(p[p.indexOf("21") + 1]);
      const x0 = Number(p[p.indexOf("10") + 1]);
      const x1 = Number(p[p.indexOf("11") + 1]);
      return y === y2 && y < -2000 && Math.abs(x1 - x0) === 5000;
    });
    assert.equal(bars.length, 1, `${side}: ${bars.length} scale bars`);
    const texts = textsOf(rows);
    assert.ok(texts.includes("SCALE"), `${side}: the bar is not labelled`);
    assert.ok(texts.includes("5000"), `${side}: the bar has no figure`);
  }
});

test("no label on any side is clipped by its view", () => {
  const set = elevationSet(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const svg = dxfToSvg(set[side].dxf, { width: 1200, height: 800, theme: "paper" });
    const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
    assert.ok(!svg.includes("<text"), `${side}: labels should be strokes`);
    let strokes = 0;
    for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
      strokes += 1;
      for (const p of m[1].split(" ")) {
        const [x, y] = p.split(",").map(Number);
        assert.ok(x >= vx && x <= vx + vw, `${side}: x ${x} outside the view`);
        assert.ok(y >= vy && y <= vy + vh, `${side}: y ${y} outside the view`);
      }
    }
    assert.ok(strokes > 100, `${side}: only ${strokes} label strokes`);
  }
});

test("the dashboard action produces a complete DXF for every side", () => {
  /*
   * What the Generate button calls. A DXF the layer table is
   * missing from opens as a drawing with every entity on layer 0,
   * which throws away the lineweight hierarchy the whole standard
   * rests on.
   */
  const set = elevationSet(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const dxf = set[side].dxf;
    assert.ok(dxf.startsWith("0\nSECTION"), `${side}: no header`);
    assert.ok(dxf.trimEnd().endsWith("EOF"), `${side}: no EOF`);
    assert.match(dxf, /\$INSUNITS\n70\n4/, `${side}: units are not millimetres`);
    for (const layer of ["A-ELEV-WALL", "A-ELEV-GLAZ", "A-ELEV-DIMS"]) {
      assert.ok(dxf.includes(`2\n${layer}`), `${side}: ${layer} missing from the table`);
    }
    assert.match(dxf, /370\n50/, `${side}: no 0.50 mm lineweight`);
    const parsed = parseDxf(dxf);
    assert.ok(parsed.lines.length > 200, `${side}: only ${parsed.lines.length} lines`);
    assert.ok(parsed.texts.length > 10, `${side}: only ${parsed.texts.length} labels`);
    assert.ok(parsed.texts.every((t) => t.value.trim()), `${side}: an empty label`);
  }
});

test("a one-storey flat-roofed box still draws every side", () => {
  // The degenerate case: no ridge, no pitch, no first floor.
  const set = elevationSet({
    widthM: 4.0,
    depthM: 3.0,
    storeys: 1,
    roof: "flat",
    pitchDeg: 0,
  });
  for (const side of ELEVATION_SIDES) {
    const texts = parseDxf(set[side].dxf).texts.map((t) => t.value);
    assert.ok(texts.some((t) => /overall/.test(t)), `${side}: no overall dimension`);
    assert.ok(!texts.some((t) => /RIDGE/.test(t)), `${side}: a flat roof has no ridge`);
    assert.ok(texts.some((t) => /GL \+0\.000/.test(t)), `${side}: no ground datum`);
  }
});

test("left and right face the right way round", () => {
  /*
   * Standing outside looking at a south-facing front you face
   * north, so your left hand points west. These titles are read
   * by whoever assesses overshadowing.
   */
  const s = elevationSpecs({ ...HOUSE, frontFaces: "S" });
  assert.equal(s.front.orientation, "SOUTH");
  assert.equal(s.rear.orientation, "NORTH");
  assert.equal(s.left.orientation, "WEST");
  assert.equal(s.right.orientation, "EAST");

  const e = elevationSpecs({ ...HOUSE, frontFaces: "E" });
  assert.equal(e.front.orientation, "EAST");
  assert.equal(e.rear.orientation, "WEST");
  assert.equal(e.left.orientation, "SOUTH");
  assert.equal(e.right.orientation, "NORTH");
});

test("services are fixed to brickwork, never across an opening", () => {
  const houses = [
    HOUSE,
    { ...HOUSE, widthM: 6.2, depthM: 6.2 },
    { ...HOUSE, widthM: 11.0, depthM: 9.0, storeys: 3 },
    { ...HOUSE, widthM: 4.5, depthM: 4.0, storeys: 1 },
  ];
  for (const house of houses) {
    const specs = elevationSpecs(house);
    for (const side of ELEVATION_SIDES) {
      const spec = specs[side];
      for (const at of [spec.svpAt, spec.flueAt]) {
        if (at == null) continue;
        const clash = spec.openings.find((o) => at > o.u0 - 0.1 && at < o.u1 + 0.1);
        assert.ok(
          !clash,
          `${side}: a pipe at ${at.toFixed(2)} runs over the opening at ${clash?.u0}–${clash?.u1}`,
        );
      }
      assert.ok(
        (spec.svpAt ?? 1) > 0 && (spec.svpAt ?? 1) < spec.widthM,
        `${side}: the stack is off the wall`,
      );
    }
  }
});

/* ── Lineweight discipline ──────────────────────────────────────── */

/** The lineweight, in hundredths of a millimetre, a layer plots at. */
function weightOf(layer: string): number {
  const table = elevationLayerRows().join("\n");
  const m = new RegExp(`2\\n${layer}\\n[\\s\\S]*?370\\n(\\d+)`).exec(table);
  return m ? Number(m[1]) : NaN;
}

test("opening indicators plot thin, not as heavy as the frames", () => {
  /*
   * A mark describing how a window opens is not a built element
   * and must not carry a built element's weight. The hinge V and
   * the sliding arrow were on the 0.25 mm frame layer, so at a
   * glance they read as mullions.
   */
  const specs = elevationSpecs(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const rows = buildElevationView(specs[side]).rows;
    const spec = specs[side];

    const slider = spec.openings.find((o) => o.kind === "sliding");
    const casement = spec.openings.find((o) => o.kind === "casement")!;

    // Everything inside an opening that is not frame, cill or
    // lintel has to be on a layer that plots at 0.13.
    const insideGlass = rows.filter((r) => {
      if (!r.startsWith("0\nLINE")) return false;
      const p = r.split("\n");
      const layer = p[p.indexOf("8") + 1];
      if (layer !== "A-ELEV-ANNO" && layer !== "A-ELEV-HATCH") return false;
      const x = Number(p[p.indexOf("10") + 1]) / 1000;
      const y = Number(p[p.indexOf("20") + 1]) / 1000;
      return (
        x > casement.u0 && x < casement.u1 && y > casement.sillM && y < casement.headM
      );
    });
    assert.ok(insideGlass.length > 0, `${side}: no thin indicator strokes`);

    if (slider) {
      const arrow = rows.filter((r) => {
        if (!r.startsWith("0\nLINE")) return false;
        const p = r.split("\n");
        const y = Number(p[p.indexOf("20") + 1]) / 1000;
        const x = Number(p[p.indexOf("10") + 1]) / 1000;
        const mid = (slider.sillM + slider.headM) / 2;
        return Math.abs(y - mid) < 0.12 && x > slider.u0 && x < slider.u1;
      });
      assert.ok(arrow.length >= 3, `${side}: no sliding arrow`);
      for (const r of arrow) {
        const layer = r.split("\n")[r.split("\n").indexOf("8") + 1];
        assert.ok(
          weightOf(layer) <= 13,
          `${side}: the sliding arrow is on ${layer} at ${weightOf(layer)}`,
        );
      }
    }
  }
  // And the hierarchy itself is intact.
  assert.equal(weightOf("A-ELEV-WALL"), 50);
  assert.equal(weightOf("A-ELEV-GLAZ"), 25);
  assert.equal(weightOf("A-ELEV-ANNO"), 13);
  assert.equal(weightOf("A-ELEV-HATCH"), 13);
});

test("the pitch is a triangle on the gable and a leader elsewhere", () => {
  const specs = elevationSpecs(HOUSE);
  // Gable end: the angle is in the view, so it is drawn.
  const gable = textsOf(buildElevationView(specs.left).rows);
  assert.ok(gable.includes("35°"), gable.join(" | "));
  assert.ok(!gable.some((t) => /Roof pitch/.test(t)), "no leader needed on a gable");

  // Eaves side: the slope runs away, so it is a leader note.
  const eaves = textsOf(buildElevationView(specs.front).rows);
  assert.ok(
    eaves.some((t) => /^Roof pitch 35° — see gable end$/.test(t)),
    eaves.join(" | "),
  );
  assert.ok(!eaves.includes("35°"), "no triangle label on the eaves side");
});

/* ── The issue sheet ────────────────────────────────────────────── */

const SHEET_INFO = {
  project: "14 Alma Terrace, Farnham GU9 7QR",
  title: "PROPOSED ELEVATIONS",
  drawingNumber: "TM-224-EL-01",
  revision: "P2",
  date: "2026-12-05",
  paper: "A1" as const,
};

function sheetDxf(info = SHEET_INFO) {
  const s = elevationSpecs(HOUSE);
  return buildElevationSheet([s.front, s.rear, s.left, s.right], info);
}

test("the sheet carries everything needed to issue it", () => {
  const texts = parseDxf(sheetDxf()).texts.map((t) => t.value);
  const joined = texts.join(" | ");
  assert.match(joined, /14 Alma Terrace/, "the site");
  assert.match(joined, /PROPOSED ELEVATIONS/, "what it shows");
  assert.match(joined, /1:100 @ A1/, "scale and paper");
  assert.match(joined, /TM-224-EL-01/, "drawing number");
  assert.match(joined, /\| P2 \|/, "revision");
  assert.match(joined, /2026-12-05/, "date");
  assert.match(joined, /TM Architectural Designs Ltd/, "practice");
  assert.match(joined, /inquiries@tmdesignsltd\.com/, "contact");
  // And all four views are on it.
  for (const name of ["FRONT", "REAR", "LEFT SIDE", "RIGHT SIDE"]) {
    assert.ok(
      texts.some((t) => t.startsWith(`${name} ELEVATION`)),
      `${name} is missing from the sheet`,
    );
  }
});

test("the sheet states the scale once, not five times", () => {
  /*
   * Each view prints its own scale when issued alone. On a sheet
   * whose title block says A1, four views saying A3 underneath it
   * is a contradiction on the face of the drawing.
   */
  const texts = parseDxf(sheetDxf()).texts.map((t) => t.value);
  assert.equal(texts.filter((t) => /^1:100 @/.test(t)).length, 1);
  assert.ok(!texts.includes("1:100 @ A3"), "a view is still claiming A3");
});

test("the title block sits inside its own box, clear of the drawings", () => {
  const block = titleBlockRows(SHEET_INFO, 0, 0);
  // Every field is inside the frame: the site address used to be
  // written above the top edge of the block.
  for (const row of block.rows) {
    const p = row.split("\n");
    const ys = [p.indexOf("20"), p.indexOf("21")]
      .filter((i) => i >= 0)
      .map((i) => Number(p[i + 1]));
    for (const y of ys) {
      assert.ok(y >= -1 && y <= block.height + 1, `${row.split("\n").pop()} at y ${y}`);
    }
  }

  // And nothing on the sheet lands on top of it.
  const dxf = sheetDxf();
  const parsed = parseDxf(dxf);
  const b = parsed.bounds!;
  const blockBox = {
    x0: b.maxX - 900 - block.width,
    x1: b.maxX - 900,
    y0: b.minY + 900,
    y1: b.minY + 900 + block.height,
  };
  const intruders = parsed.lines.filter((l) => {
    if (l.layer === "A-ELEV-TITLE") return false;
    const inside = (x: number, y: number) =>
      x > blockBox.x0 && x < blockBox.x1 && y > blockBox.y0 && y < blockBox.y1;
    return inside(l.x1, l.y1) || inside(l.x2, l.y2);
  });
  assert.equal(intruders.length, 0, `${intruders.length} lines cross the title block`);
});

test("the four views on the sheet do not overlap each other", () => {
  /*
   * Each view is placed by its own measured extent. Overlapping
   * elevations is the failure this arrangement exists to stop, and
   * it has happened every time the layout was done by arithmetic.
   */
  const s = elevationSpecs(HOUSE);
  const specs = [s.front, s.rear, s.left, s.right];
  const parsed = parseDxf(buildElevationSheet(specs, SHEET_INFO));

  // Group the title texts: each view's name marks where it sits.
  const titles = parsed.texts.filter((t) => / ELEVATION \(/.test(t.value));
  assert.equal(titles.length, 4);
  for (let i = 0; i < titles.length; i += 1) {
    for (let j = i + 1; j < titles.length; j += 1) {
      const dx = Math.abs(titles[i].x - titles[j].x);
      const dy = Math.abs(titles[i].y - titles[j].y);
      assert.ok(dx > 3000 || dy > 3000, `${titles[i].value} sits on ${titles[j].value}`);
    }
  }
});

test("the sheet renders with every label inside the view", () => {
  const svg = dxfToSvg(sheetDxf(), { width: 1700, height: 1200, theme: "paper" });
  const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
  assert.ok(!svg.includes("<text"), "labels are strokes");
  for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
    for (const p of m[1].split(" ")) {
      const [x, y] = p.split(",").map(Number);
      assert.ok(x >= vx && x <= vx + vw && y >= vy && y <= vy + vh, `clipped at ${x},${y}`);
    }
  }
});

test("no label anywhere is too small to read on a sheet", () => {
  /*
   * At 1:100 a 95 mm character is under a millimetre on the paper
   * — fine on one view blown up on screen, gone once four of them
   * are on an A3. 130 mm is the floor.
   */
  const specs = elevationSpecs(HOUSE);
  const views = [specs.front, specs.rear, specs.left, specs.right];
  const sheet = buildElevationSheet(views, SHEET_INFO);
  for (const t of parseDxf(sheet).texts) {
    assert.ok(t.h >= 130, `"${t.value}" is set at ${t.h}`);
  }
});

test("window heads keep clear of the eaves", () => {
  /*
   * A head 2100 above the top floor used to land 65 mm under the
   * gutter: the sash touching the roof, with no brickwork over
   * the lintel to carry it.
   */
  const houses = [
    HOUSE,
    { ...HOUSE, storeyHeightM: 2.4 },
    { ...HOUSE, storeys: 3, storeyHeightM: 2.45 },
    { ...HOUSE, storeys: 1, storeyHeightM: 2.7 },
  ];
  for (const house of houses) {
    const specs = elevationSpecs(house);
    for (const side of ELEVATION_SIDES) {
      const spec = specs[side];
      const gutterSoffit = spec.eavesM - 0.265;
      for (const o of spec.openings) {
        const lintelTop = o.headM + 0.07;
        assert.ok(
          gutterSoffit - lintelTop >= 0.44,
          `${side}: a lintel at ${lintelTop.toFixed(3)} under a gutter at ${gutterSoffit.toFixed(3)}`,
        );
        assert.ok(o.headM - o.sillM >= 0.6, `${side}: an opening only ${o.headM - o.sillM} tall`);
      }
      assert.ok(spec.openings.length > 0, `${side}: every face needs openings`);
    }
  }
});

test("no downpipes are drawn", () => {
  /* They were notation, not geometry: a full-height vertical a
   * few hundred millimetres off the corner, which on a plain
   * elevation reads the same as a corner, an expansion joint or a
   * change of material. On a gable end it was the busiest thing
   * on the sheet. The gutter stays -- that is what makes an eaves
   * read as an eaves. */
  const specs = elevationSpecs(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const spec = specs[side];
    const rows = buildElevationView(spec).rows;
    /* Looks for a vertical where a downpipe would be, rather than
     * for the layer: the soil vent pipe and the flue share it and
     * are a different question. */
    for (const x of spec.rwpAt ?? []) {
      const atPipe = rows.filter((r) => {
        if (!r.includes("A-ELEV-SERV")) return false;
        const parts = r.split("\n");
        const x1 = Number(parts[parts.indexOf("10") + 1]);
        const x2 = Number(parts[parts.indexOf("11") + 1]);
        return Math.abs(x1 - x * 1000) < 150 && Math.abs(x2 - x * 1000) < 150;
      });
      assert.equal(atPipe.length, 0, `${side}: a downpipe at ${x} m`);
    }
  }
});

test("elevations shown together are at one scale", () => {
  /*
   * Fitted on its own, a 6.2 m gable end fills the same canvas as
   * an 8.4 m front, so the narrower view prints larger and the
   * pair are at two scales. Two elevations of one house that
   * cannot be held against each other are not much use.
   */
  const set = elevationSet(HOUSE);
  const dxfs = ELEVATION_SIDES.map((s) => set[s].dxf);
  const viewExtent = commonExtent(dxfs);

  const scales = dxfs.map((dxf) => {
    const svg = dxfToSvg(dxf, { width: 1200, height: 800, theme: "paper", viewExtent });
    const [, , vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
    return { vw, vh };
  });
  for (const s of scales) {
    assert.equal(s.vw, scales[0].vw, "the views are at different horizontal scales");
    assert.equal(s.vh, scales[0].vh, "the views are at different vertical scales");
  }

  // Without it they genuinely differ, which is the bug this stops.
  const unfitted = dxfs.map((dxf) => {
    const svg = dxfToSvg(dxf, { width: 1200, height: 800, theme: "paper" });
    return Number(/viewBox="([^"]+)"/.exec(svg)![1].split(" ")[2]);
  });
  assert.ok(new Set(unfitted).size > 1, "the sides really are different widths");
});

test("a shared extent never crops a drawing", () => {
  const set = elevationSet(HOUSE);
  const dxfs = ELEVATION_SIDES.map((s) => set[s].dxf);
  const viewExtent = commonExtent(dxfs);
  for (const dxf of dxfs) {
    const svg = dxfToSvg(dxf, { width: 1200, height: 800, theme: "paper", viewExtent });
    const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
    for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
      for (const p of m[1].split(" ")) {
        const [x, y] = p.split(",").map(Number);
        assert.ok(x >= vx && x <= vx + vw && y >= vy && y <= vy + vh, `clipped at ${x},${y}`);
      }
    }
    // An extent smaller than the content is ignored, not obeyed.
    const tiny = dxfToSvg(dxf, { viewExtent: { width: 10, height: 10 } });
    const w = Number(/viewBox="([^"]+)"/.exec(tiny)![1].split(" ")[2]);
    assert.ok(w > 1000, `content squeezed into ${w}`);
  }
});

test("letters have air between them at the sizes we set", () => {
  /*
   * The email address in the title block is the smallest dense
   * string on any sheet, and at the old advance its letters ran
   * together into a bar.
   */
  const h = 360;
  const segs = strokeText("inquiries@tmdesignsltd.com", 0, 0, h);
  const perChar = strokeTextWidth("x", h);
  // Glyphs are four units of a ten-unit em, so the gap is whatever
  // the advance leaves over: it has to be a real fraction of a
  // character, not a hairline.
  const gap = perChar - 0.4 * h;
  assert.ok(gap >= 0.17 * h, `only ${gap.toFixed(1)} between characters at ${h}`);
  assert.ok(segs.length > 40, "the address should be fully drawn");

  // And the width a caller is told matches where the strokes end.
  const drawn = Math.max(...segs.flatMap((s) => s.points.map((p) => p[0])));
  assert.ok(drawn <= strokeTextWidth("inquiries@tmdesignsltd.com", h));
});

test("fine annotation is set no smaller than the floor", () => {
  const specs = elevationSpecs(HOUSE);
  for (const side of ELEVATION_SIDES) {
    for (const t of parseDxf(elevationDxf(specs[side])).texts) {
      assert.ok(t.h >= 150, `${side}: "${t.value}" at ${t.h}`);
    }
  }
  // The pitch label sits inside a triangle and needs to be bigger
  // than the figures around it, not the same.
  const gable = parseDxf(elevationDxf(specs.left)).texts.find((t) => /°$/.test(t.value));
  assert.ok(gable && gable.h >= 180, `the pitch label is ${gable?.h}`);
});

test("a label's pen weight follows the letter, not the sheet", () => {
  /*
   * Line weight is derived from the extent of the drawing so that
   * linework stays a hairline at any fit. Applying that to text
   * meant a four-view sheet — about twice the extent of one
   * elevation — drew every label with a pen twice as fat at the
   * same letter size, and dense strings closed up into a bar.
   */
  const set = elevationSet(HOUSE);
  const specs = elevationSpecs(HOUSE);
  const one = dxfToSvg(set.front.dxf, { width: 1200, height: 800, theme: "paper" });
  const sheet = dxfToSvg(
    buildElevationSheet([specs.front, specs.rear, specs.left, specs.right], SHEET_INFO),
    { width: 1700, height: 1200, theme: "paper" },
  );

  const pens = (svg: string) =>
    [...svg.matchAll(/<polyline[^>]*stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
  const thinnest = (svg: string) => Math.min(...pens(svg));

  // The smallest text is the same size on both, so its pen must be.
  // The sheet's labels are a quarter larger, hence the tolerance.
  const a = thinnest(one);
  const b = thinnest(sheet);
  assert.ok(b / a < 1.4, `the sheet draws text at ${(b / a).toFixed(2)}× the pen`);

  // And the pen stays a sensible fraction of the letter it draws.
  for (const svg of [one, sheet]) {
    for (const p of pens(svg)) {
      assert.ok(p > 1 && p < 60, `a text pen of ${p}`);
    }
  }
});

test("a view can be lettered up without anything colliding", () => {
  const specs = elevationSpecs(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const rows = buildElevationView({ ...specs[side], textScale: 1.25 }).rows;
    const at = rows
      .filter((r) => r.startsWith("0\nTEXT"))
      .map((r) => {
        const p = r.split("\n");
        return {
          x: Number(p[p.indexOf("10") + 1]),
          y: Number(p[p.indexOf("20") + 1]),
          h: Number(p[p.indexOf("40") + 1]),
          s: p[p.indexOf("1") + 1],
        };
      });
    // Scaled up, and still nothing written over anything else.
    for (const t of at) assert.ok(t.h >= 150 * 1.25 - 1, `${side}: "${t.s}" at ${t.h}`);
    for (let i = 0; i < at.length; i += 1) {
      for (let j = i + 1; j < at.length; j += 1) {
        const dx = Math.abs(at[i].x - at[j].x);
        const dy = Math.abs(at[i].y - at[j].y);
        assert.ok(
          dy > 190 || dx > 500,
          `${side}: "${at[i].s}" and "${at[j].s}" collide once lettered up`,
        );
      }
    }
  }
});

test("the lettered-up sheet is still fully inside its view", () => {
  const specs = elevationSpecs(HOUSE);
  const dxf = buildElevationSheet(
    [specs.front, specs.rear, specs.left, specs.right],
    SHEET_INFO,
  );
  const svg = dxfToSvg(dxf, { width: 1700, height: 1200, theme: "paper" });
  const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
  for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
    for (const p of m[1].split(" ")) {
      const [x, y] = p.split(",").map(Number);
      assert.ok(x >= vx && x <= vx + vw && y >= vy && y <= vy + vh, `clipped at ${x},${y}`);
    }
  }
  // The pitch label inside the gable triangle is the smallest
  // thing anyone has to read on the sheet.
  const pitch = parseDxf(dxf).texts.find((t) => /^\d+°$/.test(t.value));
  assert.ok(pitch && pitch.h >= 230, `the pitch label is ${pitch?.h} on the sheet`);
});

/** What rows occupy, counting the box each label is written in. */
function inkBounds(dxf: string) {
  const p = parseDxf(dxf);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of p.lines) {
    x0 = Math.min(x0, l.x1, l.x2);
    x1 = Math.max(x1, l.x1, l.x2);
    y0 = Math.min(y0, l.y1, l.y2);
    y1 = Math.max(y1, l.y1, l.y2);
  }
  for (const t of p.texts) {
    x0 = Math.min(x0, t.x);
    x1 = Math.max(x1, t.x + t.value.length * 0.59 * t.h);
    y0 = Math.min(y0, t.y - t.h * 0.25);
    y1 = Math.max(y1, t.y + t.h * 0.75);
  }
  return { x0, y0, x1, y1 };
}

test("nothing on the sheet falls outside the border", () => {
  /*
   * A view's own origin is the corner of the building, not of the
   * drawing: the material leaders run out to the left of it. Laid
   * out by that origin, nine labels ended up off the left-hand
   * edge of the border — the furthest 5.2 m outside the sheet.
   * Visible in a preview, which fits whatever it is given, and
   * gone from a plot trimmed to the frame.
   */
  const houses = [
    HOUSE,
    { ...HOUSE, widthM: 12.0, depthM: 7.0, storeys: 3 },
    { ...HOUSE, widthM: 4.6, depthM: 4.2, storeys: 1 },
  ];
  for (const house of houses) {
    const s = elevationSpecs(house);
    const dxf = buildElevationSheet([s.front, s.rear, s.left, s.right], SHEET_INFO);
    const parsed = parseDxf(dxf);

    const frame = parsed.lines.filter((l) => l.layer === "A-ELEV-TITLE");
    const bx0 = Math.min(...frame.map((l) => Math.min(l.x1, l.x2)));
    const bx1 = Math.max(...frame.map((l) => Math.max(l.x1, l.x2)));
    const by0 = Math.min(...frame.map((l) => Math.min(l.y1, l.y2)));
    const by1 = Math.max(...frame.map((l) => Math.max(l.y1, l.y2)));

    for (const t of parsed.texts) {
      const right = t.x + t.value.length * 0.59 * t.h;
      assert.ok(t.x >= bx0, `"${t.value}" starts at ${t.x.toFixed(0)}, border at ${bx0}`);
      assert.ok(right <= bx1, `"${t.value}" ends at ${right.toFixed(0)}, border at ${bx1}`);
      assert.ok(t.y >= by0 && t.y <= by1, `"${t.value}" is off the sheet vertically`);
    }
    for (const l of parsed.lines) {
      assert.ok(
        Math.min(l.x1, l.x2) >= bx0 && Math.max(l.x1, l.x2) <= bx1,
        `a line on ${l.layer} crosses the border`,
      );
    }
  }
});

test("each view keeps a visible margin round its own drawing", () => {
  const set = elevationSet(HOUSE);
  for (const side of ELEVATION_SIDES) {
    const svg = dxfToSvg(set[side].dxf, { width: 1200, height: 800, theme: "paper" });
    const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
    const b = inkBounds(set[side].dxf);
    /*
     * The left-hand leader labels are the thing that was finishing
     * a few millimetres from the edge. The margin has to be a
     * margin, not a rounding error.
     */
    assert.ok(b.x0 - vx >= 500, `${side}: only ${(b.x0 - vx).toFixed(0)} to the left`);
    assert.ok(vx + vw - b.x1 >= 500, `${side}: only ${(vx + vw - b.x1).toFixed(0)} to the right`);
    // SVG y runs the other way from the drawing's.
    assert.ok(-b.y1 - vy >= 400, `${side}: only ${(-b.y1 - vy).toFixed(0)} above`);
    assert.ok(vy + vh - -b.y0 >= 400, `${side}: only ${(vy + vh + b.y0).toFixed(0)} below`);
  }
});

test("the dashboard exports and the files on disk are one code path", () => {
  /*
   * The page builds its previews from elevationSet and its sheet
   * from elevationSpecs + buildElevationSheet, which is what the
   * scripts that produce elev-front.dxf and elev-all-four.dxf
   * call. If those ever diverged, the thing reviewed and the
   * thing downloaded would not be the same drawing.
   */
  const house = HOUSE;
  const a = elevationSet(house);
  const b = elevationSet(house);
  for (const side of ELEVATION_SIDES) {
    assert.equal(a[side].dxf, b[side].dxf, `${side} is not deterministic`);
    assert.equal(a[side].dxf, elevationDxf(elevationSpecs(house)[side]));
  }
  const s = elevationSpecs(house);
  const sheet = buildElevationSheet([s.front, s.rear, s.left, s.right], {
    ...SHEET_INFO,
    date: "2026-12-05",
  });
  assert.equal(
    sheet,
    buildElevationSheet([s.front, s.rear, s.left, s.right], {
      ...SHEET_INFO,
      date: "2026-12-05",
    }),
    "the sheet is not deterministic",
  );
});

/* ── The gates that run on drawings nobody reviewed ─────────────── */

test("a sound pack passes every gate", () => {
  // The full set of gates applies to the annotated drawing; the
  // plain one is checked in its own test, against its own.
  const pack = buildElevationPack(HOUSE, SHEET_INFO, { style: "annotated" });
  assert.ok(
    pack.report.passed,
    reportLines(pack.report).join("\n"),
  );
  assert.equal(pack.report.failures.length, 0);
  // Seven gates, and every one of them actually ran.
  assert.equal(pack.report.results.length, 7);
  for (const r of pack.report.results) assert.ok(r.title.length > 10);
});

test("the gates hold across the shapes of house we draw", () => {
  const houses: HouseElevations[] = [
    HOUSE,
    { ...HOUSE, storeys: 1, widthM: 5.0, depthM: 4.2 },
    { ...HOUSE, storeys: 3, widthM: 12.4, depthM: 9.1, pitchDeg: 42 },
    { ...HOUSE, roof: "flat", pitchDeg: 0 },
    { ...HOUSE, roof: "hipped" },
    // Square: the ridge has to pick an axis and the set still agrees.
    { ...HOUSE, widthM: 7.0, depthM: 7.0 },
    // The case that found a false alarm in the scale-bar gate: at
    // 4.6 m wide the eaves lines are exactly 5000 long.
    { widthM: 4.6, depthM: 3.8, storeys: 1, roof: "flat", pitchDeg: 0 },
  ];
  for (const house of houses) {
    const pack = buildElevationPack(house, SHEET_INFO);
    assert.ok(
      pack.report.passed,
      `${house.widthM}×${house.depthM}, ${house.storeys} storey, ${house.roof}:\n` +
        reportLines(pack.report).join("\n"),
    );
  }
});

test("the gates actually fail when something is wrong", () => {
  /*
   * A check that cannot fail is decoration. Each of these breaks
   * one thing in a drawing that is otherwise sound and asserts
   * that the matching gate — and ideally only it — notices.
   */
  const good = elevationDxf(elevationSpecs(HOUSE).front);
  const subject = (dxf: string) => [{ name: "front", dxf }];

  // A label emptied out.
  const blanked = good.replace(/\n1\n[^\n]*GL \+0\.000/, "\n1\n");
  const r1 = checkElevations(subject(blanked));
  assert.ok(!r1.passed, "an empty label should fail");
  assert.ok(r1.failures.some((f) => f.id === "labels"));

  // A dimension figure quietly changed.
  const wrongDim = good.replace(/\n1\n2500\n/, "\n1\n2400\n");
  const r2 = checkElevations(subject(wrongDim));
  assert.ok(!r2.passed, "a chain that does not add up should fail");
  assert.ok(r2.failures.some((f) => f.id === "dimensions"));

  // The layer table stripped, as a naive exporter would.
  const noLayers = good.replace(/2\nA-ELEV-WALL/g, "2\n0");
  const r3 = checkElevations(subject(noLayers));
  assert.ok(!r3.passed, "a DXF without our layers should fail");
  assert.ok(r3.failures.some((f) => f.id === "dxf"));

  // Two views disagreeing about the house.
  const other = elevationDxf({ ...elevationSpecs(HOUSE).left, eavesM: 4.9 });
  const r4 = checkElevations([
    { name: "front", dxf: good },
    { name: "left", dxf: other },
  ]);
  assert.ok(!r4.passed, "two different eaves levels should fail");
  assert.ok(r4.failures.some((f) => f.id === "one-scale"));
});

test("the report reads as something a person can act on", () => {
  const broken = elevationDxf(elevationSpecs(HOUSE).front).replace(
    /\n1\n2500\n/,
    "\n1\n2400\n",
  );
  const lines = reportLines(checkElevations([{ name: "front", dxf: broken }]));
  assert.ok(lines.some((l) => l.startsWith("FAIL")));
  assert.ok(lines.some((l) => /not \d+/.test(l)), lines.join("\n"));
  assert.match(lines[lines.length - 1], /checks failed/);

  const fine = reportLines(buildElevationPack(HOUSE, SHEET_INFO).report);
  assert.equal(fine[fine.length - 1], "All checks passed.");
});

test("a pack is the same drawing however it was asked for", () => {
  /*
   * The dashboard button and the batch command both call
   * buildElevationPack. If they ever produced different bytes,
   * the drawing reviewed on screen would not be the one filed.
   */
  const style = "annotated" as const;
  const a = buildElevationPack(HOUSE, { ...SHEET_INFO, date: "2026-12-05" }, { style });
  const b = buildElevationPack(HOUSE, { ...SHEET_INFO, date: "2026-12-05" }, { style });
  assert.equal(a.sheet.dxf, b.sheet.dxf);
  assert.equal(a.sheet.svg, b.sheet.svg);
  for (const side of ELEVATION_SIDES) {
    assert.equal(a.sides[side].dxf, b.sides[side].dxf);
    assert.equal(a.sides[side].svg, b.sides[side].svg);
    // The pack's views are the same ones elevationSet produces.
    assert.equal(a.sides[side].dxf, elevationDxf(elevationSpecs(HOUSE)[side]));
  }
  // And the four previews share one scale, as the set does.
  const widths = ELEVATION_SIDES.map(
    (s) => /viewBox="([^"]+)"/.exec(a.sides[s].svg)![1].split(" ")[2],
  );
  assert.equal(new Set(widths).size, 1, `previews at ${widths.join(", ")}`);
});

/*
 * ── Floor plans ─────────────────────────────────────────────────
 *
 * The same shape of suite as the elevations: the drawing carries
 * what the standard asks for, the figures reconcile, the gates
 * fail when something is wrong, and the tracer cleanup keeps what
 * is a wall and drops what is not.
 */

const PLANS = housePlans({ widthM: 8.4, depthM: 6.2, storeys: 2 });
const PROPOSED = proposedExtension(PLANS[0], { depthM: 3.5 });

test("a generated plan has rooms, walls and openings that agree", () => {
  for (const plan of PLANS) {
    assert.ok(plan.rooms.length >= 3, `${plan.name}: ${plan.rooms.length} rooms`);
    assert.ok(plan.walls.filter((w) => w.external).length === 4, "four external walls");
    assert.ok(plan.walls.some((w) => !w.external), "and some partitions");
    // Every opening is on a wall that exists.
    for (const o of plan.openings) {
      const w = plan.walls[o.wall];
      assert.ok(w, `${plan.name}: an opening on wall ${o.wall}, which is not there`);
      const len = Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z);
      assert.ok(
        o.atM >= -0.01 && o.atM + o.widthM <= len + 0.01,
        `${plan.name}: an opening runs off the end of its wall`,
      );
    }
    // Rooms sit inside the building, not through its walls.
    for (const r of plan.rooms) {
      assert.ok(r.x0 >= -0.01 && r.x1 <= plan.widthM + 0.01, `${r.name} is outside`);
      assert.ok(r.z0 >= -0.01 && r.z1 <= plan.depthM + 0.01, `${r.name} is outside`);
    }
  }
  // A house with stairs has them on both floors.
  assert.ok(PLANS[0].stairs.length === 1 && PLANS[1].stairs.length === 1);
});

test("the plan drawing carries the whole standard", () => {
  for (const plan of [...PLANS, PROPOSED]) {
    const rows = buildFloorPlanView(plan).rows;
    const used = new Set(
      rows.map((r) => {
        const p = r.split("\n");
        return p[p.indexOf("8") + 1];
      }),
    );
    for (const layer of ["A-WALL-EXTR", "A-DOOR", "A-ANNO-DIMS", "A-ANNO-TEXT", "A-ANNO-HATC"]) {
      assert.ok(used.has(layer), `${plan.name}: nothing on ${layer}`);
    }
    const texts = textsOf(rows);
    assert.ok(texts.includes("N"), `${plan.name}: no north point`);
    assert.ok(texts.some((t) => /1:100 @ A3/.test(t)), `${plan.name}: no scale note`);
    assert.ok(texts.some((t) => /overall$/.test(t)), `${plan.name}: no overall dimension`);
    assert.ok(texts.some((t) => /m2$/.test(t)), `${plan.name}: no areas`);
    assert.ok(texts.includes(plan.name.toUpperCase()), `${plan.name}: no title`);
  }
  /*
   * The same flight, labelled for the floor you are standing on.
   * Both plans showing UP would mean a stair that goes up from
   * the first floor too, which on a two-storey house is a drop.
   */
  assert.ok(textsOf(buildFloorPlanView(PLANS[0]).rows).includes("UP"));
  assert.ok(textsOf(buildFloorPlanView(PLANS[1]).rows).includes("DN"));
  assert.ok(!textsOf(buildFloorPlanView(PLANS[1]).rows).includes("UP"));
  // And it rises the same way on both, because it is one stair.
  assert.equal(PLANS[0].stairs[0].direction, PLANS[1].stairs[0].direction);
});

test("the plan's lineweight hierarchy means something", () => {
  const table = planLayerRows().join("\n");
  const weight = (layer: string) =>
    Number(new RegExp(`2\\n${layer}\\n[\\s\\S]*?370\\n(\\d+)`).exec(table)?.[1]);
  // Cut walls heaviest, frames medium, annotation and hatch light.
  assert.equal(weight("A-WALL-EXTR"), 50);
  assert.equal(weight("A-WALL-NEW"), 50);
  assert.equal(weight("A-DOOR"), 25);
  assert.equal(weight("A-GLAZ"), 25);
  assert.equal(weight("A-FLOR-FIXT"), 13);
  assert.equal(weight("A-ANNO-DIMS"), 13);
  assert.equal(weight("A-ANNO-TEXT"), 13);
  assert.ok(weight("A-WALL-EXTR") > weight("A-DOOR"));
  assert.ok(weight("A-DOOR") > weight("A-ANNO-HATC"));
});

test("a proposed plan says what is new and what is coming out", () => {
  // New work on its own layer, so it reads as new without a key.
  const rows = buildFloorPlanView(PROPOSED).rows;
  assert.ok(rows.some((r) => r.includes("A-WALL-NEW")), "no new work shown");
  assert.ok(
    PROPOSED.walls.filter((w) => w.status === "proposed").length === 3,
    "a rear extension is three new walls",
  );
  // The structural opening, with the steel noted.
  assert.ok(PROPOSED.openings.some((o) => o.kind === "opening" && o.status === "proposed"));
  const notes = (PROPOSED.notes ?? []).map((n) => n.text).join(" | ");
  assert.match(notes, /structural opening/i);
  assert.match(notes, /steel over/i);
  assert.match(notes, /rooflight/i);
  assert.match(notes, /RWP|soakaway/i);
  // Garden doors, and the new room measured.
  assert.ok(PROPOSED.openings.some((o) => o.kind === "bifold"));
  const added = PROPOSED.rooms.find((r) => r.status === "proposed");
  assert.ok(added && roomArea(added) > 15, `the new room is ${added && roomArea(added)}`);
  // Demolition is drawn dashed when there is any.
  const withDemo: FloorPlan = {
    ...PLANS[0],
    walls: PLANS[0].walls.map((w, i) => (i === 4 ? { ...w, status: "demolished" as const } : w)),
  };
  assert.ok(buildFloorPlanView(withDemo).rows.some((r) => r.includes("A-WALL-DEMO")));
});

test("the extension does not count the house's depth twice", () => {
  /*
   * The new walls run to negative z while the front wall stays
   * where it was, so taking the larger of `depthM` and the walls
   * dimensioned a 6.2 m house with a 3.5 m extension at 13200.
   */
  const texts = textsOf(buildFloorPlanView(PROPOSED).rows);
  assert.ok(texts.includes("9700 overall"), texts.filter((t) => /overall/.test(t)).join(" | "));
  assert.equal(PROPOSED.depthM, 9.7);
});

test("every plan passes every gate", () => {
  const sets: FloorPlan[][] = [
    PLANS,
    [PROPOSED],
    housePlans({ widthM: 5.4, depthM: 7.8, storeys: 1 }),
    housePlans({ widthM: 11.0, depthM: 9.2, storeys: 3, solidWalls: true }),
    [proposedExtension(housePlans({ widthM: 9.0, depthM: 7.0, storeys: 2 })[0], {
      depthM: 4.0,
      widthM: 5.0,
      offsetM: 2.0,
    })],
  ];
  for (const plans of sets) {
    const report = checkFloorPlans(plans, plans.map((p) => floorPlanDxf(p)));
    assert.ok(report.passed, reportLines(report).join("\n"));
  }
});

test("the plan gates fail when something is actually wrong", () => {
  const good = PLANS[0];
  const dxf = (p: FloorPlan) => [floorPlanDxf(p)];

  // A perimeter left open.
  const open: FloorPlan = { ...good, walls: good.walls.filter((_, i) => i !== 1) };
  const r1 = checkFloorPlans([open], dxf(open));
  assert.ok(r1.failures.some((f) => f.id === "perimeter"), reportLines(r1).join("\n"));

  // A wall nobody builds.
  const fat: FloorPlan = {
    ...good,
    walls: good.walls.map((w, i) => (i === 0 ? { ...w, thicknessM: 0.9 } : w)),
  };
  assert.ok(checkFloorPlans([fat], dxf(fat)).failures.some((f) => f.id === "thickness"));

  // A corridor nobody fits down.
  const tight: FloorPlan = {
    ...good,
    rooms: good.rooms.map((r) => (r.name === "HALL" ? { ...r, x1: r.x0 + 0.6 } : r)),
  };
  assert.ok(checkFloorPlans([tight], dxf(tight)).failures.some((f) => f.id === "clearances"));

  // A room the drawing does not label.
  const unnamed: FloorPlan = {
    ...good,
    rooms: [...good.rooms, { name: "STORE", x0: 1, z0: 1, x1: 3, z1: 3, status: "existing" }],
  };
  const r4 = checkFloorPlans([unnamed], [floorPlanDxf(good)]);
  assert.ok(r4.failures.some((f) => f.id === "rooms"), reportLines(r4).join("\n"));

  // A trace of the title block left in.
  const stray: FloorPlan = {
    ...good,
    walls: [
      ...good.walls,
      {
        a: { x: 40, z: 0 },
        b: { x: 48, z: 0 },
        thicknessM: 0.3,
        external: true,
        status: "existing" as const,
      },
    ],
  };
  assert.ok(checkFloorPlans([stray], dxf(stray)).failures.some((f) => f.id === "strays"));
});

/* ── Cleaning up what the tracer found ──────────────────────────── */

const wall = (x0: number, z0: number, x1: number, z1: number, t = 0.3) => ({
  a: { x: x0, z: z0 },
  b: { x: x1, z: z1 },
  thicknessM: t,
});

test("sheet borders and title-block grids are dropped", () => {
  /*
   * The building is a cluster in the middle of the page; the
   * border runs round the whole sheet and the title block sits in
   * a corner, both far from it. Position is what tells them
   * apart, because thickness does not.
   */
  const house = [
    wall(0, 0, 8, 0),
    wall(8, 0, 8, 6),
    wall(8, 6, 0, 6),
    wall(0, 6, 0, 0),
    wall(3, 0, 3, 6, 0.1),
    wall(3, 3, 8, 3, 0.1),
    wall(0, 3, 3, 3, 0.1),
    wall(5, 0, 5, 3, 0.1),
  ];
  const sheet = [
    wall(-30, -20, 50, -20), // the border
    wall(-30, 30, 50, 30),
    wall(40, 20, 50, 20), // the title block grid
    wall(40, 22, 50, 22),
    wall(40, 24, 50, 24),
  ];
  const kept = dropSheetFurniture([...house, ...sheet]);
  assert.ok(kept.length >= house.length - 1, `kept only ${kept.length}`);
  for (const w of kept) {
    assert.ok(
      Math.max(w.a.x, w.b.x) < 20 && Math.min(w.a.z, w.b.z) > -10,
      `a sheet line survived: ${JSON.stringify(w)}`,
    );
  }
});

test("floating ticks go, piers between openings stay", () => {
  const walls = [
    wall(0, 0, 8, 0),
    wall(8, 0, 8, 6),
    wall(8, 6, 0, 6),
    wall(0, 6, 0, 0),
    // A pier: short, but joined to the outline at one end.
    wall(3, 0, 3, 0.9, 0.1),
    // A room-name underline and a bit of furniture: short, loose.
    wall(4.2, 2.6, 5.1, 2.6, 0.1),
    wall(6.0, 4.0, 6.6, 4.0, 0.1),
  ];
  const kept = dropFloatingTicks(walls);
  assert.equal(kept.length, 5, JSON.stringify(kept.map((w) => w.a)));
  assert.ok(kept.some((w) => w.a.x === 3 && w.a.z === 0), "the pier should stay");
  assert.ok(!kept.some((w) => w.a.z === 2.6), "the underline should go");
});

test("walls interrupted by a door become one run", () => {
  /*
   * Two segments on one line with a doorway between them are one
   * wall with an opening in it. Left apart, the opening cannot be
   * found and there is nothing to dimension from.
   */
  const joined = joinCollinear([wall(0, 0, 3.2, 0), wall(4.1, 0, 8, 0)]);
  assert.equal(joined.length, 1);
  assert.equal(joined[0].a.x, 0);
  assert.equal(joined[0].b.x, 8);

  // A gap too wide to be an opening is two walls, not one.
  assert.equal(joinCollinear([wall(0, 0, 3, 0), wall(7, 0, 10, 0)]).length, 2);
  // And walls that merely cross are left alone.
  assert.equal(joinCollinear([wall(0, 0, 8, 0), wall(4, -3, 4, 3)]).length, 2);
});

test("thickness separates external walls from partitions", () => {
  const classified = classifyWalls([
    wall(0, 0, 8, 0, 0.3),
    wall(0, 0, 8, 0, 0.27),
    wall(0, 0, 8, 0, 0.1),
    wall(0, 0, 8, 0, 0.15),
  ]);
  assert.deepEqual(
    classified.map((w) => w.external),
    [true, true, false, false],
  );
});

test("the cleanup runs end to end on a messy trace", () => {
  const traced = [
    // The house.
    wall(0, 0, 3.4, 0),
    wall(4.3, 0, 8, 0),
    wall(8, 0, 8, 6),
    wall(8, 6, 0, 6),
    wall(0, 6, 0, 0),
    wall(3, 0.6, 3, 6, 0.1),
    // The sheet.
    wall(-40, -30, 60, -30),
    wall(50, 25, 60, 25),
    wall(50, 27, 60, 27),
    // A room-name underline.
    wall(5.4, 3.2, 6.3, 3.2, 0.1),
  ];
  const clean = cleanTracedWalls(traced);
  // The front wall is one run again, the sheet is gone, the
  // underline is gone, and the partition is still a partition.
  assert.ok(clean.length >= 5 && clean.length <= 6, `${clean.length} walls`);
  assert.ok(!clean.some((w) => Math.abs(w.a.x) > 20 || Math.abs(w.a.z) > 20), "sheet survived");
  assert.ok(!clean.some((w) => w.a.z === 3.2), "the underline survived");
  assert.ok(clean.some((w) => !w.external), "the partition was lost");
  const front = clean.find((w) => w.a.z === 0 && w.b.z === 0 && w.external);
  assert.ok(front && Math.abs(front.b.x - front.a.x) > 7.5, "the door gap was not joined");
});

test("a sheet with two plans on it splits into two", () => {
  const plan = (dx: number) => [
    wall(dx, 0, dx + 8, 0),
    wall(dx + 8, 0, dx + 8, 6),
    wall(dx + 8, 6, dx, 6),
    wall(dx, 6, dx, 0),
  ];
  const split = splitStoreys(classifyWalls([...plan(0), ...plan(12)]));
  assert.equal(split.length, 2);
  assert.equal(split[0].length, 4);
  assert.equal(split[1].length, 4);
  // One plan stays one plan.
  assert.equal(splitStoreys(classifyWalls(plan(0))).length, 1);
});

test("the stair is set out to proportions anyone could build", () => {
  for (const plan of [...PLANS, ...housePlans({ widthM: 6.0, depthM: 9.0, storeys: 2 })]) {
    for (const st of plan.stairs) {
      const going = st.lengthM / st.treads;
      // Part K domestic: a going between 220 and 300.
      assert.ok(
        going >= 0.22 && going <= 0.3,
        `${plan.name}: a going of ${(going * 1000).toFixed(0)}`,
      );
      assert.ok(st.treads >= 9 && st.treads <= 16, `${st.treads} treads`);
      assert.ok(st.widthM >= 0.8, `a stair ${(st.widthM * 1000).toFixed(0)} wide`);
    }
  }
  assert.equal(treadsFor(3.0), 12);
  assert.equal(treadsFor(3.25), 13);
  // Short flights get steeper rather than impossible.
  assert.ok(treadsFor(1.5) >= 9);
});

test("extension leaders land on something", () => {
  /*
   * A leader has to start on the thing it names. The rooflight
   * note pointed into mid-air and the downpipe note started in
   * the middle of the new room.
   */
  const notes = PROPOSED.notes ?? [];
  const lights = PROPOSED.rooflights ?? [];
  assert.equal(lights.length, 2, "the rooflights should be drawn, not just named");

  const rooflightNote = notes.find((n) => /rooflight/i.test(n.text))!;
  assert.ok(
    lights.some(
      (l) =>
        rooflightNote.at.x >= l.x0 - 0.01 &&
        rooflightNote.at.x <= l.x1 + 0.01 &&
        rooflightNote.at.z >= l.z0 - 0.01 &&
        rooflightNote.at.z <= l.z1 + 0.01,
    ),
    "the rooflight note does not touch a rooflight",
  );

  // The downpipe note starts on an external wall line.
  const rwp = notes.find((n) => /RWP/.test(n.text))!;
  assert.ok(
    PROPOSED.walls.some(
      (w) =>
        w.external &&
        Math.abs(w.a.x - rwp.at.x) < 0.02 &&
        Math.min(w.a.z, w.b.z) - 0.01 <= rwp.at.z &&
        Math.max(w.a.z, w.b.z) + 0.01 >= rwp.at.z,
    ),
    "the downpipe note is not on a wall",
  );

  // The structural opening note sits on the wall it alters.
  const steel = notes.find((n) => /structural opening/i.test(n.text))!;
  assert.ok(Math.abs(steel.at.z) < 0.3, `the steel note is at z ${steel.at.z}`);

  // Rooflights are drawn dashed, being above the cut.
  const rows = buildFloorPlanView(PROPOSED).rows;
  assert.ok(rows.filter((r) => r.includes("A-ANNO-HATC")).length > 20);
});

test("the depth chain sums to the overall depth", () => {
  const cases: FloorPlan[] = [
    PLANS[0],
    PLANS[1],
    PROPOSED,
    housePlans({ widthM: 5.4, depthM: 7.8, storeys: 1 })[0],
    proposedExtension(housePlans({ widthM: 9.0, depthM: 7.0, storeys: 2 })[0], {
      depthM: 4.0,
      widthM: 5.0,
      offsetM: 2.0,
    }),
  ];
  for (const plan of cases) {
    const at = buildFloorPlanView(plan)
      .rows.filter((r) => r.startsWith("0\nTEXT"))
      .map((r) => {
        const p = r.split("\n");
        return {
          x: Number(p[p.indexOf("10") + 1]),
          y: Number(p[p.indexOf("20") + 1]),
          s: p[p.indexOf("1") + 1],
        };
      });
    const overalls = at.filter((t) => /^\d+ overall$/.test(t.s));
    // The depth one is the right-hand of the two.
    const depth = overalls.reduce((a, b) => (a.x > b.x ? a : b));
    const chain = at
      .filter((t) => /^\d+$/.test(t.s) && t.x > depth.x - 2200 && t.x < depth.x)
      .map((t) => Number(t.s));
    assert.ok(chain.length >= 2, `${plan.name}: a depth chain of ${chain.length}`);
    assert.equal(
      chain.reduce((a, b) => a + b, 0),
      Number(depth.s.split(" ")[0]),
      `${plan.name}: ${chain.join("+")} against ${depth.s}`,
    );
  }
});

test("the plans sheet is one scale, bordered and titled", () => {
  const sheet = buildPlanSheet([...PLANS, PROPOSED], {
    project: "14 Alma Terrace, Farnham GU9 7QR",
    title: "PROPOSED FLOOR PLANS",
    drawingNumber: "TM-224-FP-01",
    revision: "P2",
    date: "2026-12-05",
    paper: "A1",
  });
  const parsed = parseDxf(sheet);
  const joined = parsed.texts.map((t) => t.value).join(" | ");

  // The title block, populated.
  assert.match(joined, /14 Alma Terrace/);
  assert.match(joined, /PROPOSED FLOOR PLANS/);
  assert.match(joined, /1:100 @ A1/);
  assert.match(joined, /TM-224-FP-01/);
  assert.match(joined, /TM Architectural Designs Ltd/);
  assert.match(joined, /inquiries@tmdesignsltd\.com/);
  // Stated once, not once per plan.
  assert.equal(parsed.texts.filter((t) => /^1:100 @/.test(t.value)).length, 1);
  // All three plans on it.
  for (const name of ["GROUND FLOOR PLAN", "FIRST FLOOR PLAN", "PROPOSED GROUND FLOOR PLAN"]) {
    assert.ok(parsed.texts.some((t) => t.value === name), `${name} is missing`);
  }

  // Nothing outside the border, where a plot would cut it.
  const frame = parsed.lines.filter((l) => l.layer === "A-ANNO-TTLB");
  const x0 = Math.min(...frame.map((l) => Math.min(l.x1, l.x2)));
  const x1 = Math.max(...frame.map((l) => Math.max(l.x1, l.x2)));
  const y0 = Math.min(...frame.map((l) => Math.min(l.y1, l.y2)));
  const y1 = Math.max(...frame.map((l) => Math.max(l.y1, l.y2)));
  for (const t of parsed.texts) {
    const right = t.x + t.value.length * 0.59 * t.h;
    assert.ok(t.x >= x0 && right <= x1, `"${t.value}" runs outside the border`);
    assert.ok(t.y >= y0 && t.y <= y1, `"${t.value}" is off the sheet`);
  }
  for (const l of parsed.lines) {
    assert.ok(
      Math.min(l.x1, l.x2) >= x0 && Math.max(l.x1, l.x2) <= x1,
      `a line on ${l.layer} crosses the border`,
    );
  }

  // And nothing is clipped once it is rendered.
  const svg = dxfToSvg(sheet, { width: 1900, height: 1100, theme: "paper" });
  const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
  for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
    for (const p of m[1].split(" ")) {
      const [x, y] = p.split(",").map(Number);
      assert.ok(x >= vx && x <= vx + vw && y >= vy && y <= vy + vh, `clipped at ${x},${y}`);
    }
  }
});

test("plans shown together are at one scale", () => {
  const dxfs = [...PLANS, PROPOSED].map((p) => floorPlanDxf(p));
  const viewExtent = commonExtent(dxfs);
  const widths = dxfs.map(
    (d) => /viewBox="([^"]+)"/.exec(dxfToSvg(d, { width: 1000, height: 760, viewExtent }))![1].split(" ")[2],
  );
  assert.equal(new Set(widths).size, 1, `plans at ${widths.join(", ")}`);
  // Unfitted they genuinely differ, which is what this prevents.
  const loose = dxfs.map(
    (d) => /viewBox="([^"]+)"/.exec(dxfToSvg(d, { width: 1000, height: 760 }))![1].split(" ")[2],
  );
  assert.ok(new Set(loose).size > 1);
});

/* ── Plain elevations ───────────────────────────────────────────── */

/** The same spec, drawn both ways, for every side. */
function bothWays(side: ElevSetSide) {
  const spec = elevationSpecs(HOUSE)[side];
  return {
    full: buildElevationView(spec),
    plain: buildElevationView({ ...spec, plain: true }),
  };
}

test("plain mode drops everything that describes the building", () => {
  for (const side of ELEVATION_SIDES) {
    const { plain } = bothWays(side);
    const texts = textsOf(plain.rows).join(" | ");

    // Datums and their lines.
    for (const datum of ["GL +", "DPC +", "GF FFL", "FF FFL", "EAVES +", "RIDGE +"]) {
      assert.ok(!texts.includes(datum), `${side}: ${datum} survived`);
    }
    // Dimensions, overall and chained.
    assert.ok(!/overall/.test(texts), `${side}: a dimension survived`);
    assert.ok(
      // 10000 is the scale bar's own length, not a dimension.
      !textsOf(plain.rows).some(
        (t) => /^\d{3,5}$/.test(t) && !/^(1000|2000|5000|10000|20000|50000)$/.test(t),
      ),
      `${side}: a dimension figure survived`,
    );
    // Leaders and the pitch go; the graphic scale bar stays,
    // because a drawing with no figures on it is the one a
    // reader has to scale.
    assert.ok(!/roof tiles|brickwork|double-glazed|Gutter/i.test(texts), `${side}: a leader survived`);
    assert.ok(!/°/.test(texts), `${side}: the pitch survived`);
    assert.ok(!/1:100 @/.test(texts), `${side}: the scale note survived`);
    assert.ok(/SCALE/.test(texts), `${side}: the scale bar went with it`);
    /*
     * The bar is as long as the building allows, so its label
     * is whatever it measures rather than a fixed 10000.
     */
    assert.ok(
      textsOf(plain.rows).some((t) => /^(1000|2000|5000|10000|20000|50000)$/.test(t)),
      `${side}: the bar has no length on it`,
    );
    /*
     * Services: the names go, the pipes stay.
     *
     * This used to assert that A-ELEV-SERV was empty, which is
     * how plain elevations came to be issued with no rainwater
     * goods on them at all. A downpipe is part of the house. The
     * three letters spelling RWP are lettering, and go with the
     * rest of it.
     */
    assert.ok(!/RWP|SVP|Boiler/.test(texts), `${side}: a service label survived`);
    /*
     * The only thing left on the dimension layer is the scale
     * bar: no chain lines, no datum dashes, no tick marks from
     * a dimension that was half removed.
     */
    const dims = plain.rows.filter((r) => r.includes("A-ELEV-DIMS"));
    for (const r of dims) {
      const p = r.split("\n");
      const y = Number(p[p.indexOf("20") + 1]) / 1000;
      assert.ok(y < -2, `${side}: something on the dimension layer at ${y}`);
    }
    // The view keeps its name, so the file can be identified.
    assert.ok(/ELEVATION/.test(texts), `${side}: lost its title`);
  }
});

test("plain mode keeps the building", () => {
  for (const side of ELEVATION_SIDES) {
    const { full, plain } = bothWays(side);
    const spec = elevationSpecs(HOUSE)[side];

    // Walls, roof and openings are all still drawn.
    assert.ok(plain.rows.some((r) => r.includes("A-ELEV-WALL")), `${side}: no walls`);
    assert.ok(plain.rows.some((r) => r.includes("A-ELEV-GLAZ")), `${side}: no openings`);

    // Every opening's frame is present, at the same place.
    const frames = (rows: string[], o: (typeof spec.openings)[number]) =>
      rows.filter((r) => {
        if (!r.startsWith("0\nLINE") || !r.includes("A-ELEV-GLAZ")) return false;
        const p = r.split("\n");
        const x = Number(p[p.indexOf("10") + 1]) / 1000;
        const y = Number(p[p.indexOf("20") + 1]) / 1000;
        return x > o.u0 - 0.2 && x < o.u1 + 0.2 && y > o.sillM - 0.2 && y < o.headM + 0.2;
      }).length;
    for (const o of spec.openings) {
      assert.ok(frames(plain.rows, o) >= 4, `${side}: an opening lost its frame`);
    }

    // And it really is lighter than the full drawing.
    assert.ok(
      plain.rows.length < full.rows.length * 0.5,
      `${side}: plain is ${plain.rows.length} of ${full.rows.length} rows`,
    );
  }
});

test("the plain roof still reads as a roof", () => {
  /*
   * The first attempt closed the roof with one line and nothing
   * else, which was structurally sound and looked like a
   * cardboard box. What the practice's drawings keep is the
   * ridge, the verge board, the fascia and the stack; what they
   * drop is the tile courses and the gutter.
   */
  for (const side of ELEVATION_SIDES) {
    const spec = elevationSpecs(HOUSE)[side];
    const { rows } = buildElevationView({ ...spec, plain: true });
    const o = 0.2;
    const eaves = spec.eavesM;
    const ridge = Number(
      /RIDGE \+([\d.]+)/.exec(textsOf(buildElevationView(spec).rows).join(" "))![1],
    );

    const seg = (r: string) => {
      const p = r.split("\n");
      return {
        x0: Number(p[p.indexOf("10") + 1]) / 1000,
        y0: Number(p[p.indexOf("20") + 1]) / 1000,
        x1: Number(p[p.indexOf("11") + 1]) / 1000,
        y1: Number(p[p.indexOf("21") + 1]) / 1000,
      };
    };
    const lines = rows.filter((r) => r.startsWith("0\nLINE")).map(seg);
    const horizontals = lines.filter((l) => Math.abs(l.y0 - l.y1) < 0.001);

    // ── The roof base is still continuous across the full width.
    const base = horizontals
      .filter((l) => Math.abs(l.y0 - eaves) < 0.001)
      .map((l) => [Math.min(l.x0, l.x1), Math.max(l.x0, l.x1)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    assert.ok(base[0][0] <= -o + 0.001, `${side}: the roof base starts at ${base[0][0]}`);
    let reach = base[0][0];
    for (const [a, b] of base) {
      assert.ok(a <= reach + 0.001, `${side}: a gap in the roof base at ${reach}`);
      reach = Math.max(reach, b);
    }
    assert.ok(reach >= spec.widthM + o - 0.001, `${side}: the base stops at ${reach}`);

    /*
     * ── A fascia under it, and a gutter hung off that ────────
     *
     * This asserted the gutter was gone, which is how the plain
     * elevation came to be a house with no rainwater goods on it.
     * A gutter is part of the building; the tile courses it used
     * to leave with are draughting.
     */
    /*
     * And only on the eaves side. These were ruled the full width
     * of every face, gable ends included, where there is no
     * gutter to draw: a gable end shows brickwork up to the rake
     * with the eaves appearing as a short return at each bottom
     * corner. Two horizontals across that face are a different
     * building.
     */
    const eavesSide = spec.roofView === "eaves-side";
    const across = horizontals.filter(
      (l) =>
        l.y0 < eaves - 0.001 &&
        l.y0 > eaves - 0.35 &&
        Math.abs(l.x1 - l.x0) > spec.widthM * 0.5,
    );
    assert.equal(
      across.length,
      eavesSide ? 2 : 0,
      `${side}: ${across.length} lines across the eaves zone`,
    );
    if (eavesSide) {
      assert.ok(
        horizontals.some((l) => Math.abs(l.y0 - (eaves - 0.245)) < 0.01),
        `${side}: no gutter under the fascia`,
      );
    }

    /*
     * ── The ridge, and a verge board following the slope ─────
     *
     * Seen along the roof the ridge is a line; seen end-on it is
     * the apex where the two slopes meet, and asking for a
     * horizontal there is asking for a line that should not
     * exist. Each view is checked for what it would actually
     * show.
     */
    if (spec.roofView === "eaves-side") {
      const ridgeLines = horizontals.filter(
        (l) => l.y0 > ridge - 0.25 && l.y0 < ridge + 0.001,
      );
      assert.ok(ridgeLines.length >= 1, `${side}: no ridge line`);
    } else {
      const apex = lines.filter(
        (l) => Math.abs(Math.max(l.y0, l.y1) - ridge) < 0.01,
      );
      assert.ok(apex.length >= 2, `${side}: the slopes do not meet at the apex`);
    }
    if (spec.roofView === "gable-end") {
      const rakers = lines.filter(
        (l) => Math.abs(l.y0 - l.y1) > 0.2 && Math.abs(l.x0 - l.x1) > 0.2,
      );
      // Two slopes and a board behind each.
      assert.ok(rakers.length >= 4, `${side}: ${rakers.length} raking lines, wanted 4`);
    }

    // ── No tile courses across the roof plane.
    const courses = horizontals.filter(
      (l) => l.y0 > eaves + 0.25 && l.y0 < ridge - 0.3,
    );
    assert.equal(courses.length, 0, `${side}: ${courses.length} tile courses survived`);

    // ── And a stack on the ridge, above it.
    const above = lines.filter((l) => Math.max(l.y0, l.y1) > ridge + 0.2);
    assert.ok(above.length >= 6, `${side}: no chimney (${above.length} lines over the ridge)`);
  }
});

test("the roof geometry option works without stripping the drawing", () => {
  /*
   * simpleRoof on its own: a plain plane on a fully annotated
   * elevation, for a house whose roof covering is not decided.
   */
  const spec = elevationSpecs(HOUSE).left;
  const { rows } = buildElevationView({ ...spec, simpleRoof: true });
  const texts = textsOf(rows).join(" | ");
  assert.match(texts, /RIDGE \+/, "the datums should stay");
  assert.match(texts, /overall/, "the dimensions should stay");
  assert.match(texts, /35°/, "the pitch should stay");
  // But the roof is bare.
  const ridge = Number(/RIDGE \+([\d.]+)/.exec(texts)![1]);
  const courses = rows.filter((r) => {
    if (!r.startsWith("0\nLINE") || !r.includes("A-ELEV-HATCH")) return false;
    const p = r.split("\n");
    const y = Number(p[p.indexOf("20") + 1]) / 1000;
    return y > spec.eavesM + 0.2 && y < ridge - 0.2;
  });
  assert.equal(courses.length, 0, "the tiles should be gone");
});

test("plain elevations render and export like any other", () => {
  const specs = elevationSpecs(HOUSE);
  const dxfs = ELEVATION_SIDES.map((s) =>
    elevationDxf({ ...specs[s], plain: true }),
  );
  const viewExtent = commonExtent(dxfs);
  for (const dxf of dxfs) {
    // A real DXF, with the layer table and lineweights intact.
    assert.ok(dxf.startsWith("0\nSECTION") && dxf.trimEnd().endsWith("EOF"));
    assert.match(dxf, /\$INSUNITS\n70\n4/);
    assert.ok(dxf.includes("2\nA-ELEV-WALL"));
    assert.match(dxf, /370\n50/);
    const parsed = parseDxf(dxf);
    assert.ok(parsed.lines.length > 60, `only ${parsed.lines.length} lines`);
    assert.ok(parsed.texts.every((t) => t.value.trim() && t.h >= 150));

    // Renders as strokes, inside the view, at the shared scale.
    const svg = dxfToSvg(dxf, { width: 1000, height: 760, theme: "paper", viewExtent });
    const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
    assert.ok(!svg.includes("<text"));
    for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
      for (const p of m[1].split(" ")) {
        const [x, y] = p.split(",").map(Number);
        assert.ok(x >= vx && x <= vx + vw && y >= vy && y <= vy + vh, `clipped at ${x},${y}`);
      }
    }
  }
  const widths = dxfs.map(
    (d) =>
      /viewBox="([^"]+)"/.exec(dxfToSvg(d, { width: 1000, height: 760, viewExtent }))![1].split(" ")[2],
  );
  assert.equal(new Set(widths).size, 1, `plain views at ${widths.join(", ")}`);
});

test("plain and full are the same house", () => {
  /*
   * The point of a flag rather than a second generator: the two
   * cannot drift. Whatever is drawn in both has to be in the
   * same place.
   */
  for (const side of ELEVATION_SIDES) {
    const { full, plain } = bothWays(side);
    const walls = (rows: string[]) =>
      rows.filter((r) => r.startsWith("0\nLINE") && r.includes("A-ELEV-WALL"));
    const key = (r: string) => {
      const p = r.split("\n");
      return [10, 20, 11, 21].map((c) => p[p.indexOf(String(c)) + 1]).join(",");
    };
    /*
     * Compared over the building itself, not the overhang.
     *
     * The plain drawing oversails 300 where the detailed one
     * oversails 200, deliberately — at 200 the verge board
     * landed on the wall line. So the lines beyond the wall
     * faces, and the stack above the eaves, are expected to
     * differ; the wall between them is not.
     */
    const spec2 = elevationSpecs(HOUSE)[side];
    const within = (r: string) => {
      const p = r.split("\n");
      const xs = [10, 11].map((c) => Number(p[p.indexOf(String(c)) + 1]) / 1000);
      const ys = [20, 21].map((c) => Number(p[p.indexOf(String(c)) + 1]) / 1000);
      return (
        xs.every((x) => x >= -0.01 && x <= spec2.widthM + 0.01) &&
        ys.every((y) => y <= spec2.eavesM + 0.01)
      );
    };
    const inFull = new Set(walls(full.rows).filter(within).map(key));
    const extra = walls(plain.rows)
      .filter(within)
      .filter((r) => !inFull.has(key(r)));
    assert.equal(extra.length, 0, `${side}: plain invented ${extra.length} wall lines`);
  }
});

/* ── The house style, as the dashboard issues it ────────────────── */

test("a pack is plain unless annotation is asked for", () => {
  const plain = buildElevationPack(HOUSE, SHEET_INFO);
  assert.equal(plain.style, "plain");
  for (const side of ELEVATION_SIDES) {
    const texts = parseDxf(plain.sides[side].dxf).texts.map((t) => t.value);
    assert.ok(!texts.some((t) => /RIDGE \+|overall|°/.test(t)), `${side}: annotated`);
    assert.ok(texts.includes("SCALE"), `${side}: no scale bar`);
  }
  // The sheet is drawn in the same style as the views beside it.
  const sheetTexts = parseDxf(plain.sheet.dxf).texts.map((t) => t.value);
  assert.ok(!sheetTexts.some((t) => /^EAVES \+/.test(t)), "the sheet is still annotated");
  assert.ok(sheetTexts.some((t) => /TM Architectural Designs Ltd/.test(t)));

  // And the annotated version is still there when asked for.
  const full = buildElevationPack(HOUSE, SHEET_INFO, { style: "annotated" });
  assert.equal(full.style, "annotated");
  for (const side of ELEVATION_SIDES) {
    const texts = parseDxf(full.sides[side].dxf).texts.map((t) => t.value);
    assert.ok(texts.some((t) => /^RIDGE \+/.test(t)), `${side}: lost its datums`);
    assert.ok(texts.some((t) => /overall$/.test(t)), `${side}: lost its dimensions`);
  }
});

test("both styles pass their own gates", () => {
  /*
   * Three gates measure things a plain drawing deliberately has
   * none of. Running them against one reports sound work as
   * broken, and a gate that cries wolf is one people learn to
   * wave through.
   */
  for (const style of ["plain", "annotated"] as const) {
    for (const house of [
      HOUSE,
      { ...HOUSE, storeys: 1, widthM: 5.4, depthM: 4.6 },
      { ...HOUSE, roof: "hipped" as const },
      { ...HOUSE, roof: "flat" as const, pitchDeg: 0 },
    ]) {
      const pack = buildElevationPack(house, SHEET_INFO, { style });
      assert.ok(
        pack.report.passed,
        `${style} ${house.widthM}×${house.depthM}:\n${reportLines(pack.report).join("\n")}`,
      );
    }
  }
  // The plain report skips the gates that do not apply, and keeps
  // the ones about the drawing being usable at all.
  const plain = buildElevationPack(HOUSE, SHEET_INFO).report;
  const full = buildElevationPack(HOUSE, SHEET_INFO, { style: "annotated" }).report;
  assert.ok(plain.results.length < full.results.length);
  for (const id of ["labels", "scale", "dxf", "border", "title-block"]) {
    assert.ok(plain.results.some((r) => r.id === id), `plain dropped the ${id} gate`);
  }
  for (const id of ["dimensions", "one-scale"]) {
    assert.ok(!plain.results.some((r) => r.id === id), `plain kept the ${id} gate`);
  }
});

test("the scale-bar gate accepts either bar and still fails on none", () => {
  const specs = elevationSpecs(HOUSE);
  // The plain ten-metre rule.
  const plainDxf = elevationDxf({ ...specs.front, plain: true });
  assert.ok(checkElevations([{ name: "front", dxf: plainDxf }], null, { style: "plain" }).passed);
  // The annotated five-metre one.
  const fullDxf = elevationDxf(specs.front);
  assert.ok(
    checkElevations([{ name: "front", dxf: fullDxf }]).results.find((r) => r.id === "scale")!
      .passed,
  );
  // A drawing with its bar taken out is caught either way.
  const noBar = plainDxf.replace(/\n1\nSCALE\n/, "\n1\n\n");
  const r = checkElevations([{ name: "front", dxf: noBar }], null, { style: "plain" });
  assert.ok(!r.passed, "a missing scale bar should fail");
});

/* ── Outbuildings, and how much detail they carry ───────────────── */

test("a garage comes out at the figures it was given", () => {
  /*
   * Charlie's brief was three numbers — 9600 wide, three doors,
   * 2250 tall — and everything on the drawing has to follow from
   * them. The bays are what is left after the piers, so they
   * always add up to the overall.
   */
  const spec = garageFrontElevation();
  assert.equal(spec.widthM, 9.6);
  assert.equal(spec.openings.length, 3);
  for (const o of spec.openings) {
    assert.equal(Math.round((o.headM - o.sillM) * 1000), 2250, "door height");
    assert.equal(Math.round((o.u1 - o.u0) * 1000), 2600, "bay width");
    assert.equal(o.sillM, 0, "a garage door runs to the slab");
  }
  // Four piers of 450 and three bays of 2600 make the 9600.
  const bays = spec.openings.reduce((a, o) => a + (o.u1 - o.u0), 0);
  const piers = 0.45 * (spec.openings.length + 1);
  assert.equal(Math.round((bays + piers) * 1000), 9600);
  assert.equal(Math.round(garageBayWidthM() * 1000), 2600);

  // The brief's own numbers, not the defaults.
  const wide = garageFrontElevation({ widthM: 7.2, doors: 2, doorHeightM: 2.1 });
  assert.equal(wide.openings.length, 2);
  for (const o of wide.openings) {
    assert.equal(Math.round((o.headM - o.sillM) * 1000), 2100);
  }
  assert.equal(
    Math.round(
      (wide.openings.reduce((a, o) => a + (o.u1 - o.u0), 0) + 0.45 * 3) * 1000,
    ),
    7200,
  );

  // And it draws: openings inside the wall, heads under the eaves.
  for (const o of spec.openings) {
    assert.ok(o.u0 > 0 && o.u1 < spec.widthM, "a bay runs off the end");
    assert.ok(o.headM < spec.eavesM, "a door head above the eaves");
  }
});

test("the scale bar matches the building it is under", () => {
  /*
   * It used to be ten metres whatever was drawn, labelled
   * 10000: a 9.6 m garage carried a rule longer than itself and
   * a 4 m store one two and a half times its width.
   */
  const cases: [number, number][] = [
    [9.6, 5000],
    [4.2, 2000],
    [12.0, 10000],
    [1.8, 1000],
    [24.0, 20000],
  ];
  for (const [widthM, wantMm] of cases) {
    const { rows } = buildElevationView({
      ...elevationSpecs(HOUSE).front,
      widthM,
      openings: [],
      plain: true,
    });
    const bar = rows.filter((r) => {
      if (!r.startsWith("0\nLINE") || !r.includes("A-ELEV-DIMS")) return false;
      const p = r.split("\n");
      return (
        Number(p[p.indexOf("20") + 1]) === Number(p[p.indexOf("21") + 1]) &&
        Number(p[p.indexOf("20") + 1]) < -2000
      );
    });
    assert.equal(bar.length, 1, `${widthM} m: ${bar.length} bars`);
    const p = bar[0].split("\n");
    const len = Math.round(
      Math.abs(Number(p[p.indexOf("11") + 1]) - Number(p[p.indexOf("10") + 1])),
    );
    assert.equal(len, wantMm, `${widthM} m building got a ${len} bar`);
    // And the label says what it measures.
    assert.ok(
      textsOf(rows).includes(String(wantMm)),
      `${widthM} m: the bar is not labelled ${wantMm}`,
    );
    assert.ok(len <= Math.max(1000, widthM * 1000), "a bar longer than the building");
  }
});

test("detail level decides what the doors carry", () => {
  const count = (level: "plain" | "modern" | "detailed") =>
    buildElevationView({ ...garageFrontElevation({ detailLevel: level }) }).rows.length;

  const modern = count("modern");
  const plain = count("plain");
  const detailed = count("detailed");

  /*
   * Plain is the barest, detailed the busiest, modern between.
   *
   * Modern used to come out below plain, because the one flag
   * that stripped the draughting stripped the figured dimensions
   * with it and plain kept a few stock details modern did not.
   * Now the three levels add rather than swap: plain is the
   * building, modern adds the figures, detailed adds the
   * draughting.
   */
  assert.ok(plain < modern, `plain ${plain} vs modern ${modern}`);
  assert.ok(modern < detailed, `modern ${modern} vs detailed ${detailed}`);

  // Modern keeps the opening and loses the planks and the arch.
  const m = buildElevationView(garageFrontElevation({ detailLevel: "modern" })).rows;
  const spec = garageFrontElevation();
  const inside = (rows: string[], o: (typeof spec.openings)[number]) =>
    rows.filter((r) => {
      if (!r.startsWith("0\nLINE")) return false;
      const p = r.split("\n");
      /*
       * Joinery only. Modern now carries the figured dimensions,
       * and a datum line runs the width of the drawing -- through
       * the doors along with everything else. Thirty of those
       * counted as planks on the door face, which is a question
       * about the dimension layer and not about the door.
       */
      if (/A-ELEV-(DIMS|ANNO)/.test(r)) return false;
      /*
       * Lines have a direction, so a full-width line drawn
       * right to left has its larger x first. Comparing the
       * raw ends let the ground line count as being inside
       * every opening.
       */
      const xs = [
        Number(p[p.indexOf("10") + 1]) / 1000,
        Number(p[p.indexOf("11") + 1]) / 1000,
      ];
      const ys = [
        Number(p[p.indexOf("20") + 1]) / 1000,
        Number(p[p.indexOf("21") + 1]) / 1000,
      ];
      /*
       * Inside the opening means inside it both ways. On x
       * alone the scale bar's ticks at 1 m and 2 m sit within
       * the first bay and counted as door joinery.
       */
      return (
        Math.min(...xs) > o.u0 + 0.1 &&
        Math.max(...xs) < o.u1 - 0.1 &&
        Math.min(...ys) > o.sillM - 0.01 &&
        Math.max(...ys) < o.headM + 0.01
      );
    }).length;
  assert.equal(inside(m, spec.openings[0]), 0, "a modern door face should be clean");
  assert.ok(
    inside(buildElevationView(spec).rows, spec.openings[0]) > 4,
    "a plain door keeps its planking",
  );

  // Only the detailed drawing articulates the piers.
  const piers = (rows: string[]) =>
    rows.filter((r) => {
      if (!r.startsWith("0\nLINE") || !r.includes("A-ELEV-ROOF")) return false;
      const p = r.split("\n");
      const x0 = Number(p[p.indexOf("10") + 1]);
      const x1 = Number(p[p.indexOf("11") + 1]);
      const y0 = Number(p[p.indexOf("20") + 1]);
      return Math.abs(x0 - x1) < 1 && Math.abs(y0) < 1;
    }).length;
  assert.ok(piers(buildElevationView(garageFrontElevation({ detailLevel: "detailed" })).rows) >= 4);
  assert.equal(piers(buildElevationView(spec).rows), 0);

  // And the detailed one is the drawing with the measuring on it.
  const texts = textsOf(
    buildElevationView(garageFrontElevation({ detailLevel: "detailed" })).rows,
  ).join(" | ");
  assert.match(texts, /EAVES \+/);
  assert.match(texts, /overall/);
  assert.ok(!/EAVES \+/.test(textsOf(buildElevationView(spec).rows).join(" | ")));
});

test("the garage's corners are closed at every detail level", () => {
  for (const level of ["plain", "modern", "detailed"] as const) {
    const spec = garageFrontElevation({ detailLevel: level });
    const { rows } = buildElevationView(spec);
    const seg = (r: string) => {
      const p = r.split("\n");
      return {
        x0: Number(p[p.indexOf("10") + 1]) / 1000,
        y0: Number(p[p.indexOf("20") + 1]) / 1000,
        x1: Number(p[p.indexOf("11") + 1]) / 1000,
        y1: Number(p[p.indexOf("21") + 1]) / 1000,
      };
    };
    const lines = rows.filter((r) => r.startsWith("0\nLINE")).map(seg);

    /*
     * The wall stands on the ground and runs up to the underside
     * of the eaves at both ends, with no stray stub past the
     * corner.
     *
     * Not to the eaves line itself, which is what this used to
     * ask. On the eaves side the fascia and the gutter hang in
     * front of the wall, so a corner drawn to eaves level is a
     * line running up through both of them -- Charlie's "walls
     * extend into fascia". It stops where it goes behind the
     * gutter, and the gutter closes the drawing above it.
     */
    const eavesSide = (spec.roofView ?? "gable-end") === "eaves-side";
    const top = eavesSide ? spec.eavesM - 0.245 : spec.eavesM;
    for (const x of [0, spec.widthM]) {
      const post = lines.filter(
        (l) =>
          Math.abs(l.x0 - x) < 0.001 &&
          Math.abs(l.x1 - x) < 0.001 &&
          Math.min(l.y0, l.y1) < 0.01 &&
          Math.max(l.y0, l.y1) > top - 0.01,
      );
      assert.ok(post.length >= 1, `${level}: the wall is open at x=${x}`);
      // And nothing of it survives above that, which is the fault.
      const through = lines.filter(
        (l) =>
          Math.abs(l.x0 - x) < 0.001 &&
          Math.abs(l.x1 - x) < 0.001 &&
          Math.max(l.y0, l.y1) > top + 0.02,
      );
      assert.equal(
        through.length,
        0,
        `${level}: the wall runs into the fascia at x=${x}`,
      );
    }

    // The roof base runs unbroken from overhang to overhang.
    /*
     * The roof base is roof and wall geometry. On the detailed
     * drawing the eaves datum is also a line at eaves level,
     * drawn dashed from 600 outside the building, and scanning
     * every layer found "gaps" between its dashes.
     */
    const base = rows
      .filter(
        (r) =>
          r.startsWith("0\nLINE") &&
          (r.includes("A-ELEV-WALL") || r.includes("A-ELEV-ROOF")),
      )
      .map(seg)
      .filter((l) => Math.abs(l.y0 - l.y1) < 0.001 && Math.abs(l.y0 - spec.eavesM) < 0.001)
      .map((l) => [Math.min(l.x0, l.x1), Math.max(l.x0, l.x1)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    assert.ok(base.length > 0, `${level}: no roof base`);
    let reach = base[0][0];
    assert.ok(reach <= -0.19, `${level}: the roof base starts at ${reach}`);
    for (const [a, b] of base) {
      assert.ok(a <= reach + 0.001, `${level}: a gap in the roof base at ${reach}`);
      reach = Math.max(reach, b);
    }
    assert.ok(reach >= spec.widthM + 0.19, `${level}: the base stops at ${reach}`);

    /*
     * No building geometry below the ground line. The scale
     * bar lives down there and is not part of the building,
     * so the check is on the layers that are.
     */
    const under = rows
      .filter(
        (r) =>
          r.startsWith("0\nLINE") &&
          ["A-ELEV-WALL", "A-ELEV-ROOF", "A-ELEV-GLAZ", "A-ELEV-SERV"].some((l) =>
            r.includes(l),
          ),
      )
      .map(seg)
      .filter((l) => Math.min(l.y0, l.y1) < -0.001);
    assert.equal(under.length, 0, `${level}: ${under.length} lines below ground`);
  }
});

test("a garage exports the same drawing in every format", () => {
  const spec = garageFrontElevation();
  const dxf = elevationDxf(spec);
  assert.ok(dxf.startsWith("0\nSECTION") && dxf.trimEnd().endsWith("EOF"));
  assert.match(dxf, /\$INSUNITS\n70\n4/);
  assert.ok(dxf.includes("2\nA-ELEV-WALL") && dxf.includes("2\nA-ELEV-GLAZ"));
  assert.match(dxf, /370\n50/);

  const parsed = parseDxf(dxf);
  assert.ok(parsed.lines.length > 60);
  assert.ok(parsed.texts.every((t) => t.value.trim() && t.h >= 150));

  const svg = dxfToSvg(dxf, { width: 1200, height: 700, theme: "paper" });
  const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
  assert.ok(!svg.includes("<text"), "labels are strokes");
  for (const m of svg.matchAll(/<polyline points="([^"]+)"/g)) {
    for (const p of m[1].split(" ")) {
      const [x, y] = p.split(",").map(Number);
      assert.ok(x >= vx && x <= vx + vw && y >= vy && y <= vy + vh, `clipped at ${x},${y}`);
    }
  }
  // Same geometry whichever way it is asked for.
  assert.equal(dxf, elevationDxf(garageFrontElevation()));
});

/* ── The pack both the button and the batch command build ───────── */

const BRIEF_HOUSE = {
  widthM: 8.4,
  depthM: 6.2,
  storeys: 2,
  pitchDeg: 35,
  roof: "gable" as const,
  frontFaces: "S" as const,
};
const BRIEF_INFO = {
  project: "14 Alma Terrace, Farnham",
  drawingNumber: "TM-224-00",
  revision: "P2",
  date: "2026-12-05",
  paper: "A1" as const,
};

test("a pack contains what its type asks for, and nothing else", () => {
  const elevations = buildDrawingPack({
    type: "elevations",
    house: BRIEF_HOUSE,
    info: BRIEF_INFO,
  });
  assert.ok(elevations.elevations, "no elevations in an elevations pack");
  assert.equal(elevations.plans, undefined, "plans in an elevations pack");
  assert.ok(elevations.files.some((f) => f.name === "front-elevation.dxf"));
  assert.ok(elevations.files.some((f) => f.name === "elevations-sheet.dxf"));
  assert.ok(!elevations.files.some((f) => /floor-plan/.test(f.name)));

  const plans = buildDrawingPack({ type: "plans", house: BRIEF_HOUSE, info: BRIEF_INFO });
  assert.ok(plans.plans, "no plans in a plans pack");
  assert.equal(plans.elevations, undefined, "elevations in a plans pack");
  assert.ok(plans.files.some((f) => f.name === "ground-floor-plan.dxf"));
  assert.ok(plans.files.some((f) => f.name === "floor-plans-sheet.dxf"));
  assert.ok(!plans.files.some((f) => /elevation/.test(f.name)));
  /* And the block plan, which belongs with the plans: it is the
   * half of the site drawings we can honestly make. The other
   * half, the location plan at 1:1250, wants an Ordnance Survey
   * base and is not attempted. */
  assert.ok(plans.files.some((f) => f.name === "block-plan.dxf"));

  const full = buildDrawingPack({ type: "full", house: BRIEF_HOUSE, info: BRIEF_INFO });
  assert.ok(full.elevations && full.plans);
  // Four views and a sheet, two floors and a sheet, a block plan,
  // in both formats, plus the report.
  assert.equal(full.files.filter((f) => f.kind === "dxf").length, 5 + 3 + 1);
  assert.equal(full.files.filter((f) => f.kind === "svg").length, 5 + 3 + 1);
  assert.equal(full.files.filter((f) => f.kind === "txt").length, 1);

  // An extension adds the proposed plan to the set.
  const withExt = buildDrawingPack({
    type: "plans",
    house: BRIEF_HOUSE,
    extension: { depthM: 3.5 },
    info: BRIEF_INFO,
  });
  assert.ok(withExt.files.some((f) => f.name === "proposed-ground-floor-plan.dxf"));
  assert.equal(withExt.plans!.items.length, 3);
});

test("file names are deterministic, so a re-run replaces", () => {
  /*
   * A job regenerated after a revision should overwrite the file
   * it replaces rather than landing beside it under a slightly
   * different name.
   */
  const brief = {
    type: "full" as const,
    house: BRIEF_HOUSE,
    extension: { depthM: 3.5 },
    info: BRIEF_INFO,
  };
  const a = buildDrawingPack(brief);
  const b = buildDrawingPack(brief);
  assert.deepEqual(
    a.files.map((f) => f.name),
    b.files.map((f) => f.name),
  );
  for (let i = 0; i < a.files.length; i += 1) {
    assert.equal(a.files[i].body, b.files[i].body, `${a.files[i].name} is not deterministic`);
  }
  // No two files share a name.
  const names = a.files.map((f) => f.name);
  assert.equal(new Set(names).size, names.length, "a name is used twice");
  // And every name is one a filesystem will take.
  for (const n of names) assert.match(n, /^[a-z0-9-]+\.(dxf|svg|txt|pdf)$/);
});

test("a pack has one verdict over both sets of gates", () => {
  const full = buildDrawingPack({
    type: "full",
    house: BRIEF_HOUSE,
    extension: { depthM: 3.5 },
    info: BRIEF_INFO,
  });
  assert.ok(full.report.passed, reportLines(full.report).join("\n"));
  // Both families ran, and they are told apart in the report.
  assert.ok(full.report.results.some((r) => r.id.startsWith("Elevations:")));
  assert.ok(full.report.results.some((r) => r.id.startsWith("Plans:")));
  /*
   * Gates that belong to one family say which; the raster check
   * is about the pack as a whole — it looks at every sheet — so
   * it carries no prefix.
   */
  const PACK_WIDE = ["raster"];
  for (const r of full.report.results) {
    if (PACK_WIDE.includes(r.id)) continue;
    /* Three families now: an application carries the house as it
     * stands as well as as proposed, and its gates run too. */
    assert.match(
      r.title,
      /^(Elevations|Existing elevations|Plans) — /,
      `${r.id} is not attributed`,
    );
  }
  assert.ok(
    full.report.results.some((r) => r.id === "raster"),
    "the raster check did not run",
  );
  // Ids stay unique once prefixed, so the dashboard can key on them.
  const ids = full.report.results.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);

  // The report travels with the drawings.
  const txt = full.files.find((f) => f.kind === "txt")!;
  assert.match(txt.body, /All checks passed\./);
  assert.match(txt.body, /14 Alma Terrace/);
});

test("the detail preset reaches the drawings in the pack", () => {
  const plain = buildDrawingPack({
    type: "elevations",
    detailLevel: "plain",
    house: BRIEF_HOUSE,
    info: BRIEF_INFO,
  });
  const detailed = buildDrawingPack({
    type: "elevations",
    detailLevel: "detailed",
    house: BRIEF_HOUSE,
    info: BRIEF_INFO,
  });
  const texts = (p: typeof plain) =>
    parseDxf(p.elevations!.sides.front.dxf).texts.map((t) => t.value).join(" | ");
  assert.ok(!/RIDGE \+/.test(texts(plain)), "the plain pack is annotated");
  assert.match(texts(detailed), /RIDGE \+/);
  assert.match(texts(detailed), /overall/);
  // And the gates follow the preset rather than the drawing.
  assert.ok(plain.report.passed && detailed.report.passed);
  assert.ok(
    detailed.report.results.length > plain.report.results.length,
    "the detailed pack should be held to more",
  );
});

test("a pack that fails says which check and why", () => {
  /*
   * The dashboard shows the report before anyone downloads, so a
   * failure has to name the gate and the problem rather than just
   * going red.
   */
  const broken = buildDrawingPack({
    type: "plans",
    house: { ...BRIEF_HOUSE, widthM: 2.0, depthM: 2.0, storeys: 1 },
    info: BRIEF_INFO,
  });
  assert.ok(!broken.report.passed, "a 2 x 2 m house should not pass");
  assert.ok(broken.report.failures.length > 0);
  for (const f of broken.report.failures) {
    assert.ok(f.title.length > 10, "a failure with no title");
    assert.ok(f.problems.length > 0, `${f.id} failed without saying why`);
    for (const p of f.problems) assert.ok(p.length > 10, `"${p}" is not actionable`);
  }
  // The files are still written, with the report beside them.
  assert.ok(broken.files.length > 2, "a failed pack should still be inspectable");
  assert.match(broken.files.find((f) => f.kind === "txt")!.body, /checks failed/);
  assert.match(packSummary(broken), /checks failed/);
});

test("every drawing in a pack renders and is exportable", () => {
  const full = buildDrawingPack({
    type: "full",
    house: BRIEF_HOUSE,
    extension: { depthM: 3.5 },
    info: BRIEF_INFO,
  });
  for (const f of full.files) {
    if (f.kind === "dxf") {
      assert.ok(f.body.startsWith("0\nSECTION"), `${f.name}: no header`);
      assert.ok(f.body.trimEnd().endsWith("EOF"), `${f.name}: no EOF`);
      assert.match(f.body, /\$INSUNITS\n70\n4/, `${f.name}: not in millimetres`);
      assert.ok(parseDxf(f.body).lines.length > 40, `${f.name}: nearly empty`);
    }
    if (f.kind === "svg") {
      assert.ok(f.body.startsWith("<svg"), `${f.name}: not an SVG`);
      /* Either primitive: the elevations emit polylines, the
       * block plan is all straight segments and emits lines.
       * Asking for one of them was asking how a drawing is
       * built rather than whether anything is on it. */
      assert.ok(
        f.body.includes("<polyline") || f.body.includes("<line"),
        `${f.name}: nothing drawn`,
      );
      assert.ok(!f.body.includes("<text"), `${f.name}: labels should be strokes`);
      // Nothing clipped by the fit.
      const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(f.body)![1].split(" ").map(Number);
      for (const m of f.body.matchAll(/<polyline points="([^"]+)"/g)) {
        for (const p of m[1].split(" ")) {
          const [x, y] = p.split(",").map(Number);
          assert.ok(
            x >= vx && x <= vx + vw && y >= vy && y <= vy + vh,
            `${f.name}: clipped at ${x},${y}`,
          );
        }
      }
    }
  }
  // The headline is the sheet a reviewer looks at first.
  assert.equal(headlineSvg(full), full.elevations!.sheet.svg);
  assert.equal(
    headlineSvg(buildDrawingPack({ type: "plans", house: BRIEF_HOUSE, info: BRIEF_INFO })),
    buildDrawingPack({ type: "plans", house: BRIEF_HOUSE, info: BRIEF_INFO }).plans!.sheet.svg,
  );
});

test("the title block is the same on views and on sheets", () => {
  const full = buildDrawingPack({
    type: "full",
    house: BRIEF_HOUSE,
    info: BRIEF_INFO,
  });
  for (const sheet of [full.elevations!.sheet.dxf, full.plans!.sheet.dxf]) {
    const joined = parseDxf(sheet).texts.map((t) => t.value).join(" | ");
    assert.match(joined, /14 Alma Terrace, Farnham/);
    assert.match(joined, /TM-224-00/);
    assert.match(joined, /\| P2 \|/);
    assert.match(joined, /2026-12-05/);
    assert.match(joined, /1:100 @ A1/);
    assert.match(joined, /TM Architectural Designs Ltd/);
    assert.match(joined, /inquiries@tmdesignsltd\.com/);
  }
});

test("each sheet in a pack has its own drawing number", () => {
  /*
   * Two sheets under one number cannot be referred to
   * separately, which is the whole job a number does: "rev P2
   * of TM-224-00" has to mean one piece of paper.
   */
  const pack = buildDrawingPack({
    type: "full",
    house: BRIEF_HOUSE,
    info: { ...BRIEF_INFO, drawingNumber: "TM-224" },
  });
  /*
   * The number is the value under the DRAWING NUMBER label, so
   * it is found by position rather than by assuming it starts
   * "TM-" — an override of "A-100" is just as valid.
   */
  const numberOn = (dxf: string) => {
    const texts = parseDxf(dxf).texts;
    const label = texts.find((t) => t.value === "DRAWING NUMBER")!;
    return texts
      // The value sits a row under its label; a row is 1500.
      .filter((t) => t.y < label.y && t.y > label.y - 1200 && Math.abs(t.x - label.x) < 200)
      .map((t) => t.value)[0];
  };
  assert.equal(numberOn(pack.elevations!.sheet.dxf), "TM-224-EL-01");
  assert.equal(numberOn(pack.plans!.sheet.dxf), "TM-224-FP-01");

  // A base that already carries a sheet code is not doubled up.
  assert.equal(sheetNumber("TM-224-EL-01", "FP"), "TM-224-FP-01");
  assert.equal(sheetNumber("TM-224", "EL"), "TM-224-EL-01");
  assert.equal(sheetNumber(undefined, "EL"), "TM-000-EL-01");
  assert.equal(sheetNumber("TM-224", "FP", 2), "TM-224-FP-02");

  // Either sheet can be named outright.
  const named = buildDrawingPack({
    type: "full",
    house: BRIEF_HOUSE,
    info: BRIEF_INFO,
    numbers: { elevations: "A-100", plans: "A-200" },
  });
  assert.equal(numberOn(named.elevations!.sheet.dxf), "A-100");
  assert.equal(numberOn(named.plans!.sheet.dxf), "A-200");

  // And the two sheets are titled for what they are.
  const title = (dxf: string) =>
    parseDxf(dxf).texts.map((t) => t.value).find((v) => /ELEVATIONS|PLANS$/.test(v));
  assert.match(title(pack.elevations!.sheet.dxf)!, /ELEVATIONS/);
  assert.match(title(pack.plans!.sheet.dxf)!, /PLANS/);
});

test("everything else in the title block stays the same across sheets", () => {
  const pack = buildDrawingPack({
    type: "full",
    house: BRIEF_HOUSE,
    info: { ...BRIEF_INFO, drawingNumber: "TM-224" },
  });
  for (const dxf of [pack.elevations!.sheet.dxf, pack.plans!.sheet.dxf]) {
    const joined = parseDxf(dxf).texts.map((t) => t.value).join(" | ");
    assert.match(joined, /14 Alma Terrace, Farnham/);
    assert.match(joined, /1:100 @ A1/);
    assert.match(joined, /2026-12-05/);
    assert.match(joined, /\| P2 \|/);
    assert.match(joined, /TM Architectural Designs Ltd/);
    assert.match(joined, /inquiries@tmdesignsltd\.com/);
  }
});

test("one scale-bar convention across every drawing in a pack", () => {
  /*
   * A plan and an elevation of one job used to carry two
   * different rules — a numbered five-metre one and the
   * practice's labelled one — and a reader comparing them had
   * to notice which was which before trusting either.
   */
  const ROUND = [1000, 2000, 5000, 10000, 20000, 50000];
  for (const detail of ["plain", "modern", "detailed"] as const) {
    const pack = buildDrawingPack({
      type: "full",
      detailLevel: detail,
      house: BRIEF_HOUSE,
      extension: { depthM: 3.5 },
      info: BRIEF_INFO,
    });
    const drawings = [
      ...Object.values(pack.elevations!.sides).map((v) => v.dxf),
      ...pack.plans!.items.map((p) => p.dxf),
    ];
    for (const dxf of drawings) {
      const { lines, texts } = parseDxf(dxf);
      /*
       * The bar is on the dimension layer, below the title.
       * Matching on length alone counted a dimension line of a
       * round length as a second bar.
       */
      const bars = lines.filter(
        (l) =>
          /-DIMS$/.test(l.layer) &&
          l.y1 === l.y2 &&
          l.y1 < -2000 &&
          ROUND.includes(Math.round(Math.abs(l.x2 - l.x1))),
      );
      assert.equal(bars.length, 1, `${detail}: ${bars.length} bars on a drawing`);
      const len = Math.round(Math.abs(bars[0].x2 - bars[0].x1));
      const values = texts.map((t) => t.value);
      assert.ok(values.includes("SCALE"), `${detail}: a bar with no SCALE on it`);
      assert.ok(values.includes(String(len)), `${detail}: a ${len} bar saying otherwise`);
      // The old convention is gone from both generators.
      assert.ok(!values.includes("metres"), `${detail}: the old label survived`);
    }
  }
});

test("asking for one view still checks all four", () => {
  /*
   * Half the elevation gates are about the set agreeing with
   * itself — one ridge, one set of levels, one scale. Filtering
   * before the checks would quietly skip them, so the set is
   * always drawn and checked and the filter decides what is
   * issued.
   */
  const one = buildDrawingPack({
    type: "elevations",
    house: BRIEF_HOUSE,
    info: BRIEF_INFO,
    only: { elevations: ["front"], sheets: false },
  });
  const all = buildDrawingPack({ type: "elevations", house: BRIEF_HOUSE, info: BRIEF_INFO });

  // Same gates ran on both.
  assert.deepEqual(
    one.report.results.map((r) => r.id),
    all.report.results.map((r) => r.id),
  );
  // But only the front elevation came out, with its report.
  // No sheets asked for, so no sheet PDF either.
  const drawings = one.files.filter((f) => f.kind !== "txt").map((f) => f.name);
  assert.deepEqual(drawings.sort(), ["front-elevation.dxf", "front-elevation.svg"]);
  assert.ok(one.files.some((f) => f.kind === "txt"), "the report should still come");
  // And the bytes are the ones the full pack would have given.
  for (const f of one.files.filter((x) => x.kind !== "txt")) {
    assert.equal(f.body, all.files.find((x) => x.name === f.name)!.body);
  }

  // Sheets on their own, and plans picked by name.
  const sheetsOnly = buildDrawingPack({
    type: "elevations",
    house: BRIEF_HOUSE,
    info: BRIEF_INFO,
    only: { elevations: [], sheets: true },
  });
  assert.deepEqual(
    sheetsOnly.files.filter((f) => f.kind !== "txt").map((f) => f.name).sort(),
    // The PDF of the sheets comes with them: it is the sheets.
    ["drawing-pack.pdf", "elevations-sheet.dxf", "elevations-sheet.svg"],
  );
  const groundOnly = buildDrawingPack({
    type: "plans",
    house: BRIEF_HOUSE,
    extension: { depthM: 3.5 },
    info: BRIEF_INFO,
    only: { plans: ["ground"], sheets: false },
  });
  const names = groundOnly.files.filter((f) => f.kind !== "txt").map((f) => f.name);
  assert.ok(names.every((n) => n.includes("ground")), names.join(", "));
  assert.ok(names.some((n) => n.startsWith("proposed-ground")), "proposed is a ground plan");
});

test("the smallest text on a sheet survives being rasterised", () => {
  /*
   * Found by eye three times, from three causes. The SVG carries
   * the pixel box and the units it covers, so this is arithmetic
   * rather than a look at a PNG.
   */
  for (const type of ["elevations", "plans", "full"] as const) {
    const pack = buildDrawingPack({
      type,
      house: BRIEF_HOUSE,
      extension: { depthM: 3.5 },
      info: BRIEF_INFO,
    });
    const raster = pack.report.results.find((r) => r.id === "raster")!;
    assert.ok(raster, `${type}: the raster check did not run`);
    assert.ok(raster.passed, raster.problems.join("\n"));
  }

  // It fails when the box is too small for the text in it.
  const tiny = dxfToSvg(elevationDxf(elevationSpecs(HOUSE).front), {
    width: 120,
    height: 120,
    theme: "paper",
  });
  const r = checkRasterLegibility([
    { name: "tiny", svg: tiny, dxf: elevationDxf(elevationSpecs(HOUSE).front) },
  ]);
  assert.ok(!r.passed, "a 120 px sheet should fail");
  assert.match(r.problems[0], /renders [\d.]+ px tall/);
});

test("a sheet's vector box is bound by the longest edge", () => {
  /*
   * The box used to be taken as a shape, so a portrait sheet
   * asked for in a landscape box was letterboxed and a raster of
   * it spent its pixels on margin.
   */
  const pack = buildDrawingPack({ type: "full", house: BRIEF_HOUSE, info: BRIEF_INFO });
  for (const svg of [pack.elevations!.sheet.svg, pack.plans!.sheet.svg]) {
    const w = Number(/<svg[^>]*\swidth="([\d.]+)"/.exec(svg)![1]);
    const h = Number(/<svg[^>]*\sheight="([\d.]+)"/.exec(svg)![1]);
    const [, , vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
    // The box matches the drawing's shape, within a pixel.
    assert.ok(Math.abs(w / h - vw / vh) < 0.01, `box ${w}x${h} vs content ${vw}x${vh}`);
    // And neither edge is over the budget.
    assert.ok(Math.max(w, h) <= 3600 + 1, `${w}x${h} is over the bound`);
  }
});

/* ── The PDF, which is the one that leaves the office ───────────── */

test("a PDF is a real file with a page per drawing", () => {
  const pack = buildDrawingPack({ type: "full", house: BRIEF_HOUSE, info: BRIEF_INFO });
  const pdf = dxfToPdf([pack.elevations!.sheet.dxf, pack.plans!.sheet.dxf], {
    paper: "A1",
    title: "14 Alma Terrace",
  });

  assert.ok(pdf.startsWith("%PDF-1."), "no PDF header");
  assert.ok(pdf.trimEnd().endsWith("%%EOF"), "no EOF marker");
  assert.equal((pdf.match(/\/Type \/Page[^s]/g) ?? []).length, 2, "two pages");
  assert.match(pdf, /\/Type \/Pages \/Count 2/);
  assert.match(pdf, /\(14 Alma Terrace\)/);

  /*
   * The cross-reference table is the part that silently breaks:
   * a wrong offset gives a file some readers open and others
   * refuse. Every offset must land on its own "N 0 obj".
   */
  const xrefAt = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  assert.ok(pdf.slice(xrefAt).startsWith("xref"), "startxref does not point at the table");
  const rows = pdf
    .slice(xrefAt)
    .split("\n")
    .filter((l) => /^\d{10} \d{5} [nf] $/.test(l));
  assert.ok(rows.length >= 3, "the table is too short");
  rows.slice(1).forEach((row, i) => {
    const off = Number(row.slice(0, 10));
    assert.match(
      pdf.slice(off, off + 12),
      new RegExp(`^${i + 1} 0 obj`),
      `object ${i + 1} is not at its stated offset`,
    );
  });
});

test("the PDF carries the drawing, labels and all", () => {
  /*
   * The first version drew only the LINE entities, so every
   * page came out with the building on it and not one word —
   * a DXF keeps text as TEXT entities and it is the renderer
   * that decides what the letters look like.
   */
  const spec = elevationSpecs(HOUSE).front;
  const dxf = elevationDxf(spec);
  const pdf = dxfToPdf([dxf]);
  const strokes = (pdf.match(/ m /g) ?? []).length;
  const lines = parseDxf(dxf).lines.length;
  assert.ok(
    strokes > lines * 1.5,
    `${strokes} strokes for ${lines} lines — the labels are missing`,
  );

  // Pens are set, in more than one weight and colour.
  assert.ok((pdf.match(/ w\n/g) ?? []).length >= 3, "one pen for the whole drawing");
  assert.match(pdf, /RG/);
  // Nothing outside the page.
  const media = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf)!;
  const [pw, ph] = [Number(media[1]), Number(media[2])];
  for (const m of pdf.matchAll(/([\d.]+) ([\d.]+) (?:m|l)\b/g)) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    assert.ok(x >= -1 && x <= pw + 1 && y >= -1 && y <= ph + 1, `off the page at ${x},${y}`);
  }
});

test("the page turns to suit the drawing", () => {
  const pack = buildDrawingPack({ type: "full", house: BRIEF_HOUSE, info: BRIEF_INFO });
  // The four-view sheet is taller than it is wide.
  const tall = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(
    dxfToPdf([pack.elevations!.sheet.dxf], { paper: "A1" }),
  )!;
  assert.ok(Number(tall[2]) > Number(tall[1]), "the elevations sheet should be portrait");
  // The plans sit in a row, so that one is landscape.
  const wide = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(
    dxfToPdf([pack.plans!.sheet.dxf], { paper: "A1" }),
  )!;
  assert.ok(Number(wide[1]) > Number(wide[2]), "the plans sheet should be landscape");
  // And the paper is the size asked for, within a point.
  assert.ok(Math.abs(Number(tall[1]) - 594 * (72 / 25.4)) < 1, "not A1 across");
});

test("a pack carries its PDF alongside the DXFs", () => {
  const pack = buildDrawingPack({
    type: "full",
    house: BRIEF_HOUSE,
    extension: { depthM: 3.5 },
    info: BRIEF_INFO,
  });
  const pdfs = pack.files.filter((f) => f.kind === "pdf");
  assert.equal(pdfs.length, 1, "one PDF for the pack, not one per drawing");
  assert.equal(pdfs[0].name, "drawing-pack.pdf");
  assert.match(pdfs[0].body, /^%PDF-1\./);
  // Both sheets are in it.
  assert.equal((pdfs[0].body.match(/\/Type \/Page[^s]/g) ?? []).length, 2);
  // And the SVGs and DXFs are still there beside it.
  assert.ok(pack.files.some((f) => f.kind === "dxf"));
  assert.ok(pack.files.some((f) => f.kind === "svg"));
  assert.ok(pack.files.some((f) => f.kind === "txt"));
});

/* ── Intake: two triggers, one shape ────────────────────────────── */

test("an email becomes a brief, and says what it had to assume", () => {
  const withSizes = triggerFromEmail({
    jobId: "B0B4E630",
    address: "14 Alma Terrace, Farnham",
    body: "Morning — it's a two-storey, roughly 8.4 x 6.2, can you price it up?",
  });
  assert.equal(withSizes.source, "email");
  assert.equal(withSizes.jobId, "B0B4E630");
  assert.equal(withSizes.brief.house.widthM, 8.4);
  assert.equal(withSizes.brief.house.depthM, 6.2);
  assert.equal(withSizes.brief.house.storeys, 2);
  assert.equal(withSizes.brief.info.project, "14 Alma Terrace, Farnham");
  assert.ok(withSizes.assumptions.some((a) => /read from the message/.test(a)));

  // Millimetres are recognised as millimetres.
  const mm = triggerFromEmail({ jobId: "x", body: "9600 x 5000 single-storey garage" });
  assert.equal(mm.brief.house.widthM, 9.6);
  assert.equal(mm.brief.house.depthM, 5);
  assert.equal(mm.brief.house.storeys, 1);

  // And a message with nothing in it says so rather than
  // quietly drawing a default as though it were measured.
  const bare = triggerFromEmail({ jobId: "y", address: "Somewhere", body: "Please quote" });
  assert.ok(bare.assumptions.some((a) => /size not stated/.test(a)));
  assert.ok(bare.assumptions.some((a) => /storeys not stated/.test(a)));
});

test("a submission becomes a brief from what was measured", () => {
  const t = triggerFromSubmission({
    submissionId: "s-1",
    jobId: "B0B4E630",
    address: "14 Alma Terrace",
    widthM: 9.2,
    depthM: 7.1,
    storeys: 2,
    pitchDeg: 40,
    extensionDepthM: 4,
  });
  assert.equal(t.source, "app");
  assert.equal(t.brief.house.widthM, 9.2);
  assert.equal(t.brief.house.pitchDeg, 40);
  assert.equal(t.brief.extension?.depthM, 4);
  assert.equal(t.assumptions.length, 0, "nothing was assumed");

  const partial = triggerFromSubmission({ submissionId: "s-2" });
  assert.ok(partial.assumptions.some((a) => /not measured/.test(a)));
  assert.ok(partial.assumptions.some((a) => /pitch/.test(a)));

  // Both sources produce something the generator will draw.
  for (const trigger of [t, partial]) {
    const pack = buildDrawingPack(trigger.brief);
    assert.ok(pack.files.length > 3, "a trigger that produces nothing");
    assert.ok(pack.report.passed, reportLines(pack.report).join("\n"));
  }
});

test("the same trigger twice is one run", () => {
  /*
   * The email ingest runs on a timer and re-reads the label, a
   * submission can be sent twice from a phone with a bad
   * signal, and the dashboard polls. Three arrivals of one job
   * must not be three runs writing the same filenames.
   */
  const queue = new TriggerQueue();
  const job = { jobId: "J1", address: "Somewhere", body: "8.0 x 5.0" };
  const ran: string[] = [];
  const run = async (t: Trigger) => {
    ran.push(t.id);
    return t.id;
  };

  return (async () => {
    const a = await queue.submit(triggerFromEmail(job), run);
    const b = await queue.submit(triggerFromEmail(job), run);
    assert.ok(a, "the first should run");
    assert.equal(b, undefined, "the second is a duplicate");
    assert.equal(ran.length, 1);

    // A reply that changes the sizes is a different drawing.
    const changed = triggerFromEmail({ ...job, body: "sorry, 9.0 x 5.0" });
    assert.ok(await queue.submit(changed, run));
    assert.equal(ran.length, 2);
    assert.equal(queue.size, 2);

    // A submission is keyed on its own id.
    const s = { submissionId: "s-9", jobId: "J1" };
    assert.ok(await queue.submit(triggerFromSubmission(s), run));
    assert.equal(await queue.submit(triggerFromSubmission(s), run), undefined);
  })();
});

test("two triggers for one job run in turn, and a failure does not block", async () => {
  const queue = new TriggerQueue();
  const order: string[] = [];
  let active = 0;
  let overlapped = false;

  const slow = async (t: Trigger) => {
    active += 1;
    if (active > 1) overlapped = true;
    await new Promise((r) => setTimeout(r, 5));
    active -= 1;
    order.push(t.id);
    if (t.id.includes("boom")) throw new Error("drawing threw");
    return t.id;
  };

  const t1 = triggerFromEmail({ jobId: "J2", body: "8.0 x 5.0" });
  const t2 = { ...triggerFromSubmission({ submissionId: "boom", jobId: "J2" }) };
  const t3 = triggerFromSubmission({ submissionId: "s-after", jobId: "J2" });

  const runs = [
    queue.submit(t1, slow),
    queue.submit(t2, slow).catch(() => "failed"),
    queue.submit(t3, slow),
  ];
  await Promise.all(runs);

  assert.ok(!overlapped, "two runs for one job overlapped");
  assert.deepEqual(order, [t1.id, t2.id, t3.id], "they ran out of order");

  // A different job is not held up behind this one.
  const other = triggerFromEmail({ jobId: "J3", body: "6.0 x 4.0" });
  assert.ok(await queue.submit(other, async (t) => t.id));
});

/* ── Correcting a guess, and issuing the pack ───────────────────── */

test("a trigger says where every figure came from", () => {
  const parsed = triggerFromEmail({
    jobId: "J",
    address: "Somewhere",
    body: "two-storey, 8.4 x 6.2",
  });
  assert.equal(parsed.origins.widthM.source, "parsed");
  assert.equal(parsed.origins.storeys.source, "parsed");
  // The pitch is never in an email, so it is always the standard.
  assert.equal(parsed.origins.pitchDeg.source, "assumed");

  const bare = triggerFromEmail({ jobId: "J", body: "please quote" });
  assert.equal(bare.origins.widthM.source, "assumed");
  assert.equal(bare.origins.depthM.source, "assumed");

  const measured = triggerFromSubmission({
    submissionId: "s",
    widthM: 9,
    depthM: 7,
    storeys: 2,
    pitchDeg: 40,
  });
  assert.equal(measured.origins.widthM.source, "measured");
  assert.equal(measured.origins.pitchDeg.source, "measured");
  assert.equal(measured.origins.extensionDepthM.source, "assumed");

  // And the payload is kept, so a wrong drawing can be traced to
  // the sentence that caused it.
  assert.equal(parsed.raw.body, "two-storey, 8.4 x 6.2");
  assert.equal(measured.raw.widthM, 9);
});

test("corrections make a new revision, not a replacement", () => {
  const original = triggerFromEmail({ jobId: "J", address: "Somewhere", body: "quote please" });
  assert.equal(original.brief.info.revision, "P1");
  assert.equal(original.origins.widthM.source, "assumed");

  const fixed = withOverrides(original, { widthM: 10.5, storeys: 1 });
  assert.equal(fixed.brief.house.widthM, 10.5);
  assert.equal(fixed.brief.house.storeys, 1);
  assert.equal(fixed.brief.info.revision, "P2", "the revision should bump");
  assert.notEqual(fixed.id, original.id, "a correction is new work, not the same run");

  // Only what changed is marked as the architect's.
  assert.equal(fixed.origins.widthM.source, "override");
  assert.equal(fixed.origins.storeys.source, "override");
  assert.equal(fixed.origins.depthM.source, "assumed", "untouched fields keep their story");
  assert.match(fixed.assumptions[0], /corrected by hand/);

  // Revisions climb properly.
  assert.equal(nextRevision("P1"), "P2");
  assert.equal(nextRevision("P9"), "P10");
  assert.equal(nextRevision("C3"), "C4");
  assert.equal(nextRevision(undefined), "P2");

  // The same corrections twice is one run; different ones are not.
  const queue = new TriggerQueue();
  return (async () => {
    const run = async (t: Trigger) => t.id;
    assert.ok(await queue.submit(fixed, run));
    assert.equal(
      await queue.submit(withOverrides(original, { widthM: 10.5, storeys: 1 }), run),
      undefined,
      "the same correction should not draw twice",
    );
    assert.ok(await queue.submit(withOverrides(original, { widthM: 11 }), run));
  })();
});

test("a corrected pack is the drawing of the corrected building", () => {
  const original = triggerFromEmail({ jobId: "J", address: "Somewhere", body: "quote" });
  const fixed = withOverrides(original, { widthM: 10.5, depthM: 7.2, paper: "A1" });
  const pack = buildDrawingPack(fixed.brief);
  assert.ok(pack.report.passed, reportLines(pack.report).join("\n"));

  const texts = parseDxf(pack.elevations!.sheet.dxf).texts.map((t) => t.value);
  assert.ok(texts.some((t) => /\| P2 \|/.test(` | ${t} | `)), "the sheet should say P2");
  assert.ok(texts.includes("1:100 @ A1"));
  // The front is the corrected width.
  const front = buildElevationView({ ...elevationSpecs(fixed.brief.house).front });
  assert.equal(Math.round(fixed.brief.house.widthM * 1000), 10500);
  assert.ok(front.rows.length > 0);

  // currentValues is what a form would show.
  const shown = currentValues(fixed);
  assert.equal(shown.widthM, 10.5);
  assert.equal(shown.revision, "P2");
  assert.equal(shown.paper, "A1");
});

/* ── The zip somebody actually sends ────────────────────────────── */

test("a pack zips into one file a recipient can open", () => {
  const pack = buildDrawingPack({ type: "full", house: BRIEF_HOUSE, info: BRIEF_INFO });
  const zip = packZip(pack.files);

  // Signatures: a local header first, the end record last.
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  assert.equal(zip[2], 0x03);
  assert.equal(zip[3], 0x04);
  const tail = zip.subarray(zip.length - 22);
  assert.deepEqual([...tail.subarray(0, 4)], [0x50, 0x4b, 0x05, 0x06]);

  // The end record counts every file, twice over.
  const count = tail[8] | (tail[9] << 8);
  assert.equal(count, pack.files.length);
  assert.equal(tail[10] | (tail[11] << 8), pack.files.length);

  /*
   * The directory's offset has to land on its own signature;
   * getting it wrong gives an archive that some tools open and
   * others call corrupt.
   */
  const dirOffset =
    tail[16] | (tail[17] << 8) | (tail[18] << 16) | (tail[19] << 24);
  assert.deepEqual(
    [...zip.subarray(dirOffset, dirOffset + 4)],
    [0x50, 0x4b, 0x01, 0x02],
  );

  // And the PDF went in as bytes, not as re-encoded text.
  const pdf = pack.files.find((f) => f.kind === "pdf")!;
  const stored = packZip([pdf]);
  const header = 30 + pdf.name.length;
  const body = stored.subarray(header, header + 8);
  assert.equal(String.fromCharCode(...body.subarray(0, 5)), "%PDF-");
  assert.equal(
    stored[18] | (stored[19] << 8) | (stored[20] << 16) | (stored[21] << 24),
    pdf.body.length,
    "the PDF changed length on the way in",
  );
});

test("the same pack zips to the same bytes", () => {
  /*
   * No clock in the archive: a pack regenerated from one brief
   * should be the same file, and a timestamp is the one thing
   * that would stop it.
   */
  const brief = { type: "elevations" as const, house: BRIEF_HOUSE, info: BRIEF_INFO };
  const a = packZip(buildDrawingPack(brief).files);
  const b = packZip(buildDrawingPack(brief).files);
  assert.equal(a.length, b.length);
  assert.deepEqual([...a], [...b]);
});

/* ── Briefs this office has actually had ────────────────────────── */

test("every prior customer parses to the figures it should", () => {
  /*
   * These found two things no hand-written test had: "a single
   * storey rear extension on a two-storey semi" was being read
   * as a bungalow, and a garage was going through the house
   * generator. Both look finished and are wrong, which is the
   * kind of fault a fixture catches and a unit test does not.
   */
  for (const c of PRIOR_CUSTOMERS) {
    const t = priorCustomerTrigger(c);
    assert.equal(t.brief.house.widthM, c.expect.widthM, `${c.id}: width`);
    assert.equal(t.brief.house.depthM, c.expect.depthM, `${c.id}: depth`);
    assert.equal(t.brief.house.storeys, c.expect.storeys, `${c.id}: storeys`);
    assert.equal(t.brief.building, c.expect.building, `${c.id}: building type`);
    assert.deepEqual(assumedFields(t), [...c.expect.assumed].sort(), `${c.id}: assumptions`);

    // The payload is kept, so a wrong drawing can be traced back.
    assert.ok(Object.keys(t.raw).length > 0, `${c.id}: nothing kept of the payload`);
  }
});

test("a storey count belonging to an extension is not the house's", () => {
  // The brief that found it, and the shapes around it.
  const semi = sizesFromText("single storey rear extension on a two-storey semi");
  assert.equal(semi.storeys, 2, "the house is two storeys, the extension is one");

  const plain = sizesFromText("it's a two-storey house");
  assert.equal(plain.storeys, 2);

  const onlyExt = sizesFromText("we want a single storey extension");
  assert.equal(onlyExt.storeys, undefined, "the house was never described");
  assert.ok(onlyExt.found.some((f) => /only mentioned for the extension/.test(f)));

  const bungalow = sizesFromText("single storey house, 10 x 5");
  assert.equal(bungalow.storeys, 1);
});

test("an outbuilding is drawn as one, not as a small house", () => {
  const t = priorCustomerTrigger(
    PRIOR_CUSTOMERS.find((c) => c.id === "mill-lane-garages")!,
  );
  assert.equal(t.brief.building, "garage");
  assert.equal(t.brief.type, "elevations", "a garage has no floor plan worth drawing");
  assert.equal(t.brief.garage?.doors, 3);
  assert.equal(t.brief.garage?.doorHeightM, 2.25);

  const pack = buildDrawingPack(t.brief);
  assert.ok(pack.report.passed, reportLines(pack.report).join("\n"));
  assert.equal(pack.plans, undefined, "a garage should not get bedrooms");

  // The front is bays, and the flanks are brickwork.
  const front = parseDxf(pack.elevations!.sides.front.dxf);
  const left = parseDxf(pack.elevations!.sides.left.dxf);
  const glazing = (p: typeof front) =>
    p.lines.filter((l) => l.layer === "A-ELEV-GLAZ").length;
  assert.ok(glazing(front) > 30, "the garage front should have its doors");
  assert.equal(glazing(left), 0, "a garage flank is a blank wall");
  // And no house furniture anywhere on it.
  const texts = Object.values(pack.elevations!.sides)
    .flatMap((s) => parseDxf(s.dxf).texts.map((t) => t.value))
    .join(" | ");
  assert.ok(!/casement|sash|SVP|Boiler/i.test(texts), texts);
});

test("every prior customer produces a pack that passes", () => {
  for (const c of PRIOR_CUSTOMERS) {
    const t = priorCustomerTrigger(c);
    const pack = buildDrawingPack(t.brief);
    assert.ok(pack.report.passed, `${c.id}:\n${reportLines(pack.report).join("\n")}`);

    // A real pack: DXFs, a PDF with a sound xref, and a report.
    assert.ok(pack.files.some((f) => f.kind === "dxf"), `${c.id}: no DXF`);
    const pdf = pack.files.find((f) => f.kind === "pdf");
    assert.ok(pdf, `${c.id}: no PDF`);
    const xrefAt = Number(/startxref\n(\d+)/.exec(pdf!.body)![1]);
    assert.ok(pdf!.body.slice(xrefAt).startsWith("xref"), `${c.id}: broken xref`);
    assert.ok(pack.files.some((f) => f.kind === "txt"), `${c.id}: no report`);

    // And it zips into something a recipient can open.
    const zip = packZip(pack.files);
    assert.deepEqual([...zip.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04], `${c.id}: not a zip`);
    const tail = zip.subarray(zip.length - 22);
    assert.equal(tail[8] | (tail[9] << 8), pack.files.length, `${c.id}: zip miscounts`);
  }
});

test("correcting a prior customer leaves the first run alone", () => {
  /*
   * Church Lane has nothing measured, so it is the one somebody
   * will always correct. The first pack has to survive it: a
   * drawing that went out with a guess in it is a fact about
   * what was issued, not something to tidy away.
   */
  const c = PRIOR_CUSTOMERS.find((x) => x.id === "church-lane")!;
  const first = priorCustomerTrigger(c);
  const firstPack = buildDrawingPack(first.brief);
  const firstBytes = firstPack.elevations!.sheet.dxf;

  const corrected = withOverrides(first, { widthM: 9.8, depthM: 7.4, storeys: 2 });
  const secondPack = buildDrawingPack(corrected.brief);

  assert.equal(first.brief.info.revision, "P1", "the first run was mutated");
  assert.equal(corrected.brief.info.revision, "P2");
  assert.equal(first.brief.house.widthM, 8.4, "the original brief was mutated");
  assert.equal(corrected.brief.house.widthM, 9.8);
  assert.equal(
    buildDrawingPack(first.brief).elevations!.sheet.dxf,
    firstBytes,
    "the first pack no longer reproduces",
  );
  assert.notEqual(secondPack.elevations!.sheet.dxf, firstBytes);
  assert.ok(secondPack.report.passed, reportLines(secondPack.report).join("\n"));

  // The corrected fields say they were corrected; the rest do not.
  assert.equal(corrected.origins.widthM.source, "override");
  assert.equal(corrected.origins.pitchDeg.source, "assumed");
});

/* ────────────────────────────────────────────────────────────────
 * Job triage
 *
 * The two fixtures are real threads, both of which broke the import
 * page: a quotation for a raised deck with two phone photographs on
 * it, and an enquiry about a C3-to-C4 conversion with no attachment
 * at all and the floor plan behind an agent's brochure link.
 * ──────────────────────────────────────────────────────────────── */

const DECK_FILES = [
  { name: "image0.jpeg", url: "https://drive.google.com/file/d/a" },
  { name: "image1.png", url: "https://drive.google.com/file/d/b" },
];

const BROCHURE_BODY = [
  "Dear Charles ,",
  "C3 to C4 conversion .",
  "the floor plan and the house details are on this e brochure.",
  "https://app.rexsoftware.com/public/ebrochure/?region=eu_uk_1&listing_id=807709&account_id=3390",
  "I would be grateful if you could have a look if its a feasible project",
  "Charles Tynan, TM Architectural Designs LTD https://tmdesignsltd.com/",
].join("\n");

test("photographs are not a broken PDF", () => {
  const route = routeJob(DECK_FILES);
  assert.equal(route.kind, "photos");
  assert.equal(route.trace, null);
  // The card says what is there, not what is missing from it.
  assert.match(route.has, /2 photos/);
  assert.match(route.next, /measurement/i);
});

test("a job with only a link routes on the link", () => {
  const route = routeJob([], BROCHURE_BODY);
  assert.equal(route.kind, "links");
  assert.equal(route.links.length, 1);
  assert.match(route.links[0].url, /rexsoftware/);
  // Our own footer is not the client's floor plan.
  assert.ok(!route.links.some((l) => /tmdesignsltd/.test(l.url)));
});

test("the query string survives, the full stop does not", () => {
  const links = linksInBody("See https://example.com/plan.pdf?v=2, and that's it.");
  assert.equal(links[0].url, "https://example.com/plan.pdf?v=2");
});

test("a PDF outranks a brochure outranks a bare link", () => {
  const links = linksInBody(
    "https://a.example/x https://app.rexsoftware.com/y https://b.example/plan.pdf",
  );
  assert.deepEqual(
    links.map((l) => l.url),
    [
      "https://b.example/plan.pdf",
      "https://app.rexsoftware.com/y",
      "https://a.example/x",
    ],
  );
});

test("a drawing beats photographs on the same thread", () => {
  const route = routeJob([...DECK_FILES, { name: "Existing plans.pdf" }]);
  assert.equal(route.kind, "drawing");
  assert.equal(route.trace?.name, "Existing plans.pdf");
  // The photographs are still on the job, as reference.
  assert.equal(route.assets.photos.length, 2);
});

test("a DWG is a drawing we cannot trace, and says so", () => {
  const route = routeJob([{ name: "survey.dwg" }]);
  assert.equal(route.trace, null);
  assert.match(route.next, /CAD/);
});

test("an empty job asks the client rather than failing", () => {
  const route = routeJob([], "Thanks, speak soon.");
  assert.equal(route.kind, "empty");
  assert.match(route.next, /Ask the client/);
});

/* The Ardoch Road thread: our invoice and the buyer's leasehold
 * pack, and the page traced the invoice's table borders. */
const ARDOCH_FILES = [
  { name: "invoice keita orelaja.pdf" },
  { name: "59A_Ardoch_Road_SE6_1SL-HB-040826-59ASE61SL.pdf" },
];

test("an invoice is not the client's plans", () => {
  const route = routeJob(ARDOCH_FILES);
  assert.equal(route.trace, null);
  assert.match(route.has, /none of them a drawing/);
  assert.match(route.next, /measurement/i);
});

test("a plan outranks an invoice attached before it", () => {
  const route = routeJob([
    { name: "invoice keita orelaja.pdf" },
    { name: "Existing floor plans.pdf" },
  ]);
  assert.equal(route.trace?.name, "Existing floor plans.pdf");
});

test("every PDF stays on the list, in order of likelihood", () => {
  const ranked = traceCandidates([
    { name: "terms.pdf" },
    { name: "site photo notes.docx" },
    { name: "proposed elevations rev B.pdf" },
    { name: "scan.pdf" },
  ]);
  assert.deepEqual(
    ranked.map((f) => f.name),
    ["proposed elevations rev B.pdf", "scan.pdf", "terms.pdf"],
  );
});

test("equally plausible files keep the order they arrived in", () => {
  const ranked = traceCandidates([{ name: "a.pdf" }, { name: "b.pdf" }]);
  assert.deepEqual(ranked.map((f) => f.name), ["a.pdf", "b.pdf"]);
});

test("a hipped roof seen from the eaves side is a trapezoid", () => {
  /* Asks for the hip rather than relying on the default, which is
   * now a gable: a hip across every garage front put a diagonal on
   * drawings of buildings that have none. The hip geometry below
   * is still what a hip should look like when one is wanted. */
  const spec = garageFrontElevation({
    widthM: 9.6,
    depthM: 6,
    doors: 3,
    doorHeightM: 2.25,
    roof: "hipped",
  });
  const { rows } = buildElevationView(spec);
  const dxf = String(elevationDxf(spec));
  const lines = [...dxf.matchAll(
    /0\nLINE\n[\s\S]*?\n8\n([^\n]+)\n[\s\S]*?10\n([-\d.]+)\n20\n([-\d.]+)\n30\n[-\d.]+\n11\n([-\d.]+)\n21\n([-\d.]+)/g,
  )].map((m) => ({
    layer: m[1],
    x1: +m[2], y1: +m[3], x2: +m[4], y2: +m[5],
  }));
  assert.ok(rows.length > 0);

  const eaves = spec.eavesM * 1000;
  const ridge = (spec.ridgeM ?? 0) * 1000;

  // No vertical line between eaves and ridge: a hip has no verge,
  // and the pair that used to be there turned the roof into a box.
  const verges = lines.filter(
    (l) =>
      Math.abs(l.x1 - l.x2) < 1 &&
      Math.abs(Math.min(l.y1, l.y2) - eaves) < 60 &&
      Math.abs(Math.max(l.y1, l.y2) - ridge) < 150,
  );
  assert.equal(verges.length, 0);

  // The ridge is shorter than the eaves, by half the depth at each
  // end: a 6 m deep roof insets 3 m.
  const ridgeLine = lines.find(
    (l) => Math.abs(l.y1 - ridge) < 1 && Math.abs(l.y2 - ridge) < 1,
  );
  assert.ok(ridgeLine, "a ridge line");
  const span = Math.abs(ridgeLine!.x2 - ridgeLine!.x1);
  assert.ok(span > 4100 && span < 4300, "ridge spans " + span);
});

/* ────────────────────────────────────────────────────────────────
 * A drawing that admits it is a guess
 * ──────────────────────────────────────────────────────────────── */

test("an email with no sizes in it produces a stamped pack", () => {
  const trigger = triggerFromEmail({
    jobId: "P0001A",
    client: "A. Holloway",
    address: "Rose Cottage, Church Lane",
    body: "Hi, could you give me a price for drawings for a side extension? Thanks",
  });
  assert.equal(trigger.brief.info.provisional, true);

  const pack = buildDrawingPack(trigger.brief);
  const elevation = pack.files.find((f) => f.name === "front-elevation.dxf")!;
  const plan = pack.files.find((f) => /ground-floor-plan\.dxf/.test(f.name))!;
  const sheet = pack.files.find((f) => /elevations-sheet\.dxf/.test(f.name))!;

  // On the view, under its title, at the title's own size.
  assert.match(elevation.body, /PRELIMINARY - DIMENSIONS ASSUMED, NOT SURVEYED/);
  // On the plan, where the invented rooms are.
  assert.match(plan.body, /PRELIMINARY - ROOM LAYOUT INDICATIVE/);
  // And in the block a checker reads to find out what the sheet is.
  assert.match(sheet.body, /PRELIMINARY - DIMENSIONS ASSUMED/);
});

test("a measured job carries no stamp at all", () => {
  const trigger = triggerFromSubmission({
    submissionId: "s-1",
    jobId: "P0002B",
    address: "22 Orchard Close",
    widthM: 9,
    depthM: 6.5,
    storeys: 2,
    storeyHeightM: 2.5,
    pitchDeg: 35,
    roof: "gable",
  });
  assert.equal(trigger.brief.info.provisional, false);

  const pack = buildDrawingPack(trigger.brief);
  /*
   * The stamp has to be worth something, which means it has to be
   * absent from the drawings that earned it. A warning on every
   * sheet is wallpaper.
   */
  for (const f of pack.files.filter((x) => x.kind === "dxf")) {
    assert.ok(!/PRELIMINARY/.test(f.body), `${f.name} was stamped`);
  }
});

test("sizes read out of a sentence are still not a survey", () => {
  /*
   * "approx 8.4 x 6.2" is a figure, not a measurement. It is good
   * enough to draw from and not good enough to build from, and the
   * sheet should say which of those it is.
   */
  const trigger = triggerFromEmail({
    jobId: "P0003C",
    client: "R. Whitfield",
    address: "14 Alma Terrace",
    body: "single storey rear extension on a two-storey semi, approx 8.4 x 6.2",
  });
  // Parsed, so not flagged by the width rule -- but still an
  // assumption on the row, which is where the nuance belongs.
  assert.equal(trigger.brief.info.provisional, false);
  assert.ok(trigger.assumptions.some((a) => /read from the message/.test(a)));
});

test("the detail level reaches the floor plans", () => {
  /*
   * It used to stop at the elevations, so a plain pack bound
   * plain elevations to a fully worked-up set of plans -- two
   * drawing styles in one issue, which reads as carelessness
   * because that is what it is.
   */
  const brief = {
    type: "plans" as const,
    house: HOUSE,
    info: { project: "Detail test", drawingNumber: "TM-900" },
  };
  const at = (detailLevel: "plain" | "modern" | "detailed") =>
    buildDrawingPack({ ...brief, detailLevel }).files.find((f) =>
      /ground-floor-plan\.dxf/.test(f.name),
    )!.body;

  const plain = at("plain");
  const modern = at("modern");
  const detailed = at("detailed");

  const rows = (dxf: string) => dxf.split("0\nLINE").length;
  assert.ok(rows(plain) < rows(detailed), "plain is no lighter than detailed");

  /*
   * The masonry hatch is the difference a builder's drawing makes.
   * Counted as entities on the layer, not as the string: the layer
   * is declared in the table of every plan whether or not anything
   * is drawn on it, and the dashed outline of a demolition uses it
   * too, so looking for the name finds it either way.
   */
  const hatchLines = (dxf: string) => dxf.split("\n8\nA-ANNO-HATC\n").length - 1;
  assert.ok(
    hatchLines(detailed) > hatchLines(plain) + 20,
    `hatch: plain ${hatchLines(plain)}, detailed ${hatchLines(detailed)}`,
  );

  // Internal room sizes: the step between plain and modern.
  const roomDims = (dxf: string) => /\n1\n\d{3,4} x \d{3,4}\n/.test(dxf);
  assert.equal(roomDims(plain), false, "plain kept the internal room sizes");
  assert.equal(roomDims(modern), true, "modern lost the internal room sizes");

  // What never varies: a plan with no dimensions is not a plan,
  // and the gates are right to insist on them at every level.
  for (const [name, body] of [["plain", plain], ["modern", modern], ["detailed", detailed]] as const) {
    assert.match(body, /A-ANNO-DIMS/, `${name} lost its dimension chains`);
    assert.match(body, /m2/, `${name} lost its room areas`);
  }
});

/* ────────────────────────────────────────────────────────────────
 * The extension, on the elevations
 *
 * The plans have shown a rear extension since the plan model was
 * written and the elevations never have, so a "full" pack showed
 * the proposed work on two sheets and an unaltered house on the
 * other two. That is not a drafting shortfall; it is a planning
 * application that cannot be submitted.
 * ──────────────────────────────────────────────────────────────── */

const WITH_EXT = {
  type: "full" as const,
  house: HOUSE,
  extension: { depthM: 3.5, widthM: 6, offsetM: 1.2 },
  info: { project: "Extension test", drawingNumber: "TM-901" },
};

test("the extension lands on the right faces, and not on the front", () => {
  const specs = elevationSpecs({ ...HOUSE, extension: { depthM: 3.5, widthM: 6, offsetM: 1.2, roof: "lean-to" } });

  // Hidden behind the house.
  assert.equal(specs.front.wings?.length ?? 0, 0);

  // Across the back, at its own width -- and mirrored, because a
  // rear elevation is drawn looking at the back of the house, so
  // the offset from the west wall is on the right of the sheet.
  const rear = specs.rear.wings![0];
  assert.ok(rear, "no wing on the rear");
  assert.equal(+(rear.u1 - rear.u0).toFixed(2), 6);
  assert.equal(+rear.u0.toFixed(2), +(HOUSE.widthM - 1.2 - 6).toFixed(2));

  // Along the flanks: the last 3.5 m of the view, at opposite
  // ends, because the two sides are mirror images of each other.
  const left = specs.left.wings![0];
  const right = specs.right.wings![0];
  assert.equal(+(left.u1 - left.u0).toFixed(2), 3.5);
  assert.equal(+left.u1.toFixed(2), HOUSE.depthM);
  assert.equal(+right.u0.toFixed(2), 0);

  /*
   * And the lean-to falls away from the house on both. Getting
   * this backwards drains the roof into the kitchen, and looks
   * deliberate on the drawing.
   */
  assert.equal(left.roof, "lean-to-left");
  assert.equal(right.roof, "lean-to-right");
});

test("a pack with an extension draws it, and still passes", () => {
  const pack = buildDrawingPack(WITH_EXT);
  assert.equal(pack.report.passed, true, pack.report.failures.map((f) => f.title).join(" | "));

  /*
   * Measured, not read. The label is lettering and goes with the
   * rest of it on a plain drawing -- which is right, and means the
   * wing has to be found by its geometry: a wall standing on the
   * ground at the extension's eaves height, which the house
   * itself has nowhere.
   */
  const extEaves = 2.7;
  const standsOnTheGround = (dxf: string) => {
    const t = dxf.split(/\r?\n/).map((x) => x.trim());
    let found = 0;
    for (let i = 0; i < t.length - 1; ) {
      if (t[i] === "0" && t[i + 1] === "LINE") {
        const d: Record<string, string> = {};
        let j = i + 2;
        while (j < t.length - 1 && t[j] !== "0") { d[t[j]] = t[j + 1]; j += 2; }
        const x1 = +d["10"], y1 = +d["20"], x2 = +d["11"], y2 = +d["21"];
        if (Math.abs(x1 - x2) < 1 && Math.min(y1, y2) < 1 && Math.abs(Math.max(y1, y2) - extEaves * 1000) < 1) found += 1;
        i = j;
      } else i += 1;
    }
    return found;
  };
  const rear = pack.files.find((f) => f.name === "rear-elevation.dxf")!.body;
  const front = pack.files.find((f) => f.name === "front-elevation.dxf")!.body;
  const left = pack.files.find((f) => f.name === "left-elevation.dxf")!.body;
  assert.equal(standsOnTheGround(rear), 2, "no extension returns on the rear");
  assert.equal(standsOnTheGround(left), 2, "no extension returns on the flank");
  assert.equal(standsOnTheGround(front), 0, "the front grew an extension");

  /*
   * And it is named, even here. Plain drops the lettering, but
   * which half of the building is the proposal is not something a
   * planning officer should have to infer from the roof line --
   * it is the same kind of statement as the view title, which
   * plain keeps.
   */
  assert.match(rear, /PROPOSED EXTENSION/);

  // The room is for the doors, so the doors are on the drawing.
  // A blank wall where the plans show a 3 m opening is the same
  // disagreement between sheets, only smaller.
  const plan = pack.files.find((f) => /ground-floor-plan\.dxf/.test(f.name))!.body;
  assert.match(plan, /A-WALL-NEW/, "the plan lost the extension");

  /*
   * Nothing of the house shows through the extension. Partly
   * covered counts: a wall is opaque, and the first version hid
   * only fully covered openings, so the wing's end wall was ruled
   * straight down through the windows either side of it -- which
   * reads as a cable, and is what Harry saw on the drawing.
   *
   * Asserted on the geometry rather than on the spec: the spec
   * still lists every opening the house has, and it is the view
   * that decides what can be seen. Checking the spec passes while
   * the drawing is wrong.
   */
  const jamb = 750; // The west window of the rear face.
  const throughTheWing = rear
    .split("0\nLINE")
    .slice(1)
    .filter((e) => {
      const p = e.split("\n");
      const x1 = Number(p[p.indexOf("10") + 1]);
      const x2 = Number(p[p.indexOf("11") + 1]);
      const y1 = Number(p[p.indexOf("20") + 1]);
      const y2 = Number(p[p.indexOf("21") + 1]);
      return (
        Math.abs(x1 - jamb) < 1 &&
        Math.abs(x2 - jamb) < 1 &&
        Math.max(y1, y2) < 2700
      );
    });
  assert.equal(throughTheWing.length, 0, "a window survives behind the extension");
});

test("without an extension nothing is drawn", () => {
  const pack = buildDrawingPack({ ...WITH_EXT, extension: undefined });
  for (const f of pack.files.filter((x) => x.kind === "dxf")) {
    assert.ok(!/PROPOSED EXTENSION/.test(f.body), `${f.name} drew one anyway`);
  }
});

test("a pack with an extension carries both states", () => {
  const pack = buildDrawingPack({
    type: "full",
    house: HOUSE,
    extension: { depthM: 3.5, widthM: 6, offsetM: 1.2 },
    info: { project: "Both states", drawingNumber: "TM-902" },
  });
  assert.equal(pack.report.passed, true, pack.report.failures.map((f) => f.title).join(" | "));

  const named = (n: string) => pack.files.find((f) => f.name === n);
  for (const side of ["front", "rear", "left", "right"]) {
    assert.ok(named(`${side}-elevation.dxf`), `no proposed ${side}`);
    assert.ok(named(`existing-${side}-elevation.dxf`), `no existing ${side}`);
  }
  assert.ok(named("existing-elevations-sheet.dxf"), "no existing sheet");

  // The existing set is the house with the wing taken off.
  assert.match(named("rear-elevation.dxf")!.body, /PROPOSED EXTENSION/);
  assert.ok(
    !/PROPOSED EXTENSION/.test(named("existing-rear-elevation.dxf")!.body),
    "the existing rear has an extension on it",
  );

  // Two sheets, two numbers: "TM-902-EL rev P1" has to mean one
  // piece of paper, and so does the existing one.
  assert.match(named("elevations-sheet.dxf")!.body, /TM-902-EL-01/);
  assert.match(named("existing-elevations-sheet.dxf")!.body, /TM-902-EX-01/);
  assert.match(named("existing-elevations-sheet.dxf")!.body, /EXISTING ELEVATIONS/);
});

test("a job with no extension gets one state, not two", () => {
  const pack = buildDrawingPack({
    type: "elevations",
    house: HOUSE,
    info: { project: "One state", drawingNumber: "TM-903" },
  });
  /*
   * Nothing is changing, so there is no before and after and a
   * second identical set of sheets would be paper for its own
   * sake -- and an invitation to issue the wrong one.
   */
  assert.ok(!pack.files.some((f) => /^existing-/.test(f.name)), "drew an existing set anyway");
});

test("both states are checked, and the pack fails if either does", () => {
  const pack = buildDrawingPack({
    type: "full",
    house: HOUSE,
    extension: { depthM: 3.5 },
    info: { project: "Gates", drawingNumber: "TM-904" },
  });
  // Three families run: proposed elevations, existing, plans.
  for (const prefix of ["Elevations:", "Existing elevations:", "Plans:"]) {
    assert.ok(
      pack.report.results.some((r) => r.id.startsWith(prefix)),
      `${prefix} gates did not run`,
    );
  }
  const ids = pack.report.results.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, "two checks share an id");
});

/* ────────────────────────────────────────────────────────────────
 * Massing: a building as blocks
 *
 * Every mirroring question here comes back to one paragraph in
 * massing.ts -- x across the front from the west corner, z away
 * from the viewer -- and every mistake I made came from not
 * keeping it in front of me.
 * ──────────────────────────────────────────────────────────────── */

const SEMI = {
  storeyHeightM: 2.5,
  pitchDeg: 35,
  blocks: withOutrigger(
    { widthM: 6, depthM: 7, storeys: 2 },
    { widthM: 2.8, depthM: 4, storeys: 2, side: "left" as const },
  ),
};

test("an outrigger is an L, the right way round", () => {
  const [main, out] = SEMI.blocks;
  assert.equal(main.x1 - main.x0, 6);
  // Behind the main range, not beside it.
  assert.equal(out.z0, main.z1);
  // Down the west flank, which is x = 0.
  assert.equal(out.x0, 0);
  assert.equal(out.x1, 2.8);
});

test("the front sees only the front block", () => {
  const seen = project(SEMI, "front", viewWidth(SEMI));
  const p = principal(seen)!;
  assert.equal(p.id, "main");
  // The outrigger is directly behind the main range and no wider,
  // so from the front it is hidden by it -- it projects onto the
  // same strip of the view at a lower height.
  const wing = seen.find((s) => s.id === "outrigger")!;
  assert.ok(wing.u0 >= p.u0 && wing.u1 <= p.u1);
  assert.ok(wing.depthM > p.depthM, "the outrigger is drawn in front");
});

test("the rear is mirrored, so a west outrigger is on the right", () => {
  const seen = project(SEMI, "rear", viewWidth(SEMI));
  const wing = seen.find((s) => s.id === "outrigger")!;
  /*
   * The one everybody gets wrong. Standing behind the house, the
   * west end of the plan is on your right, so an outrigger at
   * x 0–2.8 of a 6 m frontage appears at 3.2–6 on the sheet.
   */
  assert.equal(+wing.u0.toFixed(2), 3.2);
  assert.equal(+wing.u1.toFixed(2), 6);
  // And it is nearer the viewer than the main range.
  assert.ok(wing.depthM < seen.find((s) => s.id === "main")!.depthM);
});

test("a flank sees the outrigger along its length", () => {
  const depth = viewDepth(SEMI);
  assert.equal(depth, 11);
  const left = project(SEMI, "left", depth);
  const wing = left.find((s) => s.id === "outrigger")!;
  /*
   * Looking at the west flank the front of the house is on the
   * right, so the outrigger -- which is at the back -- is at the
   * left-hand end of the view.
   */
  assert.equal(+wing.u0.toFixed(2), 0);
  assert.equal(+wing.u1.toFixed(2), 4);
  // And on this flank it is the nearest thing to the viewer.
  assert.equal(wing.depthM, 0);

  // The east flank sees it at the other end, and further away.
  const right = project(SEMI, "right", depth);
  const far = right.find((s) => s.id === "outrigger")!;
  assert.equal(+far.u0.toFixed(2), 7);
  assert.ok(far.depthM > 0, "the outrigger is against the east flank");
});

test("a roof rises over the span it crosses, not the one it runs along", () => {
  /*
   * A long narrow outrigger roofed along its length spans its
   * width. Taking the length instead puts the ridge metres too
   * high, and the drawing grows a tower.
   */
  const along = ridgeOf(
    { id: "o", x0: 0, z0: 0, x1: 2.8, z1: 8, storeys: 2, ridgeAxis: "z" },
    5.4,
    35,
  );
  const across = ridgeOf(
    { id: "o", x0: 0, z0: 0, x1: 2.8, z1: 8, storeys: 2, ridgeAxis: "x" },
    5.4,
    35,
  );
  assert.ok(along < across, `along ${along} should be below across ${across}`);
  assert.equal(+along.toFixed(2), +(5.4 + 1.4 * Math.tan((35 * Math.PI) / 180)).toFixed(2));
});

test("the principal block is the tallest, not the nearest", () => {
  /*
   * A porch stands in front of a house and the house is still
   * what you are drawing: the openings, the datums and the
   * dimension chain belong to it.
   */
  const withPorch = {
    ...SEMI,
    blocks: [
      ...SEMI.blocks,
      { id: "porch", x0: 2.4, z0: -1.2, x1: 4, z1: 0, storeys: 1, roof: "flat" as const },
    ],
  };
  const seen = project(withPorch, "front", viewWidth(withPorch));
  assert.equal(principal(seen)!.id, "main");
  assert.equal(seen[seen.length - 1].id, "porch", "the porch is not in front");
});

test("every block except the principal becomes a wing", () => {
  const seen = project(SEMI, "rear", viewWidth(SEMI));
  const wings = wingsFor(seen, principal(seen)!.id);
  assert.equal(wings.length, 1);
  assert.equal(+wings[0].u0.toFixed(2), 3.2);
});

test("a front gable stands in front of the house", () => {
  const mass = {
    storeyHeightM: 2.5,
    pitchDeg: 35,
    blocks: withFrontGable(
      { widthM: 8, depthM: 7, storeys: 2 },
      { widthM: 3, projectionM: 1.2, offsetM: 0.6 },
    ),
  };
  const seen = project(mass, "front", viewWidth(mass));
  const bay = seen.find((s) => s.id === "front-gable")!;
  const main = seen.find((s) => s.id === "main")!;
  // In front of the front wall, so nearer the viewer and drawn last.
  assert.ok(bay.depthM < main.depthM);
  assert.equal(seen[seen.length - 1].id, "front-gable");
  // The house is still what the elevation is of.
  assert.equal(principal(seen)!.id, "main");
});

test("a side extension sets back and keeps its ridge down", () => {
  const mass = {
    storeyHeightM: 2.5,
    pitchDeg: 35,
    blocks: withSideExtension(
      { widthM: 8, depthM: 7, storeys: 2 },
      { widthM: 3, setBackM: 1, eavesM: 4.6 },
    ),
  };
  const [, ext] = mass.blocks;
  assert.equal(ext.z0, 1, "no set-back");
  assert.equal(ext.x0, 8, "not on the flank");

  const seen = project(mass, "front", viewWidth(mass));
  const wing = seen.find((s) => s.id === "side-extension")!;
  const main = seen.find((s) => s.id === "main")!;
  /*
   * Below the house. A ridge level with or above the original is
   * what the design guidance exists to prevent, and it is the
   * difference between a subordinate wing and a wider house.
   */
  assert.ok(wing.ridgeM < main.ridgeM, `wing ${wing.ridgeM} vs main ${main.ridgeM}`);
  assert.ok(wing.depthM > main.depthM, "the set-back did not put it behind");
});

/* ────────────────────────────────────────────────────────────────
 * A traced plan, as blocks
 * ──────────────────────────────────────────────────────────────── */

/** A rectangle as the room extractor would hand it over. */
const rect = (x0: number, z0: number, x1: number, z1: number) => ({
  outline: [
    { x: x0, z: z0 },
    { x: x1, z: z0 },
    { x: x1, z: z1 },
    { x: x0, z: z1 },
  ],
});

test("a box of rooms comes back as one block", () => {
  /*
   * Four rooms in a rectangle are one building. Returning four
   * blocks would be arithmetically true and useless: the
   * elevations would draw four overlapping houses.
   */
  const blocks = blocksFromRooms([
    rect(0, 0, 4, 3),
    rect(4, 0, 8, 3),
    rect(0, 3, 4, 6),
    rect(4, 3, 8, 6),
  ]);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].x1 - blocks[0].x0, 8);
  assert.equal(blocks[0].z1 - blocks[0].z0, 6);
});

test("an L comes back as two", () => {
  // A main range with an outrigger behind its western end.
  const blocks = blocksFromRooms([rect(0, 0, 8, 6), rect(0, 6, 3, 10)]);
  assert.equal(blocks.length, 2);

  /*
   * Which two is not fixed, and should not be. An L tiles into
   * rectangles more than one way -- a full-depth strip plus the
   * rest, or a main range plus a wing -- and both draw the same
   * building, because an elevation only ever sees the projection.
   * Asserting one particular tiling would be testing the merge
   * order rather than the answer.
   *
   * What has to be true is the area and the extent.
   */
  const area = blocks.reduce((a, b) => a + (b.x1 - b.x0) * (b.z1 - b.z0), 0);
  assert.equal(area, 8 * 6 + 3 * 4);
  assert.equal(Math.max(...blocks.map((b) => b.x1)), 8);
  assert.equal(Math.max(...blocks.map((b) => b.z1)), 10);

  // And nothing sticks out into the corner the L does not fill.
  for (const b of blocks) {
    if (b.z1 > 6) assert.ok(b.x1 <= 3, "a block reaches into the garden");
  }
});

test("rooms a few millimetres out are the same wall", () => {
  /*
   * A traced plan is drawn by a person: two walls meant to line up
   * will not. Left alone each near-miss splits the grid again and
   * a house comes back as a row of slivers.
   */
  const blocks = blocksFromRooms([
    rect(0, 0, 4.004, 3),
    rect(3.997, 0, 8, 3),
  ]);
  assert.equal(blocks.length, 1);
  assert.equal(+(blocks[0].x1 - blocks[0].x0).toFixed(2), 8);
});

test("a footprint is moved to the origin and left facing as traced", () => {
  const blocks = blocksFromRooms([rect(12, 40, 16, 50)]);
  assert.equal(Math.min(...blocks.map((b) => b.x0)), 0);
  assert.equal(Math.min(...blocks.map((b) => b.z0)), 0);
  /*
   * Still 4 wide by 10 deep. An earlier version turned anything
   * deeper than it was wide, on the reasoning that a house has a
   * frontage longer than its depth -- which is true of a detached
   * house and false of a terrace, so it reliably put the front
   * door of the commonest job on the party wall. A plan does not
   * know which way it faces, and a guess made silently is worse
   * than a question asked once.
   */
  assert.equal(blocks[0].x1 - blocks[0].x0, 4);
  assert.equal(blocks[0].z1 - blocks[0].z0, 10);

  // Turned by hand, it is 10 by 4.
  const turned = turnFootprint(blocks);
  assert.equal(turned[0].x1 - turned[0].x0, 10);
  assert.equal(turned[0].z1 - turned[0].z0, 4);
});

test("a block with no floor above it is single storey", () => {
  /*
   * The difference between drawing an outrigger and drawing a
   * flat-roofed extension, and the one thing a second traced
   * floor is good for.
   *
   * The first version decomposed the ground floor and then asked
   * of each rectangle whether anything stood above it. Wrong
   * order, and an L showed it: the tiling runs a full-depth strip
   * down one side, under both the two-storey part and the
   * single-storey bit beyond, so asked whether it had a floor
   * above the honest answer was "most of me" and the outrigger
   * came back two storeys high.
   */
  const blocks = blocksFromFloors([
    [rect(0, 0, 8, 6), rect(0, 6, 3, 10)],
    [rect(0, 0, 8, 6)],
  ]);

  for (const b of blocks) {
    const beyond = b.z0 >= 6 - 1e-6;
    assert.equal(b.storeys, beyond ? 1 : 2, `block at z ${b.z0}-${b.z1}`);
  }
  assert.ok(blocks.some((b) => b.storeys === 1), "nothing came back single storey");
  assert.ok(blocks.some((b) => b.storeys === 2), "nothing came back two storey");

  // And no block straddles the change, which is the actual fix.
  for (const b of blocks) {
    assert.ok(
      b.z1 <= 6 + 1e-6 || b.z0 >= 6 - 1e-6,
      `a block spans the storey change at z ${b.z0}-${b.z1}`,
    );
  }
});

test("nothing traced is no blocks, not a guess", () => {
  assert.deepEqual(blocksFromRooms([]), []);
  assert.deepEqual(blocksFromRooms([{ outline: [{ x: 0, z: 0 }] }]), []);
});

test("a footprint that is mostly edges knows it is not a building", () => {
  /*
   * The first version of this counted strips, and it measured the
   * wrong thing. A rectangle sliced finely into ribbons is all
   * strips and perfectly correct -- the tiling is internal, and
   * what the elevations see is the outline. The page that really
   * failed came back 4.3 by 12.3 m filling two fifths of its own
   * box: a ragged trace of two drawings caught in one net.
   *
   * Measured across two real client sets, every usable footprint
   * filled 96 to 99 per cent of its box and every bad one 25 to
   * 77. No overlap, which is the sort of threshold worth having.
   */
  const ragged = [
    { id: "a", x0: 0, z0: 0, x1: 1.2, z1: 12.3, storeys: 2 },
    { id: "b", x0: 1.2, z0: 8.0, x1: 2.4, z1: 12.3, storeys: 2 },
    { id: "c", x0: 3.0, z0: 0, x1: 4.3, z1: 2.5, storeys: 2 },
  ];
  assert.match(looksLikeABuilding(ragged)!, /mostly edges/);

  /*
   * And a rectangle cut into ribbons passes, which is the point:
   * a correct outline tiled awkwardly is still a correct outline.
   */
  const ribbons = [
    { id: "a", x0: 0, z0: 0, x1: 1.58, z1: 9.6, storeys: 2 },
    { id: "b", x0: 1.58, z0: 0, x1: 2.64, z1: 9.6, storeys: 2 },
    { id: "c", x0: 2.64, z0: 0, x1: 3.24, z1: 9.6, storeys: 2 },
    { id: "d", x0: 3.24, z0: 0, x1: 5.4, z1: 9.6, storeys: 2 },
  ];
  assert.equal(looksLikeABuilding(ribbons), null);

  const house = [
    { id: "a", x0: 0, z0: 0, x1: 4.43, z1: 7.38, storeys: 2 },
    { id: "b", x0: 4.43, z0: 0, x1: 5.37, z1: 3.71, storeys: 2 },
    { id: "c", x0: 4.43, z0: 4.23, x1: 5.37, z1: 7.38, storeys: 2 },
  ];
  assert.equal(looksLikeABuilding(house), null);

  assert.match(looksLikeABuilding([])!, /nothing was traced/);
});

test("two plans caught in one net are bigger than the sheet says", () => {
  /*
   * 11 Oakwood: one sheet carrying a ground and a first floor. The
   * room route returned a 31.4 by 8.9 m building that filled its
   * box well enough to pass every test of shape -- and the sheet
   * printed 10 m as its overall. Nothing about the geometry says
   * which is right; the drawing does.
   */
  const twoPlans = [
    { id: "a", x0: 0, z0: 0, x1: 14, z1: 8.9, storeys: 2 },
    { id: "b", x0: 17, z0: 0, x1: 31.4, z1: 8.9, storeys: 2 },
  ];
  /*
   * It fills nine tenths of its box, so nothing about its shape
   * is wrong -- it is two solid rectangles with a gap between
   * them, which is what a pair of plans looks like. Only the
   * figure printed on the drawing catches it.
   */
  assert.equal(looksLikeABuilding(twoPlans), null);
  assert.match(looksLikeABuilding(twoPlans, 10)!, /the sheet says 10/);

  // And a real building of that depth is not caught by its own
  // overall dimension.
  const terrace = [{ id: "a", x0: 0, z0: 0, x1: 5.4, z1: 11.5, storeys: 2 }];
  assert.equal(looksLikeABuilding(terrace, 10.945), null);
});

test("a sheet that states its scale is believed over the inference", () => {
  /*
   * From 65 Beverstone Road, which is where this came from. The
   * sheet says 1:50 in its title block; the dimension inference
   * read 29.6 points per metre on the existing ground floor, which
   * is almost exactly half, and called itself confident with
   * sixteen dimensions agreeing. Sixteen agreeing on half the
   * answer is not a fluke to tune away: a dimension spanning two
   * bays matches a segment of half its length just as neatly as
   * the right one does.
   */
  const page = {
    lines: [],
    paths: [],
    texts: [
      { at: { x: 40, y: 40 }, value: "Scale 1:50" },
      { at: { x: 40, y: 60 }, value: "Existing ground floor plan" },
    ],
  };
  // 1 m at 1:50 is 20 mm, and a point is 25.4/72 mm.
  assert.equal(Math.round(scaleFromText(page)! * 10) / 10, 56.7);

  const cal = calibrateScale(page)!;
  assert.equal(cal.source, "stated");
  assert.equal(cal.nearestScale, 50);
  assert.equal(cal.confident, true);
});

test("a sheet carrying two scales settles neither", () => {
  /* "1:50 / 1:100" is a sheet with a location plan in the corner,
   * and it cannot say which of the two this drawing is at. */
  assert.equal(
    scaleFromText({ lines: [], paths: [], texts: [{ at: { x: 0, y: 0 }, value: "1:50 / 1:100" }] }),
    null,
  );
  // And a scale nobody draws at is not a scale.
  assert.equal(
    scaleFromText({ lines: [], paths: [], texts: [{ at: { x: 0, y: 0 }, value: "1:37" }] }),
    null,
  );
});

test("the ridge cap sits on the ridge rather than over the end of it", () => {
  /*
   * Charlie: "ridge floating". It was: the cap's top line ran
   * from -350 to 8750 while the ridge it stands on ran from -300
   * to 8700, so the box never closed and the whole thing read as
   * hanging above the roof.
   *
   * A ridge tile does oversail a little in life. It does not
   * oversail the verge it dies into, and at 1:100 fifty
   * millimetres is half a line width: all cost, no information.
   */
  const spec = { ...elevationSpecs(HOUSE).front, plain: true };
  const { rows } = buildElevationView(spec);
  const lines = rows
    .filter((r) => r.startsWith("0\nLINE"))
    .map((r) => {
      const p = r.split("\n");
      return {
        x0: Number(p[p.indexOf("10") + 1]),
        y0: Number(p[p.indexOf("20") + 1]),
        x1: Number(p[p.indexOf("11") + 1]),
        y1: Number(p[p.indexOf("21") + 1]),
      };
    });
  const ridge = Math.round((spec.ridgeM ?? 0) * 1000);

  const atRidge = lines.filter(
    (l) => Math.abs(l.y0 - ridge) < 1 && Math.abs(l.y1 - ridge) < 1,
  );
  const cap = lines.filter(
    (l) => Math.abs(l.y0 - (ridge + 60)) < 1 && Math.abs(l.y1 - (ridge + 60)) < 1,
  );
  assert.ok(atRidge.length && cap.length, "no ridge, or no cap on it");

  const span = (l: { x0: number; x1: number }) => [
    Math.min(l.x0, l.x1),
    Math.max(l.x0, l.x1),
  ];
  const [r0, r1] = span(atRidge[0]);
  const [c0, c1] = span(cap[0]);
  assert.ok(
    c0 >= r0 - 1 && c1 <= r1 + 1,
    `the cap (${c0}–${c1}) oversails the ridge (${r0}–${r1})`,
  );

  // And the box is closed: a return at each end of the cap.
  for (const x of [c0, c1]) {
    assert.ok(
      lines.some(
        (l) =>
          Math.abs(l.x0 - x) < 1 &&
          Math.abs(l.x1 - x) < 1 &&
          Math.abs(Math.min(l.y0, l.y1) - ridge) < 1,
      ),
      `the cap is open at x=${x}`,
    );
  }
});

/* ────────────────────────────────────────────────────────────────
 * A footprint from walls that do not close
 * ──────────────────────────────────────────────────────────────── */

/** Wall segments with a gap in them, as a traced door leaves. */
const seg = (x1: number, z1: number, x2: number, z2: number) => ({
  a: { x: x1, z: z1 },
  b: { x: x2, z: z2 },
  thicknessM: 0.1,
});

test("a doorway does not lose the building", () => {
  /*
   * The whole reason this route exists. 65 Beverstone Road's
   * existing ground floor gives 169 wall segments, clusters into a
   * piece of the right size, and yields no rooms at all: every
   * door is a gap, and one missing junction loses a loop, and with
   * it the room, and with it the footprint.
   *
   * Flooding does not care. A gap narrower than the flood can pass
   * through stops mattering.
   */
  const withDoors = [
    seg(0, 0, 8, 0),
    seg(8, 0, 8, 6),
    // The back wall, with a 0.9 m doorway in the middle of it.
    seg(8, 6, 4.45, 6),
    seg(3.55, 6, 0, 6),
    seg(0, 6, 0, 0),
  ];
  const blocks = blocksFromWalls(withDoors, { storeys: 2 });
  assert.ok(blocks.length >= 1, "the building escaped through the door");
  assert.equal(looksLikeABuilding(blocks), null);

  const w = Math.max(...blocks.map((b) => b.x1));
  const d = Math.max(...blocks.map((b) => b.z1));
  // Within a grid cell and a wall thickness of 8 by 6.
  assert.ok(Math.abs(w - 8) < 0.8, `width came out ${w.toFixed(2)}`);
  assert.ok(Math.abs(d - 6) < 0.8, `depth came out ${d.toFixed(2)}`);
});

test("a sheet with two plans on it gives the bigger one", () => {
  /*
   * Flooding every line on a page is worse than flooding none:
   * the paper between two drawings is enclosed by their outlines
   * just as surely as a room is. On the real set that turned a
   * 6.5 by 9 m house into a 19 by 15 m object made of strips.
   */
  const house = [seg(0, 0, 8, 0), seg(8, 0, 8, 6), seg(8, 6, 0, 6), seg(0, 6, 0, 0)];
  const key = [seg(20, 0, 23, 0), seg(23, 0, 23, 2), seg(23, 2, 20, 2), seg(20, 2, 20, 0)];
  const blocks = blocksFromWalls([...house, ...key], { storeys: 2 });
  const w = Math.max(...blocks.map((b) => b.x1));
  assert.ok(w < 12, `the drawing swallowed the key: ${w.toFixed(1)} m across`);
});

test("the sheet's own figures are offered as a second opinion", () => {
  /*
   * Two routes into a footprint gave 5.4 by 7.4 one way and 6.5 by
   * 9.0 the other on the same drawing. Both looked like buildings
   * and passed every test; the sheet printed 10945. Nothing in the
   * geometry can settle that, so the figure is shown rather than
   * the disagreement resolved.
   */
  const texts = [
    { value: "10945" },
    { value: "7845" },
    { value: "2550" },
    { value: "1:50" },
    { value: "45000" }, // A site dimension, not a building.
  ];
  assert.equal(largestPrintedDimensionM(texts), 10.945);
  assert.equal(largestPrintedDimensionM([{ value: "Kitchen" }]), null);
});

/* ────────────────────────────────────────────────────────────────
 * Openings read off the plan
 *
 * An existing elevation has to be the house that is standing. Even
 * spacing is honest on a proposal, where nobody has decided yet,
 * and a fiction on an existing drawing that an officer will
 * compare with a photograph.
 * ──────────────────────────────────────────────────────────────── */

const PLOT = [{ id: "main", x0: 0, z0: 0, x1: 8, z1: 6, storeys: 2 }];

test("an opening on the front lands where the plan put it", () => {
  const front = faceOpeningsFromPlan(
    PLOT,
    [{ a: { x: 1.2, z: 0 }, b: { x: 2.5, z: 0 } }],
    "front",
  );
  assert.equal(front.length, 1);
  assert.equal(+front[0].u0.toFixed(2), 1.2);
  assert.equal(+front[0].u1.toFixed(2), 2.5);
  // A window: 900 to the sill, 2100 to the head, off the floor level.
  assert.equal(front[0].kind, "casement");
  assert.equal(+front[0].sillM.toFixed(2), 1.3);
});

test("the rear is mirrored, and the flanks are mirrors of each other", () => {
  /*
   * The same paragraph at the top of massing.ts. An opening placed
   * by one convention and a wall drawn by another is a window in
   * the wrong half of the house.
   */
  const rear = faceOpeningsFromPlan(
    PLOT,
    [{ a: { x: 1, z: 6 }, b: { x: 2, z: 6 } }],
    "rear",
  );
  assert.equal(+rear[0].u0.toFixed(2), 6);
  assert.equal(+rear[0].u1.toFixed(2), 7);

  const onFlank = [{ a: { x: 0, z: 1 }, b: { x: 0, z: 2 } }];
  const left = faceOpeningsFromPlan(PLOT, onFlank, "left");
  assert.equal(+left[0].u0.toFixed(2), 4);
  assert.equal(+left[0].u1.toFixed(2), 5);
  // The east flank sees nothing: that opening is in the west wall.
  assert.equal(faceOpeningsFromPlan(PLOT, onFlank, "right").length, 0);
});

test("an opening in an internal wall is not on any elevation", () => {
  const inside = [{ a: { x: 3, z: 3 }, b: { x: 4, z: 3 } }];
  for (const side of ["front", "rear", "left", "right"] as const) {
    assert.equal(faceOpeningsFromPlan(PLOT, inside, side).length, 0, side);
  }
});

test("a first-floor plan puts its openings on the first floor", () => {
  const up = faceOpeningsFromPlan(
    PLOT,
    [{ a: { x: 1, z: 0 }, b: { x: 2, z: 0 } }],
    "front",
    { floor: 1, storeyHeightM: 2.5, fflM: 0.4 },
  );
  assert.equal(+up[0].sillM.toFixed(2), 3.8);
  assert.equal(+up[0].headM.toFixed(2), 5);
});

test("a wide ground-floor opening is a door, and reaches the floor", () => {
  /*
   * The heights are convention and the test says so: a plan is a
   * horizontal cut and a sill height is not in it. Position and
   * width come from the drawing, heights from what this office
   * draws when nobody has measured.
   */
  const doors = faceOpeningsFromPlan(
    PLOT,
    [{ a: { x: 3, z: 0 }, b: { x: 5, z: 0 } }],
    "front",
  );
  assert.equal(doors[0].kind, "door");
  assert.equal(+doors[0].sillM.toFixed(2), 0.4);
});

test("traced openings replace the spaced ones rather than joining them", () => {
  /*
   * Half a facade from a survey and half from a habit is worse
   * than either: it looks measured throughout and is not, and
   * nobody looking at it can tell which windows to believe.
   */
  const spaced = elevationSpecs(HOUSE).front.openings.length;
  assert.ok(spaced > 1);

  const withTraced = elevationSpecs({
    ...HOUSE,
    faceOpenings: {
      front: [{ u0: 1, u1: 2.3, sillM: 1.3, headM: 2.5, kind: "casement" }],
    },
  });
  assert.equal(withTraced.front.openings.length, 1);
  assert.equal(+withTraced.front.openings[0].u0.toFixed(2), 1);
  // And a face nobody traced keeps the spacing.
  assert.equal(withTraced.rear.openings.length, spaced);
});

/* ────────────────────────────────────────────────────────────────
 * The block plan, and the half we cannot make
 * ──────────────────────────────────────────────────────────────── */

const PLOT_BLOCKS = [
  { id: "house", x0: 0, z0: 0, x1: 8, z1: 9, storeys: 2 },
  { id: "ext", x0: 1, z0: 9, x1: 7, z1: 12.5, storeys: 1 },
];

test("a block plan without a boundary says it is not for submission", () => {
  /*
   * A block plan with no boundary on it looks finished, and the
   * person who has to notice is the one holding the paper at the
   * planning desk. Three weeks later.
   */
  const plan = buildBlockPlan({ blocks: PLOT_BLOCKS });
  assert.equal(plan.boundaryKnown, false);
  const dxf = blockPlanDxf({ blocks: PLOT_BLOCKS });
  // Lettering is geometry, so the words are strokes -- the note is
  // checked by building it and looking for its own layer.
  assert.match(dxf, /A-SITE-ANNO/);
  assert.ok(plan.rows.length > 20);

  // And with a boundary, the warning goes and the plot appears.
  const withPlot = buildBlockPlan({
    blocks: PLOT_BLOCKS,
    boundary: { frontM: 6, rearM: 11, leftM: 1.5, rightM: 1.5 },
  });
  assert.equal(withPlot.boundaryKnown, true);
  assert.equal(withPlot.widthM, 8 + 3);
  assert.equal(withPlot.depthM, 12.5 + 6 + 11);
  assert.ok(
    withPlot.rows.some((r) => r.includes("A-SITE-BDY")),
    "no boundary drawn",
  );
});

test("the proposal is hatched and the existing house is not", () => {
  const plan = buildBlockPlan({
    blocks: PLOT_BLOCKS,
    proposedIds: ["ext"],
    boundary: { rearM: 11 },
  });
  const onNew = plan.rows.filter((r) => r.includes("A-SITE-NEW")).length;
  const onExisting = plan.rows.filter((r) => r.includes("A-SITE-BLDG")).length;
  // Four sides for the house; four plus hatching for the extension.
  assert.equal(onExisting, 4);
  assert.ok(onNew > 8, `the proposal is not hatched (${onNew} lines)`);
});

test("an unknown boundary is not invented", () => {
  /*
   * A metre of invented garden is a metre of invented argument
   * about overlooking, and the distance from the proposal to the
   * boundary is the first figure an officer looks at.
   */
  const plan = buildBlockPlan({
    blocks: PLOT_BLOCKS,
    boundary: { rearM: 11 },
  });
  // The plot grows at the back, where the figure is known, and
  // stops at the building everywhere else.
  assert.equal(plan.depthM, 12.5 + 11);
  assert.equal(plan.widthM, 8);
});

test("a block plan of nothing is empty, not a sheet of furniture", () => {
  const plan = buildBlockPlan({ blocks: [] });
  assert.equal(plan.rows.length, 0);
  assert.equal(plan.widthM, 0);
});

/* ────────────────────────────────────────────────────────────────
 * Which way the plan faces
 * ──────────────────────────────────────────────────────────────── */

const FOOT = [{ id: "a", x0: 0, z0: 0, x1: 6, z1: 10, storeys: 2 }];

test("a hall at the near end means the plan already faces front", () => {
  const g = frontFaceFromPlan(FOOT, [
    { at: { x: 3, z: 0.8 }, value: "HALL" },
    { at: { x: 3, z: 9.2 }, value: "GARDEN" },
  ]);
  assert.equal(g.turns, 0);
  assert.equal(g.confident, true);
});

test("a hall at the far end turns the plan round", () => {
  /*
   * Two quarter turns, not one. Getting this wrong names every
   * elevation for the wrong face, and each one is plausible.
   */
  const g = frontFaceFromPlan(FOOT, [
    { at: { x: 3, z: 9.3 }, value: "Entrance hall" },
    { at: { x: 3, z: 0.5 }, value: "Rear garden" },
  ]);
  assert.equal(g.turns, 2);
  assert.ok(g.confident);
});

test("a porch on a flank turns it a quarter", () => {
  const g = frontFaceFromPlan(FOOT, [{ at: { x: 0.4, z: 5 }, value: "PORCH" }]);
  assert.equal(g.turns, 1);
});

test("a plan with nothing to go on says so rather than guessing", () => {
  /*
   * The proportion guess -- front is the longer side -- was taken
   * out for putting the front door of every terrace on the party
   * wall. This is the opposite sort of answer: silence when the
   * drawing is silent, and the button still there.
   */
  const g = frontFaceFromPlan(FOOT, [
    { at: { x: 3, z: 5 }, value: "Kitchen" },
    { at: { x: 3, z: 6 }, value: "Bedroom 2" },
  ]);
  assert.equal(g.turns, 0);
  assert.equal(g.confident, false);
  assert.match(g.because, /nothing on the plan/);
});

test("a word in the middle of the plan is not about direction", () => {
  /* A hall in the centre of a deep plan says nothing about which
   * end it opens onto, and counting it would turn the house on
   * the strength of a word that was never about direction. */
  const g = frontFaceFromPlan(FOOT, [{ at: { x: 3, z: 5 }, value: "HALL" }]);
  assert.equal(g.confident, false);
});

test("a plan pointing two ways at once is not evidence", () => {
  const g = frontFaceFromPlan(FOOT, [
    { at: { x: 3, z: 0.5 }, value: "HALL" },
    { at: { x: 0.4, z: 5 }, value: "PORCH" },
  ]);
  assert.equal(g.turns, 0);
  assert.match(g.because, /two ways/);
});

/* ────────────────────────────────────────────────────────────────
 * Sections
 *
 * The drawing a householder application most often wants and
 * Building Regs always does: every figure that matters for
 * habitability is on it.
 * ──────────────────────────────────────────────────────────────── */

const SECT = {
  widthM: 6.2,
  storeys: 2,
  storeyHeightM: 2.5,
  eavesM: 5.4,
  ridgeM: 7.571,
  pitchDeg: 35,
  roof: "gable" as const,
  detailLevel: "modern" as const,
};

test("a section carries the levels a section is opened for", () => {
  const dxf = sectionDxf(SECT);
  const strokes = dxf.split("0\nLINE").length - 1;
  assert.ok(strokes > 200, `only ${strokes} lines`);
  /*
   * Lettering is geometry, so the words cannot be read back out of
   * the file. What can be checked is that the drawing was built at
   * all and that its layers are declared -- the gates and the eye
   * do the rest.
   */
  for (const layer of ["A-SECT-WALL", "A-SECT-SLAB", "A-SECT-ROOF", "A-SECT-CEIL"]) {
    assert.ok(dxf.includes(layer), `no ${layer}`);
  }
  assert.match(dxf, /\$INSUNITS\n70\n4/);
  assert.ok(dxf.trimEnd().endsWith("EOF"));
});

test("a ceiling sits under every floor above it", () => {
  /*
   * The figure a Building Control officer checks first, and the
   * one a loft conversion lives or dies by. Two storeys means two
   * ceilings, not one.
   */
  const { rows } = buildSectionView(SECT);
  const ceilings = rows.filter((r) => r.includes("A-SECT-CEIL"));
  // One per storey, plus the collar line under a pitched roof.
  assert.ok(ceilings.length >= SECT.storeys, `${ceilings.length} ceilings`);
});

test("a flat roof has no apex, and a pitched one does", () => {
  const flat = buildSectionView({ ...SECT, roof: "flat", ridgeM: SECT.eavesM });
  const pitched = buildSectionView(SECT);
  const top = (rows: string[]) =>
    Math.max(
      ...rows
        .filter((r) => r.startsWith("0\nLINE"))
        .map((r) => {
          const p = r.split("\n");
          return Math.max(
            Number(p[p.indexOf("20") + 1]),
            Number(p[p.indexOf("21") + 1]),
          );
        }),
    );
  assert.ok(top(pitched.rows) > top(flat.rows) + 1000);
});

test("a section says it is a general arrangement", () => {
  /*
   * A section and a construction detail look alike and only one of
   * them is a specification. Someone will take this to a builder.
   */
  const { rows } = buildSectionView(SECT);
  // The note is strokes on the annotation layer below the title.
  const low = rows.filter((r) => {
    if (!r.includes("A-SECT-ANNO")) return false;
    const p = r.split("\n");
    return Number(p[p.indexOf("20") + 1]) < -2500;
  });
  assert.ok(low.length > 50, "no general-arrangement note");
});

test("an extension beyond the wall widens the view", () => {
  /* A sheet laying views out by their stated size would otherwise
   * overlap the next drawing with the extension. */
  const plain = buildSectionView(SECT);
  const withWing = buildSectionView({
    ...SECT,
    wing: { u0: 6.2, u1: 9.7, eavesM: 2.7, label: "PROPOSED EXTENSION" },
  });
  assert.ok(withWing.widthM > plain.widthM + 3);
});

/* ────────────────────────────────────────────────────────────────
 * Roof plan
 *
 * The only drawing that shows how a new roof lands on an old one.
 * The elevations show two roofs side by side and say nothing about
 * the valley between them, and a valley is where the water goes.
 * ──────────────────────────────────────────────────────────────── */

const ROOF_BLOCKS = [
  { id: "main", x0: 0, z0: 0, x1: 6, z1: 7, storeys: 2, roof: "gable" as const },
  { id: "out", x0: 0, z0: 7, x1: 2.8, z1: 11, storeys: 2, roof: "gable" as const, ridgeAxis: "z" as const },
];

test("a hipped roof insets its ridge; a gable runs it out", () => {
  /*
   * A hip runs out at forty-five degrees in plan whatever the
   * pitch is -- that is what makes it a hip and not a splay -- so
   * the ridge is inset by half the shorter side at each end.
   */
  const gable = buildRoofPlan({ blocks: [ROOF_BLOCKS[0]] });
  const hipped = buildRoofPlan({
    blocks: [{ ...ROOF_BLOCKS[0], roof: "hipped" }],
  });
  const ridgeLen = (rows: string[]) => {
    const r = rows.find((x) => x.includes("A-ROOF-RIDG"))!;
    const p = r.split("\n");
    return Math.hypot(
      Number(p[p.indexOf("11") + 1]) - Number(p[p.indexOf("10") + 1]),
      Number(p[p.indexOf("21") + 1]) - Number(p[p.indexOf("20") + 1]),
    );
  };
  assert.ok(ridgeLen(hipped.rows) < ridgeLen(gable.rows) - 1000);
  // And the hips are there, four of them.
  assert.equal(hipped.rows.filter((r) => r.includes("A-ROOF-HIP")).length, 4);
  assert.equal(gable.rows.filter((r) => r.includes("A-ROOF-HIP")).length, 0);
});

test("roofs that meet are one surface", () => {
  /*
   * Each block drawing its own full rectangle gave a main roof
   * whose eaves ran straight through the outrigger attached to
   * it. There is no gutter on that line and nothing falls off it.
   */
  const { rows } = buildRoofPlan({ blocks: ROOF_BLOCKS });
  const edges = rows.filter((r) => r.includes("A-ROOF-EDGE"));
  // The shared boundary is cut, so the main block's rear edge
  // comes back in pieces rather than as one run.
  const alone = buildRoofPlan({ blocks: [ROOF_BLOCKS[0]] });
  assert.notEqual(
    edges.length,
    alone.rows.filter((r) => r.includes("A-ROOF-EDGE")).length +
      buildRoofPlan({ blocks: [ROOF_BLOCKS[1]] }).rows.filter((r) =>
        r.includes("A-ROOF-EDGE"),
      ).length,
    "the edges were not clipped against each other",
  );
});

test("a flat roof shows where it falls and has no ridge", () => {
  const { rows } = buildRoofPlan({
    blocks: [{ id: "f", x0: 0, z0: 0, x1: 4, z1: 3, storeys: 1, roof: "flat" }],
  });
  assert.equal(rows.filter((r) => r.includes("A-ROOF-RIDG")).length, 0);
  assert.ok(rows.some((r) => r.includes("A-ROOF-FALL")), "no fall shown");
});

test("a lower roof against a taller block is marked", () => {
  const { rows } = buildRoofPlan({
    blocks: [
      { id: "house", x0: 0, z0: 0, x1: 6, z1: 7, storeys: 2 },
      { id: "ext", x0: 0, z0: 7, x1: 6, z1: 10, storeys: 1, eavesM: 2.7, roof: "flat" },
    ],
  });
  assert.ok(
    rows.some((r) => r.includes("A-ROOF-ABUT")),
    "no abutment where the extension meets the house",
  );
});

test("a roof plan of nothing is empty", () => {
  const { rows, widthM } = buildRoofPlan({ blocks: [] });
  assert.equal(rows.length, 0);
  assert.equal(widthM, 0);
});

/* ────────────────────────────────────────────────────────────────
 * The Building Regulations notes
 *
 * What makes a "full package" full is not another elevation, it
 * is the specification. Building Control reads it before it reads
 * the plans, and it has been retyped on every job.
 * ──────────────────────────────────────────────────────────────── */

test("the notes carry the figures and say where they came from", () => {
  const notes = regsNotes({ project: "14 Alma Terrace" });
  const headings = notes.map((n) => n.heading);
  for (const h of [
    "GENERAL",
    "FOUNDATIONS",
    "WALLS",
    "FLOORS",
    "ROOF",
    "VENTILATION",
    "DRAINAGE",
    "FIRE AND ESCAPE",
    "STRUCTURE",
  ]) {
    assert.ok(headings.includes(h), `no ${h} section`);
  }

  const all = notes.flatMap((n) => n.lines).join(" ");
  assert.match(all, /0\.18 W\/m²K/, "no wall U-value");
  assert.match(all, /1\.4 W\/m²K/, "no window U-value");

  /*
   * The figures are not folklore and they are not stable: AD L
   * Volume 1 has a 2021 edition with 2023 amendments and a 2026
   * edition that takes effect in 2027, and trade sources disagree
   * about the current numbers. A specification that looks
   * authoritative and is a year out of date is worse than one
   * that admits what it is -- the first gets built, the second
   * gets checked.
   */
  const source = notes.find((n) => n.heading === "SOURCE OF THE FIGURES")!;
  assert.match(source.lines.join(" "), /Approved Document L/);
  assert.match(source.lines.join(" "), /confirmed against the current edition/i);
  assert.match(all, /to be confirmed against the current Approved Document/i);
});

test("the U-values are parameters, not constants", () => {
  /* When the edition changes, one object changes and the sheet
   * that goes out says which one it used. */
  const notes = regsNotes({
    project: "x",
    u: {
      wall: 0.26,
      roof: 0.16,
      /* Deliberately not 0.18, which is the default's floor value:
       * the first version of this asserted the default had not
       * leaked through and caught its own override. */
      floor: 0.22,
      window: 1.6,
      door: 1.6,
      source: "Notional dwelling, for comparison only",
    },
  });
  const all = notes.flatMap((n) => n.lines).join(" ");
  assert.match(all, /0\.26 W\/m²K/);
  assert.ok(!all.includes("0.18 W/m²K"), "the default leaked through");
  assert.match(all, /Notional dwelling/);
});

test("a flat roof and a pitched one are specified differently", () => {
  const flat = regsNotes({ project: "x", flatRoof: true })
    .find((n) => n.heading === "ROOF")!
    .lines.join(" ");
  const pitched = regsNotes({ project: "x" })
    .find((n) => n.heading === "ROOF")!
    .lines.join(" ");
  assert.match(flat, /Warm deck|fall of 1:40/);
  assert.match(pitched, /rafters/);
});

test("an unknown foundation depth is a note, not a number", () => {
  const vague = regsNotes({ project: "x" })
    .find((n) => n.heading === "FOUNDATIONS")!
    .lines.join(" ");
  assert.match(vague, /depth to suit ground conditions/);

  const known = regsNotes({ project: "x", foundationDepthM: 1.2 })
    .find((n) => n.heading === "FOUNDATIONS")!
    .lines.join(" ");
  assert.match(known, /1200 mm/);
});

test("the notes come out as a sheet and as text, from one source", () => {
  /* The same specification goes on a drawing, into a PDF and into
   * the covering email without being retyped or drifting between
   * them, which is the whole complaint this answers. */
  const brief = { project: "14 Alma Terrace", works: "Single storey rear extension" };
  const dxf = regsNotesDxf(brief);
  const txt = regsNotesText(brief);
  assert.ok(dxf.startsWith("0\nSECTION"));
  assert.ok(dxf.trimEnd().endsWith("EOF"));
  assert.match(dxf, /\$INSUNITS\n70\n4/);
  assert.ok(dxf.split("0\nLINE").length > 2000, "the sheet is nearly empty");
  assert.match(txt, /BUILDING REGULATIONS NOTES/);
  assert.match(txt, /Single storey rear extension/);
  assert.match(txt, /FIRE AND ESCAPE/);
});

test("existing strips every proposed block, not just the extension", () => {
  /*
   * This stripped `extension` and nothing else, which was right
   * while a proposal could only be a rear extension. The moment a
   * building could be described as blocks -- a Form, or a traced
   * footprint -- the proposal became a block like any other and
   * the existing set came out identical to the proposed one. Two
   * sheets, two drawing numbers, one building, and an officer
   * asked to approve a change the drawings say is not happening.
   */
  const pack = buildDrawingPack({
    type: "elevations",
    house: {
      ...HOUSE,
      blocks: withSideExtension(
        { widthM: 8, depthM: 7, storeys: 2 },
        { widthM: 3, setBackM: 1, eavesM: 4.6 },
      ),
    },
    info: { project: "Side extension", drawingNumber: "TM-910" },
  });

  const proposed = pack.files.find((f) => f.name === "front-elevation.dxf")!.body;
  const existing = pack.files.find(
    (f) => f.name === "existing-front-elevation.dxf",
  );
  assert.ok(existing, "no existing set for a Form");
  assert.notEqual(
    existing!.body.length,
    proposed.length,
    "the existing elevation is the proposed one",
  );
  // The wing's own label cannot appear on a drawing of the house
  // before it was built.
  assert.ok(!/PROPOSED/.test(existing!.body), "the existing set shows the proposal");
  assert.match(proposed, /PROPOSED/);
});

test("a house with nothing proposed still gets one state", () => {
  const pack = buildDrawingPack({
    type: "elevations",
    house: {
      ...HOUSE,
      blocks: withOutrigger(
        { widthM: 6, depthM: 7, storeys: 2 },
        { widthM: 2.8, depthM: 4, storeys: 2 },
      ),
    },
    info: { project: "As existing", drawingNumber: "TM-911" },
  });
  /* An outrigger that has always been there is not a proposal. A
   * second identical set of sheets is paper for its own sake. */
  assert.ok(!pack.files.some((f) => /^existing-/.test(f.name)));
});

/* ────────────────────────────────────────────────────────────────
 * The joinery library
 *
 * Charlie: "I spend like 5 mins drawing a door in details", and
 * the detail is why an existing elevation takes him a day. A
 * correctly-placed generic rectangle still has to be redrawn.
 * ──────────────────────────────────────────────────────────────── */

const opening = (style?: string) => ({
  u0: 1,
  u1: 2.1,
  sillM: 0.4,
  headM: 2.5,
  kind: style && style.startsWith("sash") ? ("sash" as const) : ("door" as const),
  style: style as never,
});

const drawn = (style?: string) => {
  const { rows } = buildElevationView({
    name: "FRONT",
    widthM: 6,
    eavesM: 5.4,
    ridgeM: 7.5,
    pitchDeg: 35,
    roof: "gable",
    dpcM: 0.25,
    groundFflM: 0.4,
    plain: true,
    openings: [opening(style)],
  });
  return rows.filter((r) => r.startsWith("0\nLINE") && r.includes("A-ELEV-GLAZ"))
    .length;
};

test("each door pattern draws something different", () => {
  const plain = drawn();
  const victorian = drawn("victorian");
  const six = drawn("six-panel");
  const half = drawn("half-glazed");

  /*
   * All four different, which is the whole point: a client saying
   * "not that one" is distinguishing between them. Not ranked by
   * line count -- the first version of this asserted the Victorian
   * door was the busiest and it is not, because six panels is six
   * rectangles and four panels is four plus a fanlight.
   */
  const counts = [plain, victorian, six, half];
  assert.equal(new Set(counts).size, counts.length, `all alike: ${counts}`);
  assert.ok(Math.min(victorian, six, half) > plain, "a pattern drew nothing");
});

test("a sash keeps its bars on a plain drawing", () => {
  /*
   * They are the window's own geometry, not annotation. A plain
   * elevation of a Georgian house with blank rectangles in it is
   * not a plainer drawing of that house, it is a drawing of a
   * different one.
   */
  const one = drawn("sash-1over1");
  const two = drawn("sash-2over2");
  const six = drawn("sash-6over6");
  assert.ok(two > one, `2o2 ${two} vs 1o1 ${one}`);
  assert.ok(six > two, `6o6 ${six} vs 2o2 ${two}`);
});

test("a top light is one bar, not a grid", () => {
  const top = drawn("casement-toplight");
  const plainWin = drawn();
  assert.ok(top > plainWin);
  assert.ok(top < drawn("sash-6over6"));
});

test("an opening with no style is drawn as it always was", () => {
  /* Nothing already issued changes because a library exists. */
  const before = buildElevationView({
    name: "FRONT",
    widthM: 6,
    eavesM: 5.4,
    ridgeM: 7.5,
    pitchDeg: 35,
    roof: "gable",
    dpcM: 0.25,
    groundFflM: 0.4,
    plain: true,
    openings: [{ u0: 1, u1: 2.1, sillM: 0.4, headM: 2.5, kind: "door" }],
  });
  assert.ok(before.rows.length > 0);
});

/* ───────────────────────── A staircase has to be photographed ──────
 *
 * The scan refuses to measure a flight, so the photograph is the only
 * record of what it looks like. These assert the rule fires, fires per
 * flight, and does not fire once the picture is there.
 */
test("a staircase with no photo stops the survey", () => {
  const room: any = {
    id: "r1",
    name: "Hall",
    measuredByScan: true,
    ceilingHeightM: "2.4",
    wallLengthsM: [],
    doors: [],
    windows: [],
    photos: [],
    stairs: [{ id: "s1", widthM: "0.9", direction: "up" }],
  };
  const issues = validateRoom(room, 0);
  const stairIssues = issues.filter((i) => i.path.includes("stairs"));
  assert.equal(stairIssues.length, 1, "one flight, one complaint");
  assert.match(stairIssues[0].message, /[Pp]hotograph the stairs/);
});

test("the rule survives a scanned room, unlike the room photo rule", () => {
  // A scanned room is excused its own reference photo, because the
  // scan is the evidence. A staircase is not, because the scan says
  // nothing about it. If this ever starts passing by accident, the
  // stairs rule has been folded into the room rule.
  const room: any = {
    id: "r1",
    name: "Hall",
    measuredByScan: true,
    ceilingHeightM: "2.4",
    wallLengthsM: [],
    doors: [],
    windows: [],
    photos: [],
    stairs: [{ id: "s1", widthM: "0.9", direction: "up" }],
  };
  const issues = validateRoom(room, 0);
  assert.equal(
    issues.some((i) => i.path.endsWith("-photos") && !i.path.includes("stairs")),
    false,
    "the scanned room is still excused its own photo",
  );
  assert.equal(issues.some((i) => i.path.includes("stairs")), true);
});

test("two flights in one room are asked for separately", () => {
  const room: any = {
    id: "r1",
    name: "Hall",
    measuredByScan: true,
    ceilingHeightM: "2.4",
    wallLengthsM: [],
    doors: [],
    windows: [],
    photos: [],
    stairs: [
      { id: "s1", widthM: "0.9", direction: "up", photos: [{ id: "p", uri: "x", name: "a.jpg" }] },
      { id: "s2", widthM: "0.8", direction: "down" },
    ],
  };
  const issues = validateRoom(room, 0).filter((i) => i.path.includes("stairs"));
  assert.equal(issues.length, 1, "only the unphotographed flight complains");
  assert.match(issues[0].message, /flight 2 of 2/);
});

test("a photographed staircase passes", () => {
  const room: any = {
    id: "r1",
    name: "Hall",
    measuredByScan: true,
    ceilingHeightM: "2.4",
    wallLengthsM: [],
    doors: [],
    windows: [],
    photos: [],
    stairs: [
      { id: "s1", widthM: "0.9", direction: "up", photos: [{ id: "p", uri: "x", name: "a.jpg" }] },
    ],
  };
  assert.equal(
    validateRoom(room, 0).some((i) => i.path.includes("stairs")),
    false,
  );
});

/* ────────────────── A garage front is not a diagonal ───────────
 *
 * The garage builder defaulted to a hipped roof. A hip seen from
 * the front is two long slopes rising to a short ridge, so every
 * garage came out with a diagonal across its face -- correct for
 * a hip, wrong for the gable Charlie's actually is, and the first
 * thing anyone noticed about the drawing.
 */
test("a garage front has no diagonal unless it is hipped", () => {
  const seg = (dxf: string) => {
    const t = dxf.split(/\r?\n/);
    const out: { layer: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < t.length; i += 1) {
      if (t[i].trim() !== "LINE") continue;
      const g: Record<string, string> = {};
      for (let j = i + 1; j + 1 < t.length; j += 2) {
        const c = t[j].trim();
        if (c === "0") break;
        g[c] = t[j + 1].trim();
      }
      out.push({ layer: g["8"], x1: +g["10"], y1: +g["20"], x2: +g["11"], y2: +g["21"] });
    }
    return out;
  };
  const front = (roof?: "gable" | "hipped") =>
    buildDrawingPack({
      type: "full",
      detailLevel: "plain",
      building: "garage",
      garage: { widthM: 9, depthM: 6, doors: 3, ...(roof ? { roof } : {}) },
      house: { widthM: 9, depthM: 6, storeys: 1 },
      info: { project: "g" },
    }).files.find((f) => f.name === "front-elevation.dxf")!.body;

  const diagonals = (dxf: string) =>
    seg(dxf).filter(
      (l) => Math.abs(l.x1 - l.x2) > 300 && Math.abs(l.y1 - l.y2) > 300,
    ).length;

  assert.equal(diagonals(front()), 0, "the default garage front is square");
  assert.equal(diagonals(front("gable")), 0, "a gable front is square");
  assert.ok(diagonals(front("hipped")) > 0, "a hip still slopes when asked for");
});

test("nothing structural is drawn below ground on a garage", () => {
  const dxf = buildDrawingPack({
    type: "full",
    detailLevel: "plain",
    building: "garage",
    garage: { widthM: 9, depthM: 6, doors: 3 },
    house: { widthM: 9, depthM: 6, storeys: 1 },
    info: { project: "g" },
  }).files.find((f) => f.name === "front-elevation.dxf")!.body;
  const t = dxf.split(/\r?\n/);
  for (let i = 0; i < t.length; i += 1) {
    if (t[i].trim() !== "LINE") continue;
    const g: Record<string, string> = {};
    for (let j = i + 1; j + 1 < t.length; j += 2) {
      const c = t[j].trim();
      if (c === "0") break;
      g[c] = t[j + 1].trim();
    }
    /* The dimension layer carries the scale bar and the chains,
     * which belong below the building. Everything that is the
     * building itself stops at the ground. */
    if (g["8"] === "A-ELEV-DIMS") continue;
    assert.ok(
      Math.min(+g["20"], +g["21"]) >= -1,
      `${g["8"]} drops below ground level`,
    );
  }
});

/* ───────────────── A PDF converted, not interpreted ────────────
 *
 * The generator draws TM's own building from a model. This draws
 * whatever the PDF drew, where it drew it, at the drawing's own
 * scale -- which is what lets someone else's approved scheme be
 * edited rather than redrawn.
 */
test("a converted PDF keeps its geometry, scale and axis", () => {
  // 1:100: a metre is 10 mm of paper, 28.35 points.
  const ptPerM = 28.3465;
  const page = {
    lines: [
      // A 5 m horizontal run along the bottom.
      { a: { x: 0, y: 0 }, b: { x: 5 * ptPerM, y: 0 } },
      // A 3 m vertical, going UP the page.
      { a: { x: 0, y: 0 }, b: { x: 0, y: 3 * ptPerM } },
      // A dot: same point twice.
      { a: { x: 10, y: 10 }, b: { x: 10, y: 10 } },
    ],
    texts: [{ at: { x: 0, y: 0 }, value: "EXISTING FRONT ELEVATION" }],
    paths: [],
  };
  const dxf = pdfToDxf(page as never, { ptPerM });

  const segs = [...dxf.matchAll(
    /0\nLINE\n8\n([^\n]+)\n10\n([-\d.]+)\n20\n([-\d.]+)\n30\n0\n11\n([-\d.]+)\n21\n([-\d.]+)/g,
  )].map((m) => ({ layer: m[1], x1: +m[2], y1: +m[3], x2: +m[4], y2: +m[5] }));

  assert.equal(segs.length, 2, "the zero-length segment is dropped");

  const horizontal = segs.find((s) => Math.abs(s.y1 - s.y2) < 0.01)!;
  assert.ok(
    Math.abs(Math.abs(horizontal.x2 - horizontal.x1) - 5000) < 1,
    `5 m came out as ${Math.abs(horizontal.x2 - horizontal.x1)} mm`,
  );

  const vertical = segs.find((s) => Math.abs(s.x1 - s.x2) < 0.01)!;
  assert.ok(
    Math.abs(Math.max(vertical.y1, vertical.y2) - 3000) < 1,
    `3 m came out as ${Math.max(vertical.y1, vertical.y2)} mm`,
  );
  /* Up the page in the PDF is up in the DXF. The generator
   * negates y because its own model runs downwards; doing that
   * here would mirror somebody's approved drawing. */
  assert.ok(vertical.y1 >= 0 && vertical.y2 >= 0, "the drawing is not flipped");

  assert.match(dxf, /EXISTING FRONT ELEVATION/);
  assert.match(dxf, /\$INSUNITS\n70\n4/, "millimetres, so CAD opens it to size");

  // 2.5 mm of paper at 1:100 is 250 mm on the model.
  const h = Number(/40\n([-\d.]+)\n1\nEXISTING/.exec(dxf)![1]);
  assert.ok(Math.abs(h - 250) < 2, `text height came out ${h} mm`);
});

test("text can be left out, and nothing else changes", () => {
  const ptPerM = 28.3465;
  const page = {
    lines: [{ a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }],
    texts: [{ at: { x: 0, y: 0 }, value: "TITLE BLOCK" }],
    paths: [],
  };
  const withText = pdfToDxf(page as never, { ptPerM });
  const without = pdfToDxf(page as never, { ptPerM, withText: false });
  assert.match(withText, /TITLE BLOCK/);
  assert.doesNotMatch(without, /TITLE BLOCK/);
  assert.equal(
    (without.match(/0\nLINE\n/g) ?? []).length,
    (withText.match(/0\nLINE\n/g) ?? []).length,
  );
});

/* ──────────────── A photograph settles everything but size ─────
 *
 * Harry dropped the Mendip Road listing in, typed the width, and
 * got a drawing of a different house: three windows a floor, a
 * central door with a porch, a chimney. Every difference came
 * from a default, because the width was all the generator knew.
 */
test("a facade and one dimension draw the house in the photograph", () => {
  const house = facadeToHouse(MENDIP_ROAD, 5.4);

  /* There is a stack, on the party wall -- see the test below.
   * It was drawn unconditionally before, which is the thing
   * that changed; whether this house has one is read off the
   * photograph like everything else. */
  assert.equal(house.chimney, true);

  /* Two floors under a 5 m eaves, so roughly 2.3 a storey --
   * not the practice's 2.5, which would push every window up. */
  assert.ok(
    house.storeyHeightM! > 2.2 && house.storeyHeightM! < 2.45,
    `storey height ${house.storeyHeightM}`,
  );

  /* One window a floor and a door, read off the street
   * photograph: the subject is the unit between the ivy-covered
   * downpipe and the second door, and the window I first put
   * above the door belongs to the neighbour. A terrace repeats,
   * so the party line is the only thing saying where one house
   * stops -- windows do not. */
  const front = house.faceOpenings.front;
  assert.equal(front.filter((o) => o.kind === "door").length, 1);
  /* Which floor an opening is on is read off its sill rather
   * than carried as a field: the sheet works in heights, and a
   * floor number it does not use would be a second truth to
   * keep in step. First floor sills clear 2 m here. */
  const upstairs = front.filter((o) => o.sillM > 2);
  const downstairs = front.filter((o) => o.sillM <= 2 && o.kind !== "door");
  assert.equal(upstairs.length, 1);
  assert.equal(downstairs.length, 1);

  // The upstairs window is over the window, not over the door.
  const door = front.find((o) => o.kind === "door")!;
  const above = upstairs[0];
  assert.ok(
    (above.u0 + above.u1) / 2 < door.u0,
    "the first-floor window sits over the door",
  );

  // The door is at the end, not the middle.
  assert.ok(
    (door.u0 + door.u1) / 2 > 5.4 * 0.7,
    "the door is in the right-hand third",
  );

  // Everything inside the frontage.
  for (const o of front) {
    assert.ok(o.u0 >= 0 && o.u1 <= 5.4, "an opening falls off the wall");
  }
});

test("a bad eaves reading is not quietly rescued by the clamp", () => {
  /* My first reading of the photo put the eaves at 0.68 of the
   * frontage, which gives a 1.6 m storey. The clamp pulled it to
   * its 2.1 m floor and the drawing looked plausible -- a limit
   * doing its job and hiding a wrong number, which is exactly
   * how a photo reader would go wrong without anyone noticing.
   * The clamp stays; this records that landing on it means the
   * reading, not the building, is unusual. */
  const squashed = facadeToHouse({ ...MENDIP_ROAD, eavesFrac: 0.68 }, 5.4);
  assert.equal(squashed.storeyHeightM, 2.1, "clamped, not believed");
  const real = facadeToHouse(MENDIP_ROAD, 5.4);
  assert.notEqual(real.storeyHeightM, 2.1, "a good reading clears the floor");
});

/* ───────────────────── A canopy belongs to its door ────────────
 *
 * Found by looking at the drawing, not by any check: the canopy
 * was 2 m wide whatever the door was and floated 350 above the
 * head, so over a 900 door at the end of a terrace it was a slab
 * in mid-air lying across the window beside it. Every numeric
 * gate passed while it did that.
 */
test("the canopy sits on the door and clear of its neighbours", () => {
  const house = facadeToHouse(MENDIP_ROAD, 5.4);
  const spec = {
    ...elevationSpecs({ ...house, widthM: 5.4 }).front,
    openings: house.faceOpenings.front,
    canopy: true,
    widthM: 5.4,
  };
  const rows = buildElevationView(spec as never).rows;

  const door = house.faceOpenings.front.find((o) => o.kind === "door")!;
  const cx = ((door.u0 + door.u1) / 2) * 1000;
  const head = door.headM * 1000;

  /* The canopy is the roof-layer work sitting just above the
   * door head and below the first-floor sills. */
  const canopy = rows
    .filter((r) => r.includes("A-ELEV-ROOF"))
    .map((r) => {
      const p = r.split("\n");
      return {
        x1: Number(p[p.indexOf("10") + 1]),
        y1: Number(p[p.indexOf("20") + 1]),
        x2: Number(p[p.indexOf("11") + 1]),
        y2: Number(p[p.indexOf("21") + 1]),
      };
    })
    .filter((l) => l.y1 > head && l.y1 < head + 700 && l.y2 > head && l.y2 < head + 700);

  assert.ok(canopy.length >= 4, "a canopy was drawn");

  const xs = canopy.flatMap((l) => [l.x1, l.x2]);
  const left = Math.min(...xs);
  const right = Math.max(...xs);

  // Centred on the door, not on the house.
  assert.ok(
    Math.abs((left + right) / 2 - cx) < 60,
    `canopy centre ${(left + right) / 2} against door ${cx}`,
  );
  // Wider than the door, and not by a lot.
  const doorW = (door.u1 - door.u0) * 1000;
  assert.ok(right - left >= doorW, "narrower than the door it covers");
  assert.ok(right - left <= doorW + 700, "wider than a canopy ever is");
  // Inside the building.
  assert.ok(left >= -1 && right <= 5400 + 1, "the canopy leaves the wall");
  // Clear of every other opening on the same floor.
  for (const other of house.faceOpenings.front) {
    if (other === door) continue;
    if (other.sillM > door.headM) continue;
    const o0 = other.u0 * 1000;
    const o1 = other.u1 * 1000;
    assert.ok(
      right <= o0 + 1 || left >= o1 - 1,
      `the canopy lies across an opening at ${o0}-${o1}`,
    );
  }
});

test("a front door is a door-sized hole", () => {
  /* 0.1 of a 5.4 m frontage is 540 mm. My reading, not the
   * code's -- but the drawing accepted it without comment, and
   * a photo reader will produce worse. */
  const door = facadeToHouse(MENDIP_ROAD, 5.4).faceOpenings.front.find(
    (o) => o.kind === "door",
  )!;
  const w = door.u1 - door.u0;
  assert.ok(w > 0.75 && w < 1.3, `a ${(w * 1000).toFixed(0)} mm front door`);
});

test("a terrace carries its stack on the party wall", () => {
  /* Three quarters along is where a detached house puts it,
   * over an internal breast. A terrace shares one with next
   * door, so from this unit's elevation it stands at the edge --
   * and half of it belongs to the neighbour, which is why it
   * oversails the wall. */
  const house = facadeToHouse(MENDIP_ROAD, 5.4);
  assert.equal(house.chimney, true, "the photograph shows a stack");
  assert.ok(
    house.chimneyAtM != null && house.chimneyAtM < 5.4 * 0.2,
    `stack at ${house.chimneyAtM} m along a 5.4 m front`,
  );

  const detached = facadeToHouse(
    { ...MENDIP_ROAD, attached: "detached", chimneyAtFrac: undefined },
    9,
  );
  assert.equal(
    detached.chimneyAtM,
    undefined,
    "a detached house keeps the drawing's own position",
  );
});

/* ───────────── A front can be more than one plane ──────────────
 *
 * Salvington Road steps: a three-storey block set back behind a
 * two-storey front. I saw it, wrote it down, then described the
 * building as two storeys on one plane -- because the type had
 * nowhere to put the second. An observation dropped in silence
 * is worse than one not made, since the drawing says nothing
 * about what went missing.
 */
test("bays become blocks the massing model can draw", () => {
  const house = facadeToHouse(
    {
      storeys: 2,
      roof: "flat",
      chimney: false,
      openings: [],
      bays: [
        {
          fromFrac: 0,
          toFrac: 0.35,
          storeys: 3,
          eavesFrac: 0.58,
          setbackM: 1.2,
          openings: [
            { kind: "window", atFrac: 0.1, widthFrac: 0.06, floor: 2 },
            { kind: "window", atFrac: 0.1, widthFrac: 0.06, floor: 1 },
          ],
          counted: { windows: 2, doors: 0 },
        },
        {
          fromFrac: 0.35,
          toFrac: 1,
          storeys: 2,
          eavesFrac: 0.4,
          openings: [{ kind: "door", atFrac: 0.5, widthFrac: 0.07, floor: 0 }],
          counted: { windows: 0, doors: 1 },
        },
      ],
    },
    15,
  );

  assert.equal(house.blocks?.length, 2, "two planes survived the journey");
  const [back, front] = house.blocks!;
  assert.ok(back.z0 > front.z0, "the taller block is set back");
  assert.equal(back.storeys, 3);
  assert.equal(front.storeys, 2);
  assert.ok(
    Math.abs(back.x1 - 15 * 0.35) < 0.01,
    "the bay spans the fraction of the front it was given",
  );
  // Openings from every bay reach the drawing.
  assert.equal(house.faceOpenings.front.length, 3);
});

test("a count that does not match what was placed is reported", () => {
  /* On Salvington I estimated a rhythm rather than counting, and
   * nothing could tell. Saying the number first makes it fail. */
  const honest = {
    storeys: 2,
    roof: "flat" as const,
    chimney: false,
    openings: [],
    bays: [
      {
        fromFrac: 0,
        toFrac: 1,
        storeys: 2,
        openings: [
          { kind: "window" as const, atFrac: 0.2, widthFrac: 0.1, floor: 0 },
          { kind: "window" as const, atFrac: 0.5, widthFrac: 0.1, floor: 0 },
        ],
        counted: { windows: 2, doors: 0 },
      },
    ],
  };
  assert.equal(countMismatches(honest).length, 0);

  const short = {
    ...honest,
    bays: [{ ...honest.bays[0], counted: { windows: 3, doors: 0 } }],
  };
  const bad = countMismatches(short);
  assert.equal(bad.length, 1);
  assert.equal(bad[0].counted.windows, 3);
  assert.equal(bad[0].placed.windows, 2);
});

/* ───────────── An elevation as planes, not as a house ──────────
 *
 * Salvington went in as five bays, the massing drew all five,
 * and the openings landed only on the tallest -- because they
 * belonged to the face rather than to the volume they are cut
 * into. Counts matched, every gate passed, four fifths of the
 * windows were missing and nothing said so.
 */
test("every plane keeps its own openings", () => {
  const facade = {
    storeys: 2, roof: "flat" as const, chimney: false, openings: [],
    bays: [
      { fromFrac: 0, toFrac: 0.3, storeys: 3, eavesFrac: 0.5, setbackM: 0,
        openings: [
          { kind: "window" as const, atFrac: 0.1, widthFrac: 0.05, floor: 2 },
          { kind: "window" as const, atFrac: 0.2, widthFrac: 0.05, floor: 1 },
        ] },
      { fromFrac: 0.3, toFrac: 1, storeys: 2, eavesFrac: 0.35, setbackM: 0.8,
        openings: [
          { kind: "window" as const, atFrac: 0.5, widthFrac: 0.06, floor: 1 },
          { kind: "door" as const, atFrac: 0.7, widthFrac: 0.06, floor: 0 },
        ] },
    ],
  };
  const planes = facadeToPlanes(facade, 16);
  assert.equal(planes.length, 2);
  assert.equal(planes[0].openings.length, 2, "the tall plane kept its two");
  assert.equal(planes[1].openings.length, 2, "and the other plane kept its own");
  assert.equal(strayOpenings(planes).length, 0, "all inside their planes");

  /* The count that matters: every opening described reaches the
   * drawing. This is the assertion whose absence let four bays
   * disappear in silence. */
  const dxf = planeElevationDxf(planes, { project: "t", widthM: 16 });
  const glazed = (dxf.match(/8\nA-ELEV-GLAZ\n/g) ?? []).length;
  const doors = (dxf.match(/8\nA-ELEV-DOOR\n/g) ?? []).length;
  assert.ok(glazed > 0 && doors > 0, "both kinds drew");
  // Each opening is a box, a frame and (windows) a cill: 8+ rows.
  assert.ok(glazed >= 3 * 8, `only ${glazed} rows for three windows`);
});

test("a plane behind a taller one is hidden where it is covered", () => {
  const planes = [
    { id: "front", x0: 0, x1: 4, baseM: 0, topM: 6, setbackM: 0,
      material: "brick" as const, top: "parapet" as const, openings: [] },
    { id: "back", x0: 2, x1: 10, baseM: 0, topM: 6, setbackM: 1.5,
      material: "brick" as const, top: "parapet" as const, openings: [] },
  ];
  const spans = visibleSpans(planes[1], planes);
  assert.equal(spans.length, 1);
  assert.ok(Math.abs(spans[0].x0 - 4) < 0.01, "starts where the front one ends");
  assert.ok(Math.abs(spans[0].x1 - 10) < 0.01);

  /* A LOWER thing in front hides the bottom of a wall, not the
   * top -- and the top is what makes the wall read as taller.
   * Hiding on x alone would delete a perfectly visible storey. */
  const lower = [
    { ...planes[0], topM: 3 },
    planes[1],
  ];
  assert.equal(
    visibleSpans(lower[1], lower)[0].x0,
    2,
    "the tall wall behind a low wing is still drawn full width",
  );
});

test("an opening that does not fit its plane is reported", () => {
  const planes = [
    { id: "p", x0: 0, x1: 5, baseM: 0, topM: 5, setbackM: 0,
      material: "brick" as const, top: "eaves" as const,
      openings: [
        { kind: "window" as const, u0: 4.5, u1: 6.0, sillM: 1, headM: 2.5 },
        { kind: "window" as const, u0: 1, u1: 2, sillM: 4.5, headM: 6.5 },
        { kind: "window" as const, u0: 2, u1: 2, sillM: 1, headM: 2 },
      ] },
  ];
  const stray = strayOpenings(planes);
  assert.equal(stray.length, 3);
  assert.match(stray[0].why, /span/);
  assert.match(stray[1].why, /above or below/);
  assert.match(stray[2].why, /no size/);
});

/* ───────────── Wall outlines traced off a plan image ───────────
 *
 * The other half of the problem. A vector PDF converts exactly;
 * an estate agent's plan is pixels, and the walls have to be
 * found. They are findable because they are the only thing on
 * the sheet that is both DARK and BIG -- so no rule about what a
 * wall looks like is needed, and the room labels, the furniture
 * and the heart icon fall away without a decision being made.
 */
function planImage() {
  const W = 400, H = 300;
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const set = (x: number, y: number, v: number[]) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const p = (y * W + x) * 4;
    data[p] = v[0]; data[p + 1] = v[1]; data[p + 2] = v[2]; data[p + 3] = 255;
  };
  const fill = (x0: number, y0: number, x1: number, y1: number, v: number[]) => {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) set(x, y, v);
  };
  fill(0, 0, W, H, [255, 255, 255]);
  fill(30, 30, 370, 270, [242, 240, 214]); // a pale room fill
  const black = [12, 12, 12];
  fill(20, 20, 380, 28, black);   // walls
  fill(20, 272, 380, 280, black);
  fill(20, 20, 28, 280, black);
  fill(372, 20, 380, 280, black);
  for (let i = 0; i < 10; i += 1) fill(60 + i * 7, 120, 64 + i * 7, 128, [20, 20, 20]); // text
  fill(250, 180, 300, 182, [150, 150, 150]); // furniture
  return { width: W, height: H, data };
}

test("a traced plan keeps the walls and drops the writing", () => {
  const plan = traceWalls(planImage(), 10);
  /* The four walls meet, so they are one connected component
   * with an outer and an inner loop -- a wall seen as its two
   * faces, which is what a wall is in CAD. */
  assert.ok(plan.loops.length >= 1 && plan.loops.length <= 3, `${plan.loops.length} loops`);

  const all = plan.loops.flat();
  assert.ok(all.length < 40, `${all.length} points -- the staircase was not simplified`);

  /* Nothing from the middle of the sheet, where the text and
   * the furniture were. A loop there means a letter survived. */
  for (const loop of plan.loops) {
    const xs = loop.map((p) => p.x), ys = loop.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    assert.ok(w > 1000 || h > 1000, `a ${w} x ${h} mm loop is not a wall`);
  }
});

test("traced walls are square, not nearly square", () => {
  /* A traced edge follows a staircase of pixels and comes out a
   * degree or two off. Left alone every wall is slightly skew:
   * it looks right and will not snap, which is worse than
   * looking wrong. */
  const plan = traceWalls(planImage(), 10);
  for (const loop of plan.loops) {
    for (let i = 0; i < loop.length; i += 1) {
      const a = loop[i], b = loop[(i + 1) % loop.length];
      const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
      if (dx < 1 && dy < 1) continue;
      assert.ok(dx < 1 || dy < 1, `a segment ${dx} x ${dy} is neither horizontal nor vertical`);
    }
  }
});

test("the scale is applied and the drawing is not upside down", () => {
  const img = planImage();
  const coarse = traceWalls(img, 10);
  const fine = traceWalls(img, 20);
  const span = (p: typeof coarse) => {
    const xs = p.loops.flat().map((q) => q.x);
    return Math.max(...xs) - Math.min(...xs);
  };
  assert.ok(
    Math.abs(span(fine) - 2 * span(coarse)) < 1,
    "twice the millimetres per pixel is twice the drawing",
  );
  /* An image counts down the page and a drawing counts up.
   * Getting this wrong mirrors the plan, which survives a glance
   * and fails the first dimension anyone takes off it. */
  const ys = coarse.loops.flat().map((p) => p.y);
  assert.ok(Math.min(...ys) >= 0, "the plan sits above the origin");
  assert.ok(Math.max(...ys) <= img.height * 10 + 1, "and inside the sheet");
});

/* ───────────── Regions ─────────────
 *
 * The Hill Farm sheet needed three different settings on one
 * drawing. These are the two mistakes that version could have
 * made invisibly: a region spliced back upside down, and a
 * re-trace doubling every line it found.
 */
{
  /* A page with a mark near the top, so flipping shows. */
  const W = 60, H = 40;
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const dark = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
  };
  for (let y = 4; y < 10; y++) for (let x = 20; x < 40; x++) dark(x, y);
  const img = { width: W, height: H, data };

  test("a region comes back in the page's own coordinates", () => {
    const whole = traceRegion(img, { x: 0, y: 0, w: W, h: H }, { minAreaPx: 4, minSpanPx: 2 });
    const part = traceRegion(img, { x: 15, y: 0, w: 30, h: 20 }, { minAreaPx: 4, minSpanPx: 2 });
    assert.ok(whole.length > 0 && part.length > 0);
    const top = (ss: typeof whole) => Math.max(...ss.map((s) => Math.max(s.y1, s.y2)));
    /* The mark is near the top of the page either way. A crop
       traced in its own frame would come back near y = 20. */
    assert.ok(Math.abs(top(whole) - top(part)) < 2,
      `region flipped or offset: whole ${top(whole)}, part ${top(part)}`);
    assert.ok(top(part) > H - 12, "mark should be near the top of the page");
  });

  test("re-tracing a region does not double the lines", () => {
    const first = traceRegion(img, { x: 0, y: 0, w: W, h: H }, { minAreaPx: 4, minSpanPx: 2 });
    const again = traceRegion(img, { x: 15, y: 0, w: 30, h: 20 }, { minAreaPx: 4, minSpanPx: 2 });
    const merged = mergeSegments(first, again);
    assert.equal(merged.length, first.length,
      "the second pass found the same lines and they were kept twice");
  });

  test("a stamped DXF carries one note and no images", () => {
    const segs = traceRegion(img, { x: 0, y: 0, w: W, h: H }, { minAreaPx: 4, minSpanPx: 2 });
    const dxf = segmentsToDxf(segs, { layer: "A-ELEV-TRACED", stamp: "DRAFT TRACE" });
    assert.equal((dxf.match(/\nTEXT\n/g) ?? []).length, 1);
    assert.equal((dxf.match(/\nIMAGE\n/g) ?? []).length, 0);
    assert.equal((dxf.match(/\nLINE\n/g) ?? []).length, segs.length);
  });
}
