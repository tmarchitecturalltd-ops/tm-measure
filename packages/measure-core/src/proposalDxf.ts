/**
 * The proposal, as a DXF Charlie can open and work in.
 *
 * Existing survey on its own layers in black, new work in red on
 * `TM-PROP-*` — which is the convention his drawings already use, so
 * the file arrives looking like the ones he produces rather than
 * like something that has to be translated first.
 *
 * Millimetres, and the app's screen-down z negated into CAD's y-up.
 * Both are load-bearing and both fail silently; see dxfPlan.ts,
 * which made the same two decisions for the same reasons.
 *
 * What is on the sheet and what is not:
 *
 *   drawn      the existing footprint, the new envelope, the
 *              knock-through, the glazing, the beam position and
 *              its span
 *   written    the compliance report, the standard notes, the beam
 *              schedule with the section left blank
 *   absent     anything sized by calculation
 */

import type { Pt } from "./splitRooms.ts";
import {
  dimensionChain,
  northPoint,
  insulationHatch,
  scheduleLines,
  blockPlan,
  type ScheduleRow,
} from "./sheetExtras.ts";
import {
  existingRoof,
  quoins,
  plinth,
  eavesDetail,
  glazedDoor,
  brickHatch,
  tileHatch,
  windowDetail,
  doorDetail,
  NB_NOTE,
} from "./elevationDetail.ts";
import {
  buildSection,
  buildJoistLayout,
  steelCallout,
  lintelNote,
} from "./sectionPlan.ts";
import {
  roomOutlineM,
  squareRoomsForDrawing,
  squareToSheet,
  type PlanRoomInput,
} from "./dxfPlan.ts";
import type { ProposedExtension, ProposedBeam } from "./proposalPlan.ts";
import { beamScheduleLine } from "./proposalPlan.ts";
import type { ComplianceReport } from "./proposal.ts";
import { takeDownAsText, type LoadTakeDown } from "./loads.ts";
import type { NoteGroup } from "./proposalNotes.ts";
import {
  proposedElevationName,
  type ProposedElevation,
} from "./proposalElevation.ts";

export const PROP_LAYER = {
  existing: "TM-EXIST",
  existingText: "TM-EXIST-TEXT",
  walls: "TM-PROP-WALLS",
  openings: "TM-PROP-OPENINGS",
  beams: "TM-PROP-BEAMS",
  dims: "TM-PROP-DIMS",
  elev: "TM-PROP-ELEV",
  elevNew: "TM-PROP-ELEV-NEW",
  notes: "TM-PROP-NOTES",
  compliance: "TM-PROP-COMPLIANCE",
} as const;

/* The sheets Charlie asked for: a section, a joist layout, and the
   border and title block that make a drawing a drawing. */
export const SECTION_LAYER = "TM-SECTION";
export const JOIST_LAYER = "TM-JOISTS";
export const BORDER_LAYER = "TM-BORDER";
export const TITLE_LAYER = "TM-TITLE";

function pair(code: number, value: string | number): string {
  return code + "\n" + value;
}

const toMm = (p: Pt) => ({ x: p.x * 1000, y: -p.z * 1000 });

function line(layer: string, a: Pt, b: Pt): string {
  const A = toMm(a);
  const B = toMm(b);
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, A.x.toFixed(2)),
    pair(20, A.y.toFixed(2)),
    pair(30, "0.0"),
    pair(11, B.x.toFixed(2)),
    pair(21, B.y.toFixed(2)),
    pair(31, "0.0"),
  ].join("\n");
}

function text(
  layer: string,
  at: Pt,
  heightMm: number,
  value: string,
): string {
  const P = toMm(at);
  return [
    pair(0, "TEXT"),
    pair(8, layer),
    pair(10, P.x.toFixed(2)),
    pair(20, P.y.toFixed(2)),
    pair(30, "0.0"),
    pair(40, heightMm.toFixed(2)),
    // DXF has no newline inside a TEXT entity, so every line is its
    // own entity and the caller steps the y. A \n written here would
    // reach CAD as a literal backslash-n, which is the kind of fault
    // that survives to a printed drawing.
    pair(1, value.replace(/\n/g, " ")),
  ].join("\n");
}

function polyline(layer: string, poly: Pt[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < poly.length; i += 1) {
    out.push(line(layer, poly[i], poly[(i + 1) % poly.length]));
  }
  return out;
}

export type ProposalDxfInput = {
  entries: PlanRoomInput[];
  extension: ProposedExtension;
  beams: ProposedBeam[];
  /** Load take-down per beam ref, when one has been worked out. */
  loads?: Record<string, LoadTakeDown>;
  report: ComplianceReport;
  notes: NoteGroup[];
  /** The faces, with the new work on the ones it shows on. */
  elevations?: ProposedElevation[];
  /** Which way the garden is, so the faces are named properly. */
  gardenFace?: "north" | "south" | "east" | "west";
  projectName?: string;
  /** Era, form, bedrooms — printed on the sheet as context. */
  subtitle?: string;
  /*
   * The brief's heights and roof, for the section.
   *
   * The section needs what the plan does not: how high the thing is
   * and what is over it. Optional so existing callers keep working,
   * defaulted to the commonest single-storey rear extension.
   */
  heightM?: number;
  eavesHeightM?: number;
  /** Decides whether the assumed roof is gabled or hipped. */
  houseForm?: "mid-terrace" | "end-terrace" | "semi" | "detached" | "bungalow" | "flat" | "maisonette";
  roof?: "flat" | "flat-lantern" | "mono-pitch" | "gable" | "hipped";
  /** Boundary distances, for the indicative block plan. */
  rearBoundaryM?: number;
  sideBoundaryM?: number;
  /** Sheet number and status for the title block. */
  drawingNumber?: string;
  status?: "Preliminary" | "For planning" | "For building regulations" | "For construction";
};


/*
 * ── Laying the sheet out ──────────────────────────────────────────
 *
 * Every block was placed by arithmetic at the point it was drawn --
 * "four metres below the rooms", "to the right of the section" --
 * and each time something new went on the sheet those guesses went
 * stale. The joist layout landed on the elevations, the block plan
 * sat thirty metres out on its own, and the gaps between bands were
 * whatever the last edit left behind.
 *
 * Measuring a block after it is drawn and moving it where it should
 * go is the only arrangement that survives the next addition. These
 * two functions are what make that possible: read the extent of a
 * run of entities, and shift that run bodily.
 */
function blockBounds(rows: string[]): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const row of rows) {
    const lines = row.split("\n");
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = Number(lines[i]);
      const value = Number(lines[i + 1]);
      if (!Number.isFinite(value)) continue;
      if (code === 10 || code === 11) {
        x0 = Math.min(x0, value);
        x1 = Math.max(x1, value);
      } else if (code === 20 || code === 21) {
        y0 = Math.min(y0, value);
        y1 = Math.max(y1, value);
      }
    }
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

/** Move a run of entities by dx, dy in millimetres. */
function translateBlock(rows: string[], dx: number, dy: number): string[] {
  return rows.map((row) => {
    const lines = row.split("\n");
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = Number(lines[i]);
      const value = Number(lines[i + 1]);
      if (!Number.isFinite(value)) continue;
      if (code === 10 || code === 11) lines[i + 1] = (value + dx).toFixed(2);
      else if (code === 20 || code === 21) lines[i + 1] = (value + dy).toFixed(2);
    }
    return lines.join("\n");
  });
}

export function buildProposalDxf(input: ProposalDxfInput): string {
  const prepared = squareToSheet(
    squareRoomsForDrawing(input.entries.filter((e) => e.anchor)),
  );

  const out: string[] = [];
  out.push(pair(0, "SECTION"), pair(2, "HEADER"));
  out.push(pair(9, "$INSUNITS"), pair(70, 4)); // millimetres
  out.push(pair(0, "ENDSEC"));

  const layers: [string, number][] = [
    [PROP_LAYER.existing, 7],
    [PROP_LAYER.existingText, 8],
    /*
     * Charlie's convention, not ours.
     *
     * His sheets are black geometry, green dimensions, red
     * annotation. Ours were red for everything new and white for
     * everything else, which made an imported sheet look foreign
     * beside the rest of a set -- and made the dimensions, the
     * thing most often read off a drawing, the same colour as the
     * notes.
     */
    [PROP_LAYER.walls, 7],
    [PROP_LAYER.openings, 7],
    [PROP_LAYER.beams, 7],
    [PROP_LAYER.dims, 3],
    [PROP_LAYER.elev, 7],
    [PROP_LAYER.elevNew, 7],
    [PROP_LAYER.notes, 1],
    [PROP_LAYER.compliance, 1],
    [SECTION_LAYER, 7],
    [JOIST_LAYER, 7],
    [BORDER_LAYER, 7],
    [TITLE_LAYER, 7],
  ];
  out.push(pair(0, "SECTION"), pair(2, "TABLES"));
  out.push(pair(0, "TABLE"), pair(2, "LAYER"), pair(70, layers.length));
  for (const [name, colour] of layers) {
    out.push(
      pair(0, "LAYER"),
      pair(2, name),
      pair(70, 0),
      pair(62, colour),
      pair(6, "CONTINUOUS"),
    );
  }
  out.push(pair(0, "ENDTAB"), pair(0, "ENDSEC"));

  out.push(pair(0, "SECTION"), pair(2, "ENTITIES"));
  // Where each band of the drawing starts, so it can be moved
  // into place once its real size is known.
  const marks: { name: string; from: number }[] = [];
  const mark = (name: string) => marks.push({ name, from: out.length });
  mark("plans");

  // ── Existing ────────────────────────────────────────────────────
  for (const e of prepared) {
    const poly = roomOutlineM(e);
    if (poly.length < 3) continue;
    out.push(...polyline(PROP_LAYER.existing, poly));
    const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
    const cz = poly.reduce((s, p) => s + p.z, 0) / poly.length;
    out.push(
      text(
        PROP_LAYER.existingText,
        { x: cx - 0.6, z: cz },
        200,
        e.room.name?.trim() || "Room",
      ),
    );
  }

  // ── Proposed ────────────────────────────────────────────────────
  const ext = input.extension;
  out.push(...polyline(PROP_LAYER.walls, ext.outline));

  /*
   * The knock-through, dashed in the drawing's sense: drawn as the
   * line it is and left on its own layer, so Charlie can switch it
   * to a dashed linetype in one action. R12 linetypes are declared
   * per-file and a file that declares one CAD does not have is a
   * file that will not open, which is a poor trade for a dash.
   */
  if (ext.knockThrough) {
    out.push(
      line(PROP_LAYER.walls, ext.knockThrough.a, ext.knockThrough.b),
    );
  }

  for (const o of ext.openings) {
    out.push(line(PROP_LAYER.openings, o.a, o.b));
    const mid = { x: (o.a.x + o.b.x) / 2, z: (o.a.z + o.b.z) / 2 };
    out.push(
      text(
        PROP_LAYER.openings,
        { x: mid.x - 1.2, z: mid.z + 0.45 },
        150,
        `${o.label} ${o.widthM.toFixed(2)} m`,
      ),
    );
  }

  for (const b of input.beams) {
    out.push(line(PROP_LAYER.beams, b.a, b.b));
    const mid = { x: (b.a.x + b.b.x) / 2, z: (b.a.z + b.b.z) / 2 };
    out.push(
      text(
        PROP_LAYER.beams,
        { x: mid.x - 0.3, z: mid.z - 0.3 },
        200,
        b.ref,
      ),
    );
  }

  // Overall size of the new work, written across it.
  const cx = ext.outline.reduce((s, p) => s + p.x, 0) / ext.outline.length;
  const cz = ext.outline.reduce((s, p) => s + p.z, 0) / ext.outline.length;
  out.push(
    text(
      PROP_LAYER.dims,
      { x: cx - 1.6, z: cz },
      250,
      `PROPOSED ${ext.widthM.toFixed(2)} x ${ext.depthM.toFixed(2)} m  (${ext.footprintM2.toFixed(1)} m2)`,
    ),
  );

  /*
   * The specification is a column, not a band.
   *
   * It was emitted as part of the plan band, so the band's measured
   * height became the length of the specification -- forty metres of
   * text with a seven-metre house at the top of it, and every other
   * band pushed below all that white paper. Marking it separately
   * lets the layout stand it beside the drawings instead.
   */
  mark("spec");

  // ── Written blocks, down the right-hand side ────────────────────
  const right = Math.max(...prepared.flatMap((e) => roomOutlineM(e)).map((p) => p.x), ...ext.outline.map((p) => p.x)) + 2;
  const top = Math.min(...prepared.flatMap((e) => roomOutlineM(e)).map((p) => p.z), ...ext.outline.map((p) => p.z));
  let y = top;
  const put = (layer: string, s: string, size = 120) => {
    out.push(text(layer, { x: right, z: y }, size, s));
    y += size / 1000 + 0.12;
  };

  put(PROP_LAYER.compliance, (input.projectName || "Proposed work").toUpperCase(), 260);
  if (input.subtitle) put(PROP_LAYER.compliance, input.subtitle, 150);
  y += 0.25;

  put(PROP_LAYER.compliance, "PLANNING ROUTE: " + routeLabel(input.report), 200);
  y += 0.15;
  for (const c of input.report.checks) {
    put(
      PROP_LAYER.compliance,
      `[${c.state.toUpperCase()}] ${c.rule}: ${c.detail}`,
    );
  }
  y += 0.4;

  if (input.beams.length) {
    put(PROP_LAYER.beams, "BEAM SCHEDULE", 200);
    for (const b of input.beams) {
      put(PROP_LAYER.beams, beamScheduleLine(b));
      put(PROP_LAYER.beams, "   carries: " + b.supports);
      /*
       * The take-down under the beam it belongs to.
       *
       * This is what the engineer's software asks for, so it goes
       * on the drawing rather than in a separate note nobody
       * carries to the desk with them. It states its own
       * assumptions, because a load computed from an assumed
       * build-up is an assumption.
       */
      const t = input.loads?.[b.ref];
      if (t) {
        for (const l of takeDownAsText(b.ref, b.spanM, t).slice(1)) {
          put(PROP_LAYER.beams, l);
        }
      }
    }
    put(
      PROP_LAYER.beams,
      "   Sections to the structural engineer's calculations. " +
        "No section on this drawing has been calculated.",
    );
    y += 0.4;
  }

  for (const g of input.notes) {
    put(PROP_LAYER.notes, g.heading.toUpperCase(), 170);
    for (const l of g.lines) put(PROP_LAYER.notes, "  " + l);
    y += 0.2;
  }

  /*
   * The faces, laid out in a row below the plan.
   *
   * Below rather than beside, because the plan is what gets read
   * first and a sheet of four elevations alongside it pushes the
   * plan off the screen the moment anybody zooms to fit. A metre
   * of clear space between each, which at 1:100 is a centimetre on
   * paper.
   */
  const schedule: ScheduleRow[] = [];

  mark("elevations");
  if (input.elevations?.length) {
    /*
     * Below everything above them, not just below the plan.
     *
     * The written blocks -- compliance, beam schedule, notes --
     * run down the right of the plan and are far longer than it.
     * Placing the elevations under the plan alone put them through
     * the middle of the notes. `y` is where the written column
     * actually ended, so that is what they clear.
     */
    const planBottom = Math.max(
      ...prepared.flatMap((e) => roomOutlineM(e)).map((p) => p.z),
      ...ext.outline.map((p) => p.z),
      y,
    );
    const planLeft = Math.min(
      ...prepared.flatMap((e) => roomOutlineM(e)).map((p) => p.x),
      ...ext.outline.map((p) => p.x),
    );
    /*
     * Also drawn at the origin now.
     *
     * Hanging the elevations four metres under the plan left a
     * thirty-metre hole inside the band once the layout pass
     * started moving whole bands around: the gap was measured as
     * part of the block.
     */
    let cursor = planLeft;
    const top = 0;
    void planBottom;

    for (const el of input.elevations) {
      /*
       * How wide this face actually draws.
       *
       * Not the existing face's width: seen end-on, the extension
       * projects past the house and is drawn beyond it, so
       * advancing the cursor by the existing width alone laid the
       * next elevation over the top of this one. Reported simply
       * as "overlapping", which it was.
       *
       * So the extent is taken over everything that will be
       * drawn -- the storeys, the new work and the ridge -- and
       * the row is laid out from that.
       */
      const extents: number[] = [0, el.existing.widthM];
      if (el.newWork) extents.push(el.newWork.u0, el.newWork.u1);
      if (el.ridge) extents.push(el.ridge.u);
      for (const o of el.newOpenings) extents.push(o.u0, o.u1);
      const drawnFrom = Math.min(...extents);
      const drawnTo = Math.max(...extents);
      const w = el.existing.widthM;
      // Elevation y is up, the drawing's z is down, so the face is
      // drawn from its base upward by subtracting from the base z.
      // Shifted so the leftmost thing drawn starts at the cursor,
      // whether that is the house or the extension beside it.
      const at = (u: number, y: number): Pt => ({
        x: cursor + (u - drawnFrom),
        z: top + 4 - y,
      });

      /*
       * Drawn as a wall, not as a rectangle.
       *
       * The outline version told a planning officer nothing about
       * what the street would see -- brick or render, tiled or
       * flat, where the openings sit in the wall. Charlie's gallery
       * sheets carry coursing across every elevation, and the
       * difference between those drawings and ours was most of why
       * his look like drawings.
       */
      const holes = el.existing.openings.map((o) => ({
        x0: o.u0,
        y0: o.y0,
        x1: o.u1,
        y1: o.y1,
      }));

      for (const st of el.existing.storeys) {
        const c = [
          at(st.u0, st.y0),
          at(st.u1, st.y0),
          at(st.u1, st.y1),
          at(st.u0, st.y1),
        ];
        out.push(...polyline(PROP_LAYER.elev, c));
        /*
         * Quoins and a plinth, not coursing.
         *
         * Seeing Charlie's own screen settled it: his elevations are
         * line drawings. What makes them read as a house is the
         * stepped quoin at each corner, a plinth band at the base
         * and a fascia at the eaves -- not brickwork drawn in.
         */
        for (const q of [
          ...quoins(st.u0, st.y0, st.y1, { side: "left" }),
          ...quoins(st.u1, st.y0, st.y1, { side: "right" }),
          ...plinth(st.u0, st.u1, st.y0),
        ]) {
          out.push(line(PROP_LAYER.elev, at(q.a.x, q.a.y), at(q.b.x, q.b.y)));
        }
      }
      let doorNo = 1;
      let windowNo = 1;

      /* The roof, assumed and said to be. */
      {
        const us = el.existing.storeys.flatMap((st) => [st.u0, st.u1]);
        const eavesY = Math.max(...el.existing.storeys.map((st) => st.y1));
        const roof = existingRoof(
          Math.min(...us),
          Math.max(...us),
          eavesY,
          input.houseForm ?? "semi",
          { seenFromTheSide: el.seenFromTheSide },
        );
        for (const r of roof.lines) {
          out.push(line(PROP_LAYER.elev, at(r.a.x, r.a.y), at(r.b.x, r.b.y)));
        }
        out.push(
          text(PROP_LAYER.notes, at(0, -1.95), 110, roof.note),
        );
      }

      /*
       * One opening per place on the wall.
       *
       * Each room contributes its own doors and windows, and on a
       * face shared by several rooms those land on top of each
       * other -- the rear elevation came out with a door drawn
       * through a window, which Harry spotted straight away. Two
       * openings in the same place on the same face is one opening
       * reported twice, so the wider one wins and the rest go.
       */
      const drawnOpenings: { u0: number; u1: number }[] = [];
      /*
       * Doors first, then the widest.
       *
       * Sorting on width alone meant a 1.4 m window suppressed the
       * 0.9 m door beside it and the house came out with no way in.
       * A door is the more important thing on an elevation and it
       * is never the duplicate.
       */
      const openings = [...el.existing.openings].sort((a, b) => {
        const aDoor = a.y0 < 0.3 ? 1 : 0;
        const bDoor = b.y0 < 0.3 ? 1 : 0;
        if (aDoor !== bDoor) return bDoor - aDoor;
        return b.u1 - b.u0 - (a.u1 - a.u0);
      });

      for (const o of openings) {
        /*
         * Touching counts as clashing.
         *
         * Requiring a quarter of overlap still let two doors sit
         * shoulder to shoulder on the rear elevation -- two rooms
         * reporting the same back door a few centimetres apart.
         * Anything within 400 mm of something already drawn is the
         * same opening seen twice.
         */
        const clash = drawnOpenings.some(
          (d) => Math.min(d.u1, o.u1) - Math.max(d.u0, o.u0) > -0.4,
        );
        if (clash) continue;
        drawnOpenings.push({ u0: o.u0, u1: o.u1 });

        // A window gets a frame, lights and a cill; a hole at floor
        // level is a door and gets panels.
        const detail =
          o.y0 < 0.3
            ? glazedDoor(o.u0, o.y0, o.u1, o.y1)
            : [
                ...windowDetail(o.u0, o.y0, o.u1, o.y1),
                // Quoined jambs each side, as on his drawings.
                ...quoins(o.u0, o.y0, o.y1, { side: "right", blockMm: 250 }),
                ...quoins(o.u1, o.y0, o.y1, { side: "left", blockMm: 250 }),
              ];
        for (const d of detail) {
          out.push(line(PROP_LAYER.elev, at(d.a.x, d.a.y), at(d.b.x, d.b.y)));
        }
        /*
         * Say which is which.
         *
         * At sheet scale a door and a window are both a box with
         * bars in it, and on the rear elevation the door could not
         * be picked out at all. A reference under each opening
         * settles it, and gives the schedule something to point at.
         */
        const isDoor = o.y0 < 0.3;
        const ref = isDoor ? `D${doorNo++}` : `W${windowNo++}`;
        out.push(
          text(
            PROP_LAYER.dims,
            at((o.u0 + o.u1) / 2 - 0.12, o.y0 - (isDoor ? 0.42 : 0.3)),
            110,
            ref,
          ),
        );
        schedule.push({
          ref,
          kind: isDoor ? "Door" : "Window",
          widthMm: Math.round((o.u1 - o.u0) * 1000),
          heightMm: Math.round((o.y1 - o.y0) * 1000),
          elevation: proposedElevationName(el.side, input.gardenFace ?? "south"),
          note: isDoor ? "Existing" : "Existing",
        });
      }

      if (el.newWork) {
        const n = el.newWork;
        out.push(
          ...polyline(PROP_LAYER.elevNew, [
            at(n.u0, n.y0),
            at(n.u1, n.y0),
            at(n.u1, n.y1),
            at(n.u0, n.y1),
          ]),
        );
        for (const q of plinth(n.u0, n.u1, n.y0)) {
          out.push(line(PROP_LAYER.elevNew, at(q.a.x, q.a.y), at(q.b.x, q.b.y)));
        }
        if (el.ridge) {
          out.push(
            line(PROP_LAYER.elevNew, at(n.u0, n.y1), at(el.ridge.u, el.ridge.y)),
            line(PROP_LAYER.elevNew, at(el.ridge.u, el.ridge.y), at(n.u1, n.y1)),
          );
          // Tiles on the new slope, both sides of the ridge.
          for (const t of [
            ...tileHatch(
              { x: n.u0, y: n.y1 },
              { x: el.ridge.u, y: n.y1 },
              { x: el.ridge.u, y: el.ridge.y },
              { x: el.ridge.u, y: el.ridge.y },
            ),
            ...tileHatch(
              { x: el.ridge.u, y: n.y1 },
              { x: n.u1, y: n.y1 },
              { x: el.ridge.u, y: el.ridge.y },
              { x: el.ridge.u, y: el.ridge.y },
            ),
          ]) {
            out.push(line(PROP_LAYER.elevNew, at(t.a.x, t.a.y), at(t.b.x, t.b.y)));
          }
        }
        for (const o of el.newOpenings) {
          out.push(
            ...polyline(PROP_LAYER.elevNew, [
              at(o.u0, o.y0),
              at(o.u1, o.y0),
              at(o.u1, o.y1),
              at(o.u0, o.y1),
            ]),
          );
        }
      }

      out.push(line(PROP_LAYER.elev, at(-0.6, 0), at(w + 0.6, 0)));

      /* Levels, as a planning drawing carries them. */
      {
        const eaves = Math.max(...el.existing.storeys.map((st) => st.y1));
        for (const [y, label] of [
          [0, "GF FFL \u00b10.00"],
          [eaves, `Eaves +${eaves.toFixed(2)}`],
        ] as [number, string][]) {
          out.push(
            line(PROP_LAYER.dims, at(-1.1, y), at(-0.2, y)),
            text(PROP_LAYER.dims, at(-1.1, y + 0.12), 110, label),
          );
        }
      }

      /* Overall width and height, in red, as on the gallery sheets. */
      {
        const topY = Math.max(
          ...el.existing.storeys.map((st) => st.y1),
          el.ridge ? el.ridge.y : 0,
        );
        out.push(
          line(PROP_LAYER.dims, at(0, -0.45), at(w, -0.45)),
          line(PROP_LAYER.dims, at(0, -0.6), at(0, -0.3)),
          line(PROP_LAYER.dims, at(w, -0.6), at(w, -0.3)),
          text(PROP_LAYER.dims, at(w / 2 - 0.4, -0.75), 130, (w * 1000).toFixed(0)),
          line(PROP_LAYER.dims, at(w + 0.5, 0), at(w + 0.5, topY)),
          text(PROP_LAYER.dims, at(w + 0.65, topY / 2), 130, (topY * 1000).toFixed(0)),
        );
      }
      out.push(
        text(
          PROP_LAYER.elev,
          at(0, -0.9),
          180,
          proposedElevationName(el.side, input.gardenFace ?? "south").toUpperCase(),
        ),
      );
      if (!el.newWork) {
        out.push(
          text(PROP_LAYER.elev, at(0, -1.5), 120, "No change to this face."),
        );
      }
      cursor += drawnTo - drawnFrom + 3;
    }
  }


  mark("extras");
  /* The practice's NB note, as on every gallery sheet. */
  if (input.elevations?.length) {
    let noteY = 0;
    for (const nb of NB_NOTE) {
      out.push(
        /* Left of the plans, clear of them. Dropping it at x=0 put
           the whole note across the proposed kitchen. */
        text(PROP_LAYER.notes, { x: -22, z: noteY - 1 }, nb === "NB:" ? 150 : 120, nb),
      );
      noteY += 0.35;
    }
  }

  mark("section");
  /* ── The section ────────────────────────────────────────────────
   *
   * Charlie's first look at these drawings said they were basic and
   * named what was missing: a section and a joist layout. A plan
   * says where the walls go; a section says how the thing is built,
   * and it is the sheet Building Control reads.
   *
   * It is placed below the elevations, in its own band, so a long
   * specification cannot push it off the sheet.
   */
  {
    const sec = buildSection(
      input.extension.depthM,
      input.heightM ?? 3,
      input.eavesHeightM ?? 2.8,
      input.roof ?? "flat",
    );
    // Below everything drawn so far.
    /*
     * Directly under the drawing, not fourteen metres below it.
     *
     * The first version dropped the section a fixed distance below
     * the lowest room, which on a terrace left most of a sheet of
     * blank paper between the plan and the section and made both
     * unreadably small when fitted to a page. The gap is now
     * measured from what is actually drawn, and it is one bay.
     */
    /*
     * Below everything already on the sheet, whatever that is.
     *
     * Measuring the drop from the rooms alone ignored the
     * elevations, which sit in their own band under the plan -- so
     * the joist layout came down on top of them and the rear
     * elevation had a grid across it. Reading the lowest point
     * actually drawn is the only measurement that cannot go stale
     * as more is added.
     */
    let lowest = 0;
    for (const row of out) {
      const ys = row.match(/\n(?:20|21)\n(-?[\d.]+)/g);
      if (!ys) continue;
      for (const hit of ys) {
        const v = Number(hit.split("\n")[2]);
        if (Number.isFinite(v)) lowest = Math.min(lowest, v / 1000);
      }
    }
    /*
     * Placed in drawn coordinates, not model ones.
     *
     * Everything here is written through line(), which negates z to
     * get CAD's y-up. The section is built y-up already, so passing
     * its points straight through put it above the plan instead of
     * below it, with the gap doubled. Converting once, here, is the
     * only place that has to know.
     */
    const originX = 0;
    /*
     * Clear of the plan, and clear of the notes.
     *
     * Four metres looked right in the abstract and put the section
     * through the extension on a real sheet; the joist layout,
     * placed to the right of the section, landed underneath the
     * specification column. Drawings go down the sheet, notes stay
     * on the right, and nothing shares a band with anything else.
     */
    /*
     * Drawn at the origin; the layout pass puts it in place.
     *
     * Measuring the lowest point and dropping below it was right
     * when each band placed itself. Now that every band is measured
     * and moved afterwards, doing both applied the offset twice and
     * the sheet grew to 140 m tall.
     */
    const baseY = 0;
    const at = (p: Pt): Pt => ({ x: originX + p.x, z: -(baseY + p.z) });

    for (const l of sec.lines) {
      out.push(line(SECTION_LAYER, at(l.a), at(l.b)));
    }
    /*
     * Insulation, drawn as insulation.
     *
     * A section with a line labelled "100 floor insulation" is a
     * list. The batt symbol is what a builder and a Building
     * Control officer actually look for, and it shows at a glance
     * where the line of insulation is continuous and where it is
     * not.
     */
    for (const band of sec.insulation ?? []) {
      for (const h of insulationHatch(band.x0, band.y0, band.x1, band.y1)) {
        out.push(line(PROP_LAYER.dims, at({ x: h.a.x, z: h.a.z }), at({ x: h.b.x, z: h.b.z })));
      }
    }
    for (const d of sec.dims) {
      out.push(line(PROP_LAYER.dims, at(d.a), at(d.b)));
      const mid = {
        x: (d.a.x + d.b.x) / 2,
        z: (d.a.z + d.b.z) / 2 + (d.vertical ? 0 : 0.18),
      };
      out.push(text(PROP_LAYER.dims, at(mid), 120, d.text));
    }
    for (const n of sec.notes) {
      if (n.leaderTo) out.push(line(PROP_LAYER.notes, at(n.at), at(n.leaderTo)));
      out.push(text(PROP_LAYER.notes, at(n.at), 110, n.text));
    }
    out.push(
      text(SECTION_LAYER, at({ x: 0, z: -3.2 }), 200, "SECTION A-A"),
    );

    /* ── Joist layout ───────────────────────────────────────────── */
    const joists = buildJoistLayout(
      input.extension.depthM,
      input.extension.widthM,
    );
    const joistBaseY = baseY - sec.heightM - 4;
    const jat = (p: Pt): Pt => ({ x: originX + p.x, z: -(joistBaseY + p.z) });
    out.push(
      ...polyline(JOIST_LAYER, [
        jat({ x: 0, z: 0 }),
        jat({ x: input.extension.widthM, z: 0 }),
        jat({ x: input.extension.widthM, z: input.extension.depthM }),
        jat({ x: 0, z: input.extension.depthM }),
      ]),
    );
    for (const j of joists.joists) {
      out.push(line(JOIST_LAYER, jat(j.a), jat(j.b)));
    }
    out.push(
      text(JOIST_LAYER, jat({ x: 0, z: -0.6 }), 200, "PROPOSED CEILING JOIST LAYOUT"),
    );
    let jy = -1.2;
    for (const n of joists.notes) {
      out.push(text(PROP_LAYER.notes, jat({ x: 0, z: -jy }), 110, n));
      jy += 0.45;
    }
    for (const b of input.beams) {
      out.push(
        text(
          PROP_LAYER.beams,
          jat({ x: 0, z: -jy }),
          120,
          `${b.ref}: ${steelCallout(b.section)} — ${b.bearingMm} mm bearing each end`,
        ),
      );
      jy += 0.45;
    }
    out.push(
      text(
        PROP_LAYER.notes,
        jat({ x: 0, z: -jy }),
        110,
        lintelNote(Math.round(input.extension.widthM * 1000)),
      ),
    );
  }


  /* ── Existing beside proposed ───────────────────────────────────
   *
   * A proposal sheet that shows only the proposal makes the reader
   * hold the existing plan in their head. Charlie's sets put the
   * two side by side, and a planning officer comparing them should
   * not have to open a second file.
   *
   * The existing is the same rooms with nothing added -- drawn to
   * the left, far enough clear that the two never touch.
   */
  {
    let minX = Infinity;
    let maxX = -Infinity;
    for (const e of prepared) {
      for (const p of roomOutlineM(e)) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
      }
    }
    if (Number.isFinite(minX)) {
      const shift = -(maxX - minX) - 6;
      for (const e of prepared) {
        const poly = roomOutlineM(e).map((p) => ({ x: p.x + shift, z: p.z }));
        if (poly.length < 3) continue;
        out.push(...polyline(PROP_LAYER.existing, poly));
        const cx = poly.reduce((a, p) => a + p.x, 0) / poly.length;
        const cz = poly.reduce((a, p) => a + p.z, 0) / poly.length;
        out.push(
          text(PROP_LAYER.existingText, { x: cx, z: cz }, 150, e.room.name || "Room"),
        );
      }
      out.push(
        text(
          PROP_LAYER.existing,
          { x: minX + shift, z: -1.2 },
          220,
          "EXISTING GROUND FLOOR",
        ),
      );
      out.push(
        text(
          PROP_LAYER.walls,
          { x: minX, z: -1.2 },
          220,
          "PROPOSED GROUND FLOOR",
        ),
      );
    }
  }

  /* ── Dimension chains, north point, schedule and block plan ────
   *
   * The drawing of the building was right before any of this; what
   * was missing was everything a submission needs around it. A plan
   * with no dimensions is set out by scaling off it, which is the
   * one thing every note on the sheet tells a builder not to do.
   */
  {
    const xs: number[] = [];
    const zs: number[] = [];
    for (const e of prepared) {
      for (const p of roomOutlineM(e)) {
        xs.push(p.x);
        zs.push(p.z);
      }
    }
    if (xs.length) {
      const minZ = Math.min(...zs);
      const maxX = Math.max(...xs);
      const across = dimensionChain(xs, "x", Math.min(...zs) - 1.2, -0.6);
      const down = dimensionChain(zs, "z", maxX + 0.6, 0.6);
      for (const d of [...across.lines, ...down.lines]) {
        out.push(line(PROP_LAYER.dims, d.a, d.b));
      }
      for (const t of [...across.texts, ...down.texts]) {
        out.push(text(PROP_LAYER.dims, t.at, t.heightMm, t.text));
      }

      const north = northPoint(
        { x: maxX + 4, z: minZ - 1 },
        0.8,
        input.gardenFace ?? "south",
      );
      for (const l of north.lines) out.push(line(PROP_LAYER.dims, l.a, l.b));
      for (const t of north.texts) {
        out.push(text(PROP_LAYER.dims, t.at, t.heightMm, t.text));
      }

      mark("blockplan");
      /* Block plan, indicative, with the licence warning on it. */
      const footprint = prepared.flatMap((e) => roomOutlineM(e));
      const hull = [
        { x: Math.min(...xs), z: Math.min(...zs) },
        { x: Math.max(...xs), z: Math.min(...zs) },
        { x: Math.max(...xs), z: Math.max(...zs) },
        { x: Math.min(...xs), z: Math.max(...zs) },
      ];
      void footprint;
      const bp = blockPlan(hull, input.extension.outline, {
        rearBoundaryM: input.rearBoundaryM,
        sideBoundaryM: input.sideBoundaryM,
      });
      const bx = 0;
      const shift = (p: Pt): Pt => ({ x: p.x + bx, z: p.z });
      for (const l of bp.lines) out.push(line(PROP_LAYER.walls, shift(l.a), shift(l.b)));
      for (const t of bp.texts) {
        out.push(text(PROP_LAYER.walls, shift(t.at), t.heightMm, t.text));
      }
      let ny = Math.max(...zs) + 2;
      for (const nline of bp.note) {
        out.push(text(PROP_LAYER.notes, { x: bx, z: ny }, 120, nline));
        ny += 0.4;
      }
    }

    /* The schedule, under the block plan. */
    let sy = Math.max(...zs, 0) + 8;
    for (const row of scheduleLines(schedule)) {
      out.push(text(PROP_LAYER.notes, { x: Math.min(...xs, 0) - 30, z: sy }, 120, row));
      sy += 0.4;
    }
  }

  /*
   * Arrange the bands before the border goes round them.
   *
   * Each block is measured where it was drawn and moved to sit
   * under the one above with a constant gap. The border is drawn
   * afterwards so it fits what is actually there.
   */
  {
    /*
     * Two columns, shortest first.
     *
     * Stacking every band in one column left the right-hand two
     * thirds of the sheet empty and the drawings small. Packing
     * them into two columns -- each new band going under whichever
     * column is currently shorter -- fills the paper and lets the
     * same sheet be read at a bigger scale.
     */
    const GAP = 3500;
    const COL_GAP = 5000;
    marks.push({ name: "end", from: out.length });

    const spec = marks.findIndex((m) => m.name === "spec");
    const bands: { from: number; to: number; b: NonNullable<ReturnType<typeof blockBounds>> }[] = [];
    for (let i = 0; i < marks.length - 1; i += 1) {
      if (i === spec) continue;
      const rows = out.slice(marks[i].from, marks[i + 1].from);
      const b = blockBounds(rows);
      if (b) bands.push({ from: marks[i].from, to: marks[i + 1].from, b });
    }

    const widest = Math.max(...bands.map((x) => x.b.x1 - x.b.x0), 1);
    const colX = [0, widest + COL_GAP];
    const colY = [0, 0];

    for (const band of bands) {
      // The wider half of a pair of plans deserves the full width,
      // so anything close to the widest band spans both columns.
      const spans = band.b.x1 - band.b.x0 > widest * 0.75;
      const col = spans
        ? 0
        : colY[0] >= colY[1]
          ? 0
          : 1;
      const targetY = spans ? Math.min(colY[0], colY[1]) : colY[col];
      const dx = colX[spans ? 0 : col] - band.b.x0;
      const dy = targetY - band.b.y1;
      const moved = translateBlock(out.slice(band.from, band.to), dx, dy);
      for (let k = 0; k < moved.length; k += 1) out[band.from + k] = moved[k];
      const bottom = band.b.y0 + dy - GAP;
      if (spans) {
        colY[0] = bottom;
        colY[1] = bottom;
      } else {
        colY[col] = bottom;
      }
    }

    // The specification stands to the right of both columns, top
    // aligned with the first drawing.
    if (spec >= 0) {
      const rows = out.slice(marks[spec].from, marks[spec + 1].from);
      const sb = blockBounds(rows);
      if (sb) {
        const moved = translateBlock(
          rows,
          colX[1] + widest + COL_GAP - sb.x0,
          0 - sb.y1,
        );
        for (let k = 0; k < moved.length; k += 1) {
          out[marks[spec].from + k] = moved[k];
        }
      }
    }
  }

  /* ── Border, title block and register ───────────────────────────
   *
   * A sheet without a number cannot be referred to in an email, and
   * a drawing with no status gets built from when it was only ever
   * a sketch. Both go bottom right, where every set in the office
   * already carries them.
   */
  {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const row of out) {
      const m = row.match(/\n(?:10|11)\n(-?[\d.]+)\n(?:20|21)\n(-?[\d.]+)/g);
      if (!m) continue;
      for (const hit of m) {
        const nums = hit.split("\n").filter((v) => /^-?[\d.]+$/.test(v));
        const x = Number(nums[1]);
        const y = Number(nums[3]);
        if (Number.isFinite(x)) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
        }
        if (Number.isFinite(y)) {
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
    }
    if (Number.isFinite(x0)) {
      const pad = 1500;
      const bx0 = x0 - pad;
      const bx1 = x1 + pad + 14000; // room for the notes column
      const by0 = y0 - pad - 7000; // room for the title block
      const by1 = y1 + pad;
      const corner = (x: number, y: number): Pt => ({ x: x / 1000, z: -y / 1000 });
      out.push(
        ...polyline(BORDER_LAYER, [
          corner(bx0, by0),
          corner(bx1, by0),
          corner(bx1, by1),
          corner(bx0, by1),
        ]),
      );

      const tbW = 14000;
      const tbH = 6000;
      out.push(
        ...polyline(TITLE_LAYER, [
          corner(bx1 - tbW, by0),
          corner(bx1, by0),
          corner(bx1, by0 + tbH),
          corner(bx1 - tbW, by0 + tbH),
        ]),
      );
      let ty = by0 + tbH - 1000;
      const put = (value: string, h = 260) => {
        out.push(text(TITLE_LAYER, corner(bx1 - tbW + 400, ty), h, value));
        ty -= h + 320;
      };
      put((input.projectName || "Proposed work").toUpperCase(), 380);
      if (input.subtitle) put(input.subtitle, 240);
      put("Proposed plans, section and joist layout", 280);
      put(
        `${input.drawingNumber || "TM-101"}   Rev A   1:50 @ A3   ${
          input.status || "For building regulations"
        }`,
        240,
      );
      put(`TM Architectural Designs Ltd — ${new Date().toISOString().slice(0, 10)}`, 220);

      ty = by0 + tbH + 1200;
      for (const row of [
        "DRAWING REGISTER",
        "TM-100    Existing plans and elevations        1:100",
        "TM-101    Proposed plans, section, joists      1:50",
        "TM-102    Proposed elevations                  1:100",
      ].reverse()) {
        out.push(text(TITLE_LAYER, corner(bx1 - tbW + 400, ty), 230, row));
        ty += 420;
      }
    }
  }

  out.push(pair(0, "ENDSEC"), pair(0, "EOF"));
  return out.join("\n") + "\n";
}

function routeLabel(r: ComplianceReport): string {
  switch (r.route) {
    case "permitted-development":
      return "PERMITTED DEVELOPMENT — all rules tested and passed";
    case "prior-approval":
      return "PRIOR APPROVAL — larger extension, neighbour consultation (42 days)";
    case "full-application":
      return "FULL PLANNING APPLICATION REQUIRED";
    default:
      return "NOT DETERMINED — one or more rules could not be tested, see below";
  }
}
