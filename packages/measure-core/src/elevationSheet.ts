/**
 * Elevations drawn to the standard an LPA and Building Control read.
 *
 * The old elevations were a shape with some windows in it and a line
 * under it. What a planning officer actually looks for is a set of
 * things our drawings did not have: a heavy silhouette against a
 * thin interior, a ground line that runs past the building, datum
 * markers down the side with real levels on them, a vertical
 * dimension chain, the roof pitch called out, material hatching that
 * says brick and tile, leaders naming the finishes, hinge lines
 * showing which way a casement opens, and the rainwater goods.
 *
 * ── Lineweight is information, not decoration ─────────────────────
 *
 * The hierarchy carries meaning: 0.50 mm is the cut edge of the
 * building against the sky, 0.25 mm is a built element — a frame, a
 * cill, a lintel, a roof edge — and 0.13 mm is everything that is
 * drawn about the building rather than part of it: hatching, datums,
 * dimensions. A drawing with one lineweight reads as a diagram.
 *
 * ── Nothing here says "assumed" ───────────────────────────────────
 *
 * The old sheets carried "indicative — not surveyed" under every
 * elevation, which is the right thing to say when nothing is known
 * and the wrong thing to print when the caller has passed exact
 * heights. Values come from the model; where a caller genuinely has
 * none, it passes none and the sheet says so once, in the notes,
 * rather than under every view.
 */

export type ElevationLayer =
  | "A-ELEV-WALL"
  | "A-ELEV-ROOF"
  | "A-ELEV-GLAZ"
  | "A-ELEV-DIMS"
  | "A-ELEV-ANNO"
  | "A-ELEV-HATCH"
  | "A-ELEV-SERV";

/** Layer, colour, and lineweight in hundredths of a millimetre. */
export const ELEVATION_LAYERS: {
  name: ElevationLayer;
  colour: number;
  lineweightMm: number;
}[] = [
  { name: "A-ELEV-WALL", colour: 7, lineweightMm: 0.5 },
  { name: "A-ELEV-ROOF", colour: 7, lineweightMm: 0.25 },
  { name: "A-ELEV-GLAZ", colour: 7, lineweightMm: 0.25 },
  { name: "A-ELEV-DIMS", colour: 3, lineweightMm: 0.13 },
  { name: "A-ELEV-ANNO", colour: 1, lineweightMm: 0.13 },
  { name: "A-ELEV-HATCH", colour: 8, lineweightMm: 0.13 },
  { name: "A-ELEV-SERV", colour: 4, lineweightMm: 0.25 },
];

export type ElevSheetOpening = {
  /** Set by the view: how much detail this opening carries. */
  plain?: boolean;
  detail?: "plain" | "modern" | "detailed";
  /**
   * How much of the building's detail the drawing carries.
   *
   * ── Three levels, because there are three jobs ─────────────
   *
   * "detailed" is the working drawing: levels, dimension
   * chains, material callouts, brick coursing, planked doors,
   * articulated piers. It is for building from.
   *
   * "plain" is the practice's elevation style: the building,
   * its roof detail and a scale bar, with nothing measuring it.
   * The doors keep the pattern they actually have, because on
   * the older stock that pattern is what the building looks
   * like.
   *
   * "modern" is plain with the stock detail dropped as well —
   * flush door faces, no planking, no arched heads. Charlie's
   * observation is that the newer a building is the less there
   * is to draw, and drawing planks on a flush panel door is
   * worse than drawing nothing.
   *
   * `plain: true` still means "plain", so nothing that already
   * sets it has to change.
   */
  detailLevel?: "plain" | "modern" | "detailed";
  /** A stack on the ridge; omit for a house that has none. */
  chimney?: boolean;
  /**
   * Where the stack stands along the face, in metres.
   *
   * A detached house carries it about three quarters along, over
   * the breast. A terrace or a semi carries it on the party
   * wall, so from one unit's elevation it is at the edge.
   */
  chimneyAtM?: number;
  /** Metres from the left of the face. */
  u0: number;
  u1: number;
  /** Metres above finished ground level. */
  sillM: number;
  headM: number;
  kind: "casement" | "fixed" | "sliding" | "door" | "bifold" | "sash" | "garage";
  /** A segmental head, as the older timber garage doors have. */
  arched?: boolean;
  /** Boarded doors: the spacing of the boards, in metres. */
  boardM?: number;
  /**
   * A door's pattern, where it is not a plain flush leaf.
   *
   * ── A library, because a door is five minutes ──────────────
   *
   * Charlie's words: "I spend like 5 mins drawing a door in
   * details", and the detail is the whole reason an existing
   * elevation takes him a day. Position and size come off the
   * floor plan; what they cannot give is which door it is, and a
   * correctly-placed generic rectangle still has to be redrawn by
   * hand.
   *
   * So the patterns the stock round here actually has, chosen per
   * opening. Not a drawing of a specific door -- a four-panel
   * door is a four-panel door -- but enough that a facade reads
   * as the building rather than as a diagram of it.
   *
   *   victorian        four panels and a fanlight over
   *   six-panel        the Georgian arrangement, no fanlight
   *   half-glazed      solid below the rail, glazed above in
   *                    four lights: the commonest back door
   *   sash-1over1      one pane over one, late Victorian onward
   *   sash-2over2      two over two, with a vertical bar
   *   sash-6over6      six over six, Georgian
   *   casement-toplight  a top light over the opening lights
   *
   * Left unset, an opening is drawn as it always was.
   */
  style?:
    | "victorian"
    | "six-panel"
    | "half-glazed"
    | "sash-1over1"
    | "sash-2over2"
    | "sash-6over6"
    | "casement-toplight";
  /**
   * Leaves in a sliding or folding set.
   *
   * A three-panel bifold and a four-panel one are different
   * products at different prices, so the number is the client's
   * to state rather than something derived from the width.
   */
  panels?: number;
  /** Which jamb the casement is hinged on, seen from outside. */
  hinge?: "left" | "right";
};

export type ElevationSpec = {
  /** FRONT, REAR, LEFT SIDE, RIGHT SIDE. */
  name: string;
  /** SOUTH-WEST, NORTH-EAST … printed after the name. */
  orientation?: string;
  widthM: number;
  /** Levels, all above finished ground level at the front of the house. */
  dpcM: number;
  groundFflM: number;
  firstFflM?: number;
  eavesM: number;
  ridgeM?: number;
  pitchDeg?: number;
  /** Hipped roofs come in at each end; a gable does not. */
  roof: "gable" | "hipped" | "mono" | "flat";
  /**
   * Which way the ridge runs relative to the face being drawn.
   *
   * A house has one roof, and it looks different depending on
   * which side you stand on. Looking at the gable end you see the
   * triangle; standing at the eaves side you see the roof slope
   * projected as a band between the eaves line and the ridge
   * behind it. Drawing the triangle on all four faces — which is
   * what a single `roof` setting did — gives a building with two
   * roofs at right angles to each other, and it is the first thing
   * anyone who reads elevations would notice.
   */
  roofView?: "gable-end" | "eaves-side";
  /**
   * Nobody measured this building.
   *
   * ── Why it has to be on the drawing ──────────────────────────
   *
   * A pack drawn from an email with no figures in it is a complete
   * set of elevations and plans at a plausible size, and it looks
   * exactly like one drawn from a survey. The job row says the
   * width was a default; the sheet does not, and the sheet is the
   * thing that gets attached to an email. A note in a database
   * about a document that has left the building is not a warning,
   * it is an archaeological record.
   */
  provisional?: boolean;
  /**
   * A lower block in front of, or beside, the main building.
   *
   * ── The hole this fills ──────────────────────────────────────
   *
   * The floor plans have shown a rear extension since the plan
   * model was written. The elevations never have: HouseElevations
   * is a width, a depth, a number of storeys and a roof, and a
   * single-storey rear extension is none of those things. So a
   * "full" pack showed the proposed work on two sheets and a
   * house that was never being altered on the other — which is
   * not a drafting shortfall, it is a planning application that
   * cannot be submitted.
   *
   * A wing is deliberately thin: where it starts and stops across
   * the face, how high its eaves and ridge are, which way its
   * roof runs, and what is in its wall. That is enough to draw a
   * rear extension, a side extension, an outrigger or a porch,
   * and it does not pretend to be a general massing model.
   */
  wings?: {
    /** Across the face, in the same metres as the openings. */
    u0: number;
    u1: number;
    eavesM: number;
    /** Equal to the eaves for a flat roof. */
    ridgeM?: number;
    /**
     * Which way the roof falls.
     *
     *   "lean-to-left" / "lean-to-right"  mono, rising towards
     *                                     the house behind
     *   "gable"                           ridge in the middle
     *   "flat"                            parapet or trim only
     */
    roof?: "lean-to-left" | "lean-to-right" | "gable" | "flat";
    openings?: ElevSheetOpening[];
    /** PROPOSED, EXISTING … written under it when there is room. */
    label?: string;
  }[];
  /**
   * The span the roof pitches over, where it is not this face.
   *
   * On the eaves side the ridge height follows from the depth of
   * the building, not its width, so deriving it from the face
   * being drawn gave each of the four views a different ridge on
   * the same house. Callers that pass `ridgeM` do not need this.
   */
  spanM?: number;
  /**
   * The scale printed under the title; false where a sheet says it.
   */
  scaleNote?: string | false;
  /**
   * Strip the drawing back to the building itself.
   *
   * ── What plain mode is for ─────────────────────────────────
   *
   * A working elevation carries the levels, the chains, the
   * material callouts and the pitch, because somebody has to
   * build from it. There are places that want none of that: a
   * design-and-access statement, a client's first look, a street
   * scene where four houses sit side by side, a drawing being
   * traced over in a render. On those, the annotation is noise
   * and the massing is the whole point.
   *
   * So this is a view of the same model with everything that
   * describes the building removed and everything that is the
   * building kept: walls, openings, roof. It is not a different
   * elevation, which is the reason it is a flag rather than a
   * second generator — the moment it became a second generator
   * the two would start to disagree about the house.
   */
  plain?: boolean;
  /**
   * How much of the building's detail the drawing carries.
   *
   * ── Three levels, because there are three jobs ─────────────
   *
   * "detailed" is the working drawing: levels, dimension
   * chains, material callouts, brick coursing, planked doors,
   * articulated piers. It is for building from.
   *
   * "plain" is the practice's elevation style: the building,
   * its roof detail and a scale bar, with nothing measuring it.
   * The doors keep the pattern they actually have, because on
   * the older stock that pattern is what the building looks
   * like.
   *
   * "modern" is plain with the stock detail dropped as well —
   * flush door faces, no planking, no arched heads. Charlie's
   * observation is that the newer a building is the less there
   * is to draw, and drawing planks on a flush panel door is
   * worse than drawing nothing.
   *
   * `plain: true` still means "plain", so nothing that already
   * sets it has to change.
   */
  detailLevel?: "plain" | "modern" | "detailed";
  /** A stack on the ridge; omit for a house that has none. */
  chimney?: boolean;
  /**
   * Where the stack stands along the face, in metres.
   *
   * A detached house carries it about three quarters along, over
   * the breast. A terrace or a semi carries it on the party
   * wall, so from one unit's elevation it stands at the edge.
   */
  chimneyAtM?: number;
  /**
   * Draw the roof as a plane rather than as a roof.
   *
   * No ridge cap, no fascia or gutter, no tile courses: just the
   * outline of the roof closed against the top of the wall.
   * Follows `plain` unless set on its own, because a plain
   * elevation with a fully detailed eaves looks like an
   * unfinished drawing rather than a deliberate one.
   */
  simpleRoof?: boolean;
  /**
   * Multiplier on every label on this view.
   *
   * A view reduced onto a sheet with three others is read at the
   * same arm's length as one on its own, from lettering a
   * fraction of the size. The sheet asks for larger text rather
   * than the view guessing where it will end up.
   */
  textScale?: number;
  openings: ElevSheetOpening[];
  /** Rainwater and services shown on this face. */
  rwpAt?: number[];
  svpAt?: number;
  flueAt?: number;
  /** Front doors get a canopy where the house has one. */
  canopy?: boolean;
  materials?: {
    roof?: string;
    walls?: string;
    windows?: string;
  };
};

type Row = string;
const pair = (code: number, value: string | number) => code + "\n" + value;
const mm = (v: number) => v / 1000;

/**
 * The smallest text that goes on a drawing, in millimetres.
 *
 * At 1:100 a 95 mm character is 0.95 mm on the paper, which is
 * legible on a single view blown up on screen and gone by the time
 * four of them are on one sheet — the scale-bar numerals and the
 * dimension figures were the first to go. 130 mm is 1.3 mm on an
 * A3 print, which is about the floor for something a checker has
 * to read without leaning in. Sizes are set relative to this so
 * the whole sheet moves together.
 */
const MIN_TEXT = 150;

/**
 * How wide one character of MIN_TEXT-high text is, in metres.
 *
 * Several places need to know where a label ends: to clear the
 * coursing behind it, to right-align it, to keep it inside a gap
 * between openings. They each carried their own guess at the
 * character width, so changing the text size or the font's advance
 * silently left the holes and the alignments wrong. Derived once
 * from the font's own advance instead.
 */
const CHAR_W = (MIN_TEXT / 1000) * 0.59;

/** Everything is built in metres and written in millimetres, y up. */
function line(layer: string, a: [number, number], b: [number, number]): Row {
  return [
    pair(0, "LINE"),
    pair(8, layer),
    pair(10, (a[0] * 1000).toFixed(1)),
    pair(20, (a[1] * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(11, (b[0] * 1000).toFixed(1)),
    pair(21, (b[1] * 1000).toFixed(1)),
    pair(31, "0.0"),
  ].join("\n");
}

function rawText(
  layer: string,
  at: [number, number],
  heightMm: number,
  value: string,
): Row {
  return [
    pair(0, "TEXT"),
    pair(8, layer),
    pair(10, (at[0] * 1000).toFixed(1)),
    pair(20, (at[1] * 1000).toFixed(1)),
    pair(30, "0.0"),
    pair(40, heightMm.toFixed(1)),
    pair(1, value.replace(/\n/g, " ")),
  ].join("\n");
}

/**
 * A dashed line, drawn as dashes.
 *
 * R12 linetypes mean a LTYPE table and a per-entity reference, and
 * every consumer then has to honour it. Drawing the gaps is uglier
 * code and renders identically everywhere, which for datum lines
 * and hinge indicators is the trade worth making.
 */
function dashed(
  layer: string,
  a: [number, number],
  b: [number, number],
  dashM = 0.12,
): Row[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [];
  const steps = Math.max(1, Math.floor(len / (dashM * 2)));
  const out: Row[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t0 = (i * 2 * dashM) / len;
    const t1 = Math.min(((i * 2 + 1) * dashM) / len, 1);
    out.push(
      line(
        layer,
        [a[0] + dx * t0, a[1] + dy * t0],
        [a[0] + dx * t1, a[1] + dy * t1],
      ),
    );
  }
  return out;
}

/* ── Hatching ──────────────────────────────────────────────────────
 *
 * Drawn as lines rather than a HATCH entity. A real HATCH is a
 * boundary path plus a pattern definition, and R12 consumers vary in
 * what they do with it; lines look the same in every reader and can
 * be clipped around the openings, which is the part that matters.
 */

function brickHatch(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  holes: { x0: number; y0: number; x1: number; y1: number }[],
): Row[] {
  const out: Row[] = [];
  const course = mm(300);

  /*
   * Each course is the wall minus the openings it crosses, worked
   * out as intervals rather than by walking the course in steps.
   *
   * Stepping along and stopping at the first blocked sample left a
   * stub of coursing poking into the reveal, because the step and
   * the edge of the opening do not line up. Subtracting the
   * intervals lands the line exactly on the reveal every time.
   */
  for (let y = y0 + course; y < y1; y += course) {
    let runs: [number, number][] = [[x0, x1]];
    for (const h of holes) {
      if (y <= h.y0 || y >= h.y1) continue;
      const next: [number, number][] = [];
      for (const [a, b] of runs) {
        if (h.x1 <= a || h.x0 >= b) {
          next.push([a, b]);
          continue;
        }
        if (h.x0 > a) next.push([a, h.x0]);
        if (h.x1 < b) next.push([h.x1, b]);
      }
      runs = next;
    }
    for (const [a, b] of runs) {
      if (b - a > 0.15) out.push(line("A-ELEV-HATCH", [a, y], [b, y]));
    }
  }
  return out;
}

function tileHatch(
  left: [number, number],
  right: [number, number],
  apexL: [number, number],
  apexR: [number, number],
): Row[] {
  const out: Row[] = [];
  const rise = Math.min(apexL[1], apexR[1]) - left[1];
  if (rise <= 0) return out;
  const gauge = mm(300);
  const rows = Math.max(1, Math.floor(rise / gauge));
  for (let r = 1; r <= rows; r += 1) {
    const t = (r * gauge) / rise;
    out.push(
      line(
        "A-ELEV-HATCH",
        [left[0] + (apexL[0] - left[0]) * t, left[1] + (apexL[1] - left[1]) * t],
        [right[0] + (apexR[0] - right[0]) * t, right[1] + (apexR[1] - right[1]) * t],
      ),
    );
  }
  return out;
}

/* ── Openings ───────────────────────────────────────────────────── */

function opening(o: ElevSheetOpening): Row[] {
  const out: Row[] = [];
  const f = mm(70);
  const box = (
    layer: string,
    a: number,
    b: number,
    c: number,
    d: number,
  ) => {
    out.push(
      line(layer, [a, b], [c, b]),
      line(layer, [c, b], [c, d]),
      line(layer, [c, d], [a, d]),
      line(layer, [a, d], [a, b]),
    );
  };

  box("A-ELEV-GLAZ", o.u0, o.sillM, o.u1, o.headM);
  box("A-ELEV-GLAZ", o.u0 + f, o.sillM + f, o.u1 - f, o.headM - f);

  /*
   * Cill and lintel, projecting past the reveal.
   *
   * Off in plain mode: the reference drawings this style follows
   * show openings flush — an outer frame, an inner frame and the
   * mullions, and nothing banding out past the jambs.
   */
  /*
   * ── Cills and thresholds, 50 x 50, oversailing 50 ──────────
   *
   * Every opening sits on something. A window has a cill under
   * it and a door has a step, both 50 deep and both running 50
   * past the reveal at each end, which is the practice's
   * detail and the thing that stops an opening reading as a
   * hole punched in a wall.
   *
   * These were taken out of plain mode as "projecting cills",
   * which was the wrong call: a cill is part of the building,
   * not a note about it. What plain mode drops is the lintel
   * band over the head, which is notation about what carries
   * the opening rather than something you can see.
   */
  const over = mm(50);
  const cill = mm(50);
  /*
   * Nothing projects below the ground line.
   *
   * A garage door goes straight onto the slab, so a cill under
   * it would be drawn into the earth — which is what it looked
   * like: three doors sitting on a step that could not exist.
   */
  if (o.sillM > cill + 0.001) out.push(
    line("A-ELEV-GLAZ", [o.u0 - over, o.sillM], [o.u1 + over, o.sillM]),
    line("A-ELEV-GLAZ", [o.u0 - over, o.sillM - cill], [o.u1 + over, o.sillM - cill]),
    line("A-ELEV-GLAZ", [o.u0 - over, o.sillM], [o.u0 - over, o.sillM - cill]),
    line("A-ELEV-GLAZ", [o.u1 + over, o.sillM], [o.u1 + over, o.sillM - cill]),
  );
  if (!o.plain) {
    const lOver = mm(80);
    const d = mm(70);
    out.push(
      line("A-ELEV-GLAZ", [o.u0 - lOver, o.headM], [o.u1 + lOver, o.headM]),
      line("A-ELEV-GLAZ", [o.u0 - lOver, o.headM + d], [o.u1 + lOver, o.headM + d]),
    );
  }

  /*
   * ── A sash is divided across, not along ────────────────────
   *
   * A casement is a frame with vertical mullions in it. A sash
   * is two leaves that slide past each other, so the line that
   * matters is the meeting rail across the middle — draw it
   * with mullions instead and you have drawn a casement and
   * called it a sash, which is the sort of thing that gets
   * built wrong.
   */
  /*
   * ── A boarded garage door ──────────────────────────────────
   *
   * Vertical boards in a frame, with a segmental head on the
   * older ones. There is nothing else to it and that is the
   * point: on a modern building the door is a rectangle, and
   * the detail belongs on the stock that has it.
   */
  if (o.kind === "garage") {
    /*
     * On a modern building the door is a face in a frame. The
     * planks and the segmental head belong to the stock that
     * has them, and drawing them on a flush sectional door is
     * worse than drawing nothing at all.
     */
    if (o.detail === "modern") return out;
    const board = o.boardM ?? 0.3;
    const rise = o.arched ? Math.min(0.2, (o.u1 - o.u0) * 0.07) : 0;
    const spring = o.headM - f - rise;

    if (o.arched) {
      /*
       * The arc as a chord of a circle through the two springing
       * points and the crown, which is what a segmental arch is.
       */
      const half = (o.u1 - o.u0) / 2 - f;
      const r = (half * half + rise * rise) / (2 * rise);
      const cx = (o.u0 + o.u1) / 2;
      const cy = spring - (r - rise);
      const span = Math.asin(half / r);
      const steps = 20;
      for (let i = 0; i < steps; i += 1) {
        const a0 = Math.PI / 2 - span + ((2 * span) * i) / steps;
        const a1 = Math.PI / 2 - span + ((2 * span) * (i + 1)) / steps;
        out.push(
          line(
            "A-ELEV-GLAZ",
            [cx - r * Math.cos(a0), cy + r * Math.sin(a0)],
            [cx - r * Math.cos(a1), cy + r * Math.sin(a1)],
          ),
        );
      }
    }

    // The boards, stopping under the arch.
    for (let x = o.u0 + f + board; x < o.u1 - f - 0.02; x += board) {
      const dx = Math.abs(x - (o.u0 + o.u1) / 2);
      const half = (o.u1 - o.u0) / 2 - f;
      const top = o.arched
        ? spring + rise * Math.sqrt(Math.max(0, 1 - (dx / half) ** 2))
        : o.headM - f;
      out.push(line("A-ELEV-GLAZ", [x, o.sillM + f], [x, top]));
    }
    return out;
  }

  if (o.kind === "sash") {
    const mid = (o.sillM + o.headM) / 2;
    out.push(
      // The meeting rail, which is deeper than a glazing bar.
      line("A-ELEV-GLAZ", [o.u0 + f, mid - mm(30)], [o.u1 - f, mid - mm(30)]),
      line("A-ELEV-GLAZ", [o.u0 + f, mid + mm(30)], [o.u1 - f, mid + mm(30)]),
    );
    /*
     * Two over two unless the style says otherwise.
     *
     * That was the only pattern here, because it is what most of
     * the stock round here has -- but a Georgian six-over-six and
     * a late-Victorian one-over-one are different windows, and
     * drawing all three the same is the thing that makes an
     * existing elevation a diagram of the house rather than the
     * house.
     */
    const panes =
      o.style === "sash-6over6" ? 3 : o.style === "sash-1over1" ? 1 : 2;
    for (let i = 1; i < panes; i += 1) {
      const bar = o.u0 + ((o.u1 - o.u0) * i) / panes;
      out.push(
        line("A-ELEV-GLAZ", [bar, o.sillM + f], [bar, mid - mm(30)]),
        line("A-ELEV-GLAZ", [bar, mid + mm(30)], [bar, o.headM - f]),
      );
    }
    if (o.style === "sash-6over6") {
      // Three wide and two high in each sash.
      const lower = o.sillM + f + (mid - mm(30) - o.sillM - f) / 2;
      const upper = mid + mm(30) + (o.headM - f - mid - mm(30)) / 2;
      out.push(
        line("A-ELEV-GLAZ", [o.u0 + f, lower], [o.u1 - f, lower]),
        line("A-ELEV-GLAZ", [o.u0 + f, upper], [o.u1 - f, upper]),
      );
    }
    // Horns on the upper sash, which is what dates it.
    out.push(
      line("A-ELEV-GLAZ", [o.u0 + f, mid - mm(90)], [o.u0 + f + mm(45), mid - mm(90)]),
      line("A-ELEV-GLAZ", [o.u1 - f - mm(45), mid - mm(90)], [o.u1 - f, mid - mm(90)]),
    );
    return out;
  }

  /*
   * Mullions, for the openings that have them.
   *
   * A sliding or folding set is divided by its own leaves and a
   * door by its panels, and both were getting the generic
   * mullions as well: a three-leaf bifold came out with three
   * mullions and two leaf joints over the top of each other,
   * reading as four panels. Only a casement or a fixed light is
   * divided this way.
   */
  const lights = Math.max(1, Math.round((o.u1 - o.u0) / 0.7));
  if (o.kind === "casement" || o.kind === "fixed") {
    for (let i = 1; i < lights; i += 1) {
      const x = o.u0 + ((o.u1 - o.u0) * i) / lights;
      out.push(line("A-ELEV-GLAZ", [x, o.sillM + f], [x, o.headM - f]));
    }
  }

  /*
   * Which way it opens.
   *
   * A casement gets the standard dashed V with its apex on the
   * hinge; a slider gets an arrow. Without it an elevation does not
   * say whether a habitable room has an escape window, which is a
   * Part B question.
   */
  const lightW = (o.u1 - o.u0) / lights;

  if (o.kind === "casement" && !o.plain) {
    /*
     * One indicator, on the opening light, not on every pane.
     *
     * A V in each of four lights turns a window into a lattice at
     * 1:100 and says something untrue as well: a casement has fixed
     * lights beside the opener. The outer light on the hinge side
     * carries it, and only where there is room for it to read.
     */
    if (lightW >= 0.45) {
      const i = o.hinge === "right" ? lights - 1 : 0;
      const a = o.u0 + lightW * i + f;
      const b = a + lightW - 2 * f;
      const apexX = o.hinge === "right" ? b : a;
      const farX = o.hinge === "right" ? a : b;
      const mid = (o.sillM + o.headM) / 2;
      /*
       * On the thin layer, because it is not a built thing.
       *
       * The hinge V was drawn at 0.25 mm alongside the frames and
       * cills, so a mark saying which way the sash swings carried
       * the same weight as the sash. Opening indicators, like
       * dimensions, describe the building rather than being part
       * of it, and belong at 0.13.
       */
      out.push(
        ...dashed("A-ELEV-ANNO", [farX, o.sillM + f], [apexX, mid], 0.1),
        ...dashed("A-ELEV-ANNO", [apexX, mid], [farX, o.headM - f], 0.1),
      );
    }
  } else if (o.kind === "sliding" || o.kind === "bifold") {
    /*
     * ── The leaves, and separately the way it opens ────────────
     *
     * A folding set's leaf joints are the product: a three-panel
     * bifold and a four-panel one are different things at
     * different prices, and the drawing has to say which. They
     * were never drawn — what looked like leaves was the generic
     * mullion spacing landing near enough to pass, which is why
     * a 2.7 m three-leaf set came out with four panels in it.
     *
     * The arrow is a different matter. That is notation about
     * how the set works rather than part of it, so it goes in
     * plain mode with the other indicators.
     */
    const leaves = o.panels ?? (o.kind === "bifold" ? 3 : 2);
    for (let i = 1; i < leaves; i += 1) {
      const x = o.u0 + ((o.u1 - o.u0) * i) / leaves;
      out.push(
        line("A-ELEV-GLAZ", [x - mm(25), o.sillM + f], [x - mm(25), o.headM - f]),
        line("A-ELEV-GLAZ", [x + mm(25), o.sillM + f], [x + mm(25), o.headM - f]),
      );
    }
    if (!o.plain) {
      const y = (o.sillM + o.headM) / 2;
      out.push(
        line("A-ELEV-ANNO", [o.u0 + 0.2, y], [o.u1 - 0.2, y]),
        line("A-ELEV-ANNO", [o.u1 - 0.2, y], [o.u1 - 0.35, y + 0.08]),
        line("A-ELEV-ANNO", [o.u1 - 0.2, y], [o.u1 - 0.35, y - 0.08]),
      );
    }
  }

  /*
   * Reflection: one diagonal per light, inside that light.
   *
   * Two diagonals struck across the whole opening crossed the
   * mullions and the hinge indicator, which at small pane sizes
   * read as broken glass. Kept within the pane and dropped
   * entirely where the pane is too narrow to show it.
   */
  if (lightW >= 0.4 && !o.plain) {
    for (let i = 0; i < lights; i += 1) {
      const a = o.u0 + lightW * i + f * 2;
      const b = a + lightW - f * 4;
      if (b <= a) continue;
      // A door's lower panel is solid, so nothing reflects in it.
      const lo =
        o.kind === "door" || o.kind === "bifold"
          ? o.sillM + (o.headM - o.sillM) * 0.38 + f * 2
          : o.sillM + f * 2;
      const hi = o.headM - f * 2;
      const span = Math.min(b - a, (hi - lo) * 0.55);
      out.push(line("A-ELEV-HATCH", [a, hi - span], [a + span, hi]));
    }
  }

  if (o.kind === "door" && o.style === "victorian" && o.detail !== "modern") {
    /*
     * ── Four panels and a fanlight ─────────────────────────
     *
     * The pattern on most of the stock round here: a transom
     * near the head with a light over it, and four panels
     * below in two pairs — a short pair at the top and a long
     * pair beneath. Drawn as the door's own geometry rather
     * than as decoration, so it survives into plain mode: it
     * is what the door is, not a note about it.
     */
    const h = o.headM - o.sillM;
    const transom = o.headM - Math.min(0.45, h * 0.2);
    const inset = mm(110);
    const midRail = o.sillM + h * 0.52;
    const centre = (o.u0 + o.u1) / 2;

    out.push(
      // Transom, and the fanlight over it in three lights.
      line("A-ELEV-GLAZ", [o.u0 + f, transom], [o.u1 - f, transom]),
      line("A-ELEV-GLAZ", [o.u0 + f, transom - mm(50)], [o.u1 - f, transom - mm(50)]),
      line("A-ELEV-GLAZ", [o.u0 + (o.u1 - o.u0) / 3, transom], [o.u0 + (o.u1 - o.u0) / 3, o.headM - f]),
      line("A-ELEV-GLAZ", [o.u1 - (o.u1 - o.u0) / 3, transom], [o.u1 - (o.u1 - o.u0) / 3, o.headM - f]),
    );

    // The four panels, as inset rectangles.
    const panel = (x0: number, y0: number, x1: number, y1: number) =>
      out.push(
        line("A-ELEV-GLAZ", [x0, y0], [x1, y0]),
        line("A-ELEV-GLAZ", [x1, y0], [x1, y1]),
        line("A-ELEV-GLAZ", [x1, y1], [x0, y1]),
        line("A-ELEV-GLAZ", [x0, y1], [x0, y0]),
      );
    const top0 = midRail + inset;
    const top1 = transom - mm(50) - inset;
    const bot0 = o.sillM + inset;
    const bot1 = midRail - inset;
    panel(o.u0 + inset, top0, centre - inset / 2, top1);
    panel(centre + inset / 2, top0, o.u1 - inset, top1);
    panel(o.u0 + inset, bot0, centre - inset / 2, bot1);
    panel(centre + inset / 2, bot0, o.u1 - inset, bot1);
  } else if (o.kind === "door" && o.style === "six-panel") {
    /*
     * The Georgian arrangement: three pairs of panels, no
     * fanlight. Two short at the top, two tall in the middle, two
     * short at the bottom -- which is what distinguishes it from
     * the Victorian door at a glance, and the distinction a
     * client means when they say "not that one".
     */
    const h = o.headM - o.sillM;
    const inset = mm(110);
    const centre = (o.u0 + o.u1) / 2;
    const bands: [number, number][] = [
      [o.sillM + inset, o.sillM + h * 0.28],
      [o.sillM + h * 0.34, o.sillM + h * 0.72],
      [o.sillM + h * 0.78, o.headM - inset],
    ];
    for (const [y0, y1] of bands) {
      for (const [x0, x1] of [
        [o.u0 + inset, centre - inset / 2],
        [centre + inset / 2, o.u1 - inset],
      ] as [number, number][]) {
        out.push(
          line("A-ELEV-GLAZ", [x0, y0], [x1, y0]),
          line("A-ELEV-GLAZ", [x1, y0], [x1, y1]),
          line("A-ELEV-GLAZ", [x1, y1], [x0, y1]),
          line("A-ELEV-GLAZ", [x0, y1], [x0, y0]),
        );
      }
    }
  } else if (o.kind === "door" && o.style === "half-glazed") {
    /* Solid below the rail, four lights above: the back door on
     * most of this stock, and the one a garden door replaces. */
    const h = o.headM - o.sillM;
    const rail = o.sillM + h * 0.45;
    const centre = (o.u0 + o.u1) / 2;
    const mid = rail + (o.headM - rail) / 2;
    out.push(
      line("A-ELEV-GLAZ", [o.u0 + f, rail], [o.u1 - f, rail]),
      line("A-ELEV-GLAZ", [centre, rail], [centre, o.headM - f]),
      line("A-ELEV-GLAZ", [o.u0 + f, mid], [o.u1 - f, mid]),
    );
  } else if (o.kind === "door") {
    // A door reaches the ground; the panel below the rail is solid.
    const rail = o.sillM + (o.headM - o.sillM) * 0.38;
    out.push(line("A-ELEV-GLAZ", [o.u0 + f, rail], [o.u1 - f, rail]));
  }

  /*
   * ── Sashes and top lights ──────────────────────────────────
   *
   * Drawn as the window's own geometry, like the door panels, so
   * they survive into a plain drawing: a six-over-six sash is
   * what the window *is*, not a note about it, and a plain
   * elevation of a Georgian house with blank rectangles in it is
   * not a plainer drawing of that house but a drawing of a
   * different one.
   */
  /*
   * A top light, which is what makes a 1930s casement that
   * window. Drawn as the window's own geometry like the sash
   * bars, so it survives into a plain drawing.
   */
  if (o.style === "casement-toplight") {
    const head = o.headM - f - Math.min(0.45, (o.headM - o.sillM) * 0.28);
    out.push(line("A-ELEV-GLAZ", [o.u0 + f, head], [o.u1 - f, head]));
  }

  if (o.kind === "door" && !o.plain) {
    /*
     * The threshold and the handle.
     *
     * A door drawn as a rectangle to the ground has no level
     * threshold on it, and Part M is one of the things the front
     * elevation is read for. The step is drawn 150 mm proud of the
     * reveal and the handle on the leaf side away from the hinge.
     */
    const step = mm(150);
    out.push(
      line("A-ELEV-GLAZ", [o.u0 - step, o.sillM], [o.u1 + step, o.sillM]),
      line("A-ELEV-GLAZ", [o.u0 - step, o.sillM - mm(60)], [o.u1 + step, o.sillM - mm(60)]),
      line("A-ELEV-GLAZ", [o.u0 - step, o.sillM], [o.u0 - step, o.sillM - mm(60)]),
      line("A-ELEV-GLAZ", [o.u1 + step, o.sillM], [o.u1 + step, o.sillM - mm(60)]),
    );
    const handleX = o.hinge === "right" ? o.u0 + mm(150) : o.u1 - mm(150);
    const handleY = o.sillM + 1.0;
    out.push(
      line("A-ELEV-GLAZ", [handleX, handleY - mm(60)], [handleX, handleY + mm(60)]),
    );
  }

  return out;
}

/**
 * A board running parallel to a roof slope, inside the edge.
 *
 * The verge on a gable reads as two lines: the edge of the roof
 * and the barge board behind it. Offsetting perpendicular rather
 * than vertically keeps the board a constant width whatever the
 * pitch, which is what it is in reality and what stops a shallow
 * roof looking like it has a plank on it.
 */
function bargeBoard(
  a: [number, number],
  b: [number, number],
  depthM = 0.18,
): Row[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  // (dy, -dx) points into the roof for a slope drawn left to right.
  const nx = (dy / len) * depthM;
  const ny = (-dx / len) * depthM;
  return [line("A-ELEV-ROOF", [a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny])];
}

/**
 * A chimney stack on the ridge, with its cap and a pot.
 *
 * Drawn in both modes. It was in neither, and on the practice's
 * own drawings every elevation has one — a house with a ridge and
 * no stack reads as a new build, which is the wrong thing to say
 * about a Victorian semi.
 */
function chimney(atX: number, baseY: number, widthM = 0.9, aboveM = 0.95): Row[] {
  const h = aboveM;
  const x0 = atX - widthM / 2;
  const x1 = atX + widthM / 2;
  const top = baseY + h;
  const cap = 0.1;
  return [
    line("A-ELEV-WALL", [x0, baseY], [x0, top]),
    line("A-ELEV-WALL", [x1, baseY], [x1, top]),
    // Corbelled cap, oversailing the stack both sides.
    line("A-ELEV-WALL", [x0 - 0.07, top], [x1 + 0.07, top]),
    line("A-ELEV-WALL", [x0 - 0.07, top], [x0 - 0.07, top + cap]),
    line("A-ELEV-WALL", [x1 + 0.07, top], [x1 + 0.07, top + cap]),
    line("A-ELEV-WALL", [x0 - 0.07, top + cap], [x1 + 0.07, top + cap]),
    // One pot.
    line("A-ELEV-ROOF", [atX - 0.13, top + cap], [atX - 0.13, top + cap + 0.32]),
    line("A-ELEV-ROOF", [atX + 0.13, top + cap], [atX + 0.13, top + cap + 0.32]),
    line("A-ELEV-ROOF", [atX - 0.13, top + cap + 0.32], [atX + 0.13, top + cap + 0.32]),
  ];
}

/**
 * How far the roof oversails the wall.
 *
 * 200 is the practice's eaves figure and is right on a detailed
 * drawing where the fascia and gutter sit in front of the wall
 * and separate the two. On the plain drawing there is nothing in
 * between, and at 200 the verge board landed within 20 of the
 * wall face — one line, and the wall appeared to run to the
 * ridge. 300 gives the step something to be seen in.
 */
function simpleRoofOverhang(spec: ElevationSpec): number {
  const detail = spec.detailLevel ?? (spec.plain === true ? "plain" : "detailed");
  return (spec.simpleRoof ?? detail !== "detailed") ? 0.3 : 0.2;
}

/* ── The view ──────────────────────────────────────────────────── */

/**
 * One elevation, drawn in its own local frame with the ground line
 * at y = 0 and the left of the building at x = 0.
 *
 * Returning rows in a local frame is what lets the caller place each
 * view in its own bounding box: the overlapping output came from
 * views that knew where they were on the sheet.
 */
export function buildElevationView(spec: ElevationSpec): {
  rows: Row[];
  /** Extent in metres, so the caller can space views without guessing. */
  width: number;
  height: number;
} {
  const out: Row[] = [];
  /*
   * Every label on this view goes through here, so one setting
   * moves the lot and nothing is left behind at the old size.
   */
  const tScale = spec.textScale ?? 1;
  // Label widths have to grow with the labels, or the coursing
  // punch-outs and the right-aligned leaders are sized for text
  // that is no longer there.
  const charW = CHAR_W * tScale;
  const text = (
    layer: string,
    at: [number, number],
    heightMm: number,
    value: string,
  ) => rawText(layer, at, heightMm * tScale, value);

  const W = spec.widthM;
  // The roof pitches over the span, which is only this face on a
  // gable end; see `spanM`.
  const span = spec.spanM ?? W;
  const pitch =
    spec.pitchDeg ??
    (spec.ridgeM && spec.ridgeM > spec.eavesM
      ? (Math.atan(((spec.ridgeM - spec.eavesM) * 2) / span) * 180) / Math.PI
      : 0);
  const ridge =
    spec.ridgeM ??
    (spec.roof === "flat" || spec.roof === "mono"
      ? spec.eavesM
      : spec.eavesM + (span / 2) * Math.tan((pitch * Math.PI) / 180));

  // ── Silhouette, heavy ──────────────────────────────────────────
  /*
   * ── Where a wall stops ───────────────────────────────────────
   *
   * At the eaves, which is the wall plate -- and the fascia and
   * the gutter hang in front of it, below that line. Drawn to the
   * eaves, the corner of the building was a line running straight
   * up through both of them to the roof edge, which is what
   * Charlie meant by the walls extending into the fascia. In a
   * line drawing the gutter is simply in the way.
   *
   * On a gable end nothing crosses the face, so the wall does
   * reach the eaves there and the rake takes over above it.
   */
  const eavesSide = (spec.roofView ?? "gable-end") === "eaves-side";
  /*
   * Exactly at the underside of the gutter, not near it. Stopping
   * the wall twenty millimetres short left a hairline gap at the
   * corner -- invisible at 1:100 and caught at once by the gate
   * that asks whether the silhouette closes, which is the gate
   * doing its job.
   *
   * One figure for every detail level, deliberately. The detailed
   * gutter has a deeper profile, so matching it would move the
   * wall between styles -- and the wall is the building, which
   * does not change because the drawing is drawn more plainly.
   * At 245 the corner is behind the gutter either way.
   */
  const wallTopM = eavesSide ? spec.eavesM - mm(245) : spec.eavesM;

  out.push(
    line("A-ELEV-WALL", [0, 0], [0, wallTopM]),
    line("A-ELEV-WALL", [W, 0], [W, wallTopM]),
  );

  // 300 at the eaves and verge, so the roof oversails visibly.
  const o = simpleRoofOverhang(spec);
  const view = spec.roofView ?? "gable-end";
  const detail =
    spec.detailLevel ?? (spec.plain === true ? "plain" : "detailed");
  const plain = detail !== "detailed";

  /*
   * ── Fabric, figures and draughting ───────────────────────────
   *
   * One flag used to decide everything, so "draw it plainly" also
   * meant "leave the rainwater goods off". A house has gutters and
   * downpipes whether or not the drawing is hatched; an elevation
   * issued without them is not a plain drawing, it is a wrong one,
   * and no LPA would take it. Three different questions were being
   * answered by one boolean:
   *
   *   • fabric      -- gutters, fascia, downpipes. Parts of the
   *                    building. Always drawn.
   *   • figures     -- dimension chains, datums, levels, the scale
   *                    bar. What makes it a drawing rather than a
   *                    picture. Off only on the plainest setting,
   *                    which exists for showing a client massing.
   *   • draughting  -- tile courses, brick hatching, cill and
   *                    lintel detail. Taste, and what Charlie
   *                    meant by "the more modern the building the
   *                    less details". Detailed only.
   */
  const rainwater = true;
  /*
   * Gutters yes, downpipes no.
   *
   * The gutter is the line that makes an eaves read as an eaves,
   * so it stays. A downpipe is a vertical the full height of the
   * wall a few hundred millimetres in from the corner -- which on
   * a plain elevation is indistinguishable from a corner, an
   * expansion joint or a change of material, and on a gable end
   * it was the busiest thing on the drawing. Charlie asked for
   * them off; they are notation, not geometry, and nothing about
   * the building is lost with them gone.
   */
  const downpipes = false;
  const figures = detail !== "plain";
  const simpleRoof = spec.simpleRoof ?? plain;

  /*
   * ── Where the ridge actually starts and stops ────────────────
   *
   * A hipped roof seen from the eaves side is a trapezoid: the
   * eaves run the full width, the ridge is shorter, and the two
   * are joined by the hips. The code drew the ridge full width
   * and closed each end with a vertical verge, which is a gable's
   * outline, and then drew the hips inside it -- so a triple
   * garage came out as a rectangle with two diagonals ruled
   * across it. Square, as Harry put it.
   *
   * The inset is not a proportion of the width. A hip rises at the
   * roof pitch over a horizontal run of half the building's depth,
   * so the run is fixed by the depth and the pitch and nothing
   * else; on a 9.6 m wide, 6 m deep garage that is 2.22 m, and on
   * a narrow one it would be the same 2.22 m. Capped at 45% of the
   * width only so the two hips cannot cross on a building deeper
   * than it is wide, which is a pyramid roof and wants its own
   * drawing rather than a wrong one.
   */
  const hipped = spec.roof === "hipped" && ridge > spec.eavesM;
  const hipInset =
    hipped && view === "eaves-side"
      ? Math.min(
          (ridge - spec.eavesM) / Math.tan((pitch * Math.PI) / 180),
          (W + 2 * o) * 0.45,
        )
      : 0;
  /** The ends of the ridge line, which on a gable are the verges. */
  const ridgeL = -o + hipInset;
  const ridgeR = W + o - hipInset;

  if (spec.roof !== "flat" && spec.roof !== "mono" && view === "eaves-side") {
    /*
     * The eaves side: the slope seen face-on, not a second gable.
     *
     * From here the roof plane projects as a band the full width of
     * the house, closed by the verge at each end, with the ridge
     * line along the top. The courses run horizontally across it,
     * which is also what tells a reader at a glance that this is
     * the long side and not the end.
     */
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, spec.eavesM]),
      line("A-ELEV-WALL", [ridgeL, ridge], [ridgeR, ridge]),
      ...(simpleRoof
        ? []
        : tileHatch(
            [-o, spec.eavesM],
            [W + o, spec.eavesM],
            [ridgeL, ridge],
            [ridgeR, ridge],
          )),
    );
    if (hipped) {
      // The hips close the ends. No verge: there is no gable here.
      out.push(
        line("A-ELEV-WALL", [-o, spec.eavesM], [ridgeL, ridge]),
        line("A-ELEV-WALL", [W + o, spec.eavesM], [ridgeR, ridge]),
      );
    } else {
      // A gable seen side-on: the verge closes each end vertically.
      out.push(
        line("A-ELEV-WALL", [-o, spec.eavesM], [-o, ridge]),
        line("A-ELEV-WALL", [W + o, spec.eavesM], [W + o, ridge]),
      );
    }
  } else if (spec.roof === "gable") {
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [W / 2, ridge]),
      line("A-ELEV-WALL", [W / 2, ridge], [W + o, spec.eavesM]),
      ...(simpleRoof
        ? []
        : tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [W / 2, ridge], [W / 2, ridge])),
    );
  } else if (spec.roof === "hipped") {
    const inset = W * 0.25;
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [inset, ridge]),
      line("A-ELEV-ROOF", [inset, ridge], [W - inset, ridge]),
      line("A-ELEV-WALL", [W - inset, ridge], [W + o, spec.eavesM]),
      ...(simpleRoof
        ? []
        : tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [inset, ridge], [W - inset, ridge])),
    );
  } else if (spec.roof === "mono") {
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, ridge]),
      ...(simpleRoof
        ? []
        : tileHatch([-o, spec.eavesM], [W + o, spec.eavesM], [-o, ridge], [W + o, ridge])),
    );
  } else {
    out.push(line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, spec.eavesM]));
  }

  /*
   * Fascia, gutter and ridge, to the practice's own figures.
   *
   * Fascia 200 deep under the roof edge, gutter 65 deep by 100
   * wide hung off it, ridge 100. Drawn as the separate lines they
   * are rather than one eaves line, because that is what makes the
   * eaves read as a detail and not as the edge of a shape.
   */
  if (simpleRoof) {
    /*
     * ── A roof that still reads as a roof ──────────────────────
     *
     * Stripping the eaves detail took the eaves line with it and
     * left the slopes running down to a corner with nothing
     * joining them. The first fix closed it with a single line,
     * which was structurally right and looked like a cardboard
     * box: no ridge, no verge, no fascia, no stack.
     *
     * The practice's own drawings keep all four and carry none of
     * the hatching or the measuring, which is the distinction
     * that actually matters. So the roof keeps the lines that
     * make it a roof — the edge, the board behind it, the line
     * where it lands on the wall, the ridge, the chimney — and
     * loses the tile courses and the gutter profile.
     */
    /*
     * ── The eaves belong to the eaves side ───────────────────
     *
     * The fascia and the gutter were ruled the full width of
     * every face, including the gable ends -- where there is no
     * gutter to draw. A gable end shows brickwork up to the rake
     * and a barge board along it, with the eaves appearing only
     * as a short return at each bottom corner. Two horizontals
     * across that face are a different building.
     *
     * The returns are kept at both ends on both views: on a
     * gable end they are the ends of the gutter on the faces
     * either side of you, seen edge-on, and leaving them out
     * floats the roof off the wall.
     */
    const across: Row[] = eavesSide
      ? [
          line("A-ELEV-ROOF", [-o, spec.eavesM - mm(180)], [W + o, spec.eavesM - mm(180)]),
        ]
      : [];
    out.push(
      line("A-ELEV-WALL", [-o, spec.eavesM], [W + o, spec.eavesM]),
      // The fascia under the roof edge.
      ...across,
      line("A-ELEV-ROOF", [-o, spec.eavesM], [-o, spec.eavesM - mm(180)]),
      line("A-ELEV-ROOF", [W + o, spec.eavesM], [W + o, spec.eavesM - mm(180)]),
      /*
       * And the gutter hung off it.
       *
       * The comment here used to read "one board, not a gutter",
       * which was the whole trouble: the house lost its rainwater
       * goods because the drawing was being drawn plainly. One
       * line below the fascia, closed at each end -- the profile
       * without the section through it.
       */
      ...(rainwater
        ? [
            ...(eavesSide
              ? [
                  line("A-ELEV-ROOF", [-o, spec.eavesM - mm(245)], [W + o, spec.eavesM - mm(245)]),
                ]
              : []),
            line("A-ELEV-ROOF", [-o, spec.eavesM - mm(180)], [-o, spec.eavesM - mm(245)]),
            line("A-ELEV-ROOF", [W + o, spec.eavesM - mm(180)], [W + o, spec.eavesM - mm(245)]),
          ]
        : []),
    );
    if (ridge > spec.eavesM) {
      if (view === "eaves-side") {
        /*
         * ── The verge has to be clear of the wall ───────────
         *
         * The board was set 180 in from a 200 overhang, which
         * put it 20 off the face of the wall below — close
         * enough to read as one line, so the wall appeared to
         * carry on up to the ridge. At 100 in from a 300
         * overhang there is 200 of daylight between the verge
         * and the wall, and the roof reads as sitting on top
         * of the building rather than being part of it.
         *
         * The ridge gets a cap: two lines, not one, because a
         * single line at the apex is the edge of the roof and
         * a cap is a tile sitting over it.
         */
        /* The cap runs the ridge, not the building. On a hip the
         * two stop short of the ends, and the verge boards are
         * left off entirely -- a hipped roof has no verge, and
         * drawing one is what made the ends look vertical. */
        /*
         * ── A cap that sits on the ridge ───────────────────────
         *
         * It was drawn 50 proud at each end, so its top line ran
         * from -350 to 8750 while the ridge it stands on ran from
         * -300 to 8700. The box never closed, and what Charlie
         * saw was a ridge floating above the roof.
         *
         * A ridge tile does oversail a little in life. It does
         * not oversail the verge it dies into, and at 1:100 fifty
         * millimetres is half a line width -- all cost, no
         * information.
         */
        out.push(
          line("A-ELEV-ROOF", [ridgeL, ridge - mm(100)], [ridgeR, ridge - mm(100)]),
          line("A-ELEV-ROOF", [ridgeL, ridge + mm(60)], [ridgeR, ridge + mm(60)]),
          line("A-ELEV-ROOF", [ridgeL, ridge], [ridgeL, ridge + mm(60)]),
          line("A-ELEV-ROOF", [ridgeR, ridge], [ridgeR, ridge + mm(60)]),
          ...(hipped
            ? []
            : [
                line("A-ELEV-ROOF", [-o + 0.1, spec.eavesM], [-o + 0.1, ridge]),
                line("A-ELEV-ROOF", [W + o - 0.1, spec.eavesM], [W + o - 0.1, ridge]),
              ]),
        );
      } else if (spec.roof === "gable") {
        out.push(
          ...bargeBoard([-o, spec.eavesM], [W / 2, ridge]),
          ...bargeBoard([W / 2, ridge], [W + o, spec.eavesM]),
          // The ridge tile, seen end-on.
          line("A-ELEV-ROOF", [W / 2 - 0.16, ridge], [W / 2 + 0.16, ridge]),
          line("A-ELEV-ROOF", [W / 2 - 0.16, ridge], [W / 2 - 0.16, ridge + mm(70)]),
          line("A-ELEV-ROOF", [W / 2 + 0.16, ridge], [W / 2 + 0.16, ridge + mm(70)]),
          line("A-ELEV-ROOF", [W / 2 - 0.16, ridge + mm(70)], [W / 2 + 0.16, ridge + mm(70)]),
        );
      } else if (spec.roof === "hipped") {
        const inset = W * 0.25;
        out.push(
          ...bargeBoard([-o, spec.eavesM], [inset, ridge]),
          ...bargeBoard([W - inset, ridge], [W + o, spec.eavesM]),
          line("A-ELEV-ROOF", [inset, ridge - mm(120)], [W - inset, ridge - mm(120)]),
        );
      }
    } else if (spec.roof === "mono") {
      out.push(...bargeBoard([-o, spec.eavesM], [W + o, ridge]));
    }
  } else {
    out.push(
      line("A-ELEV-ROOF", [-o, spec.eavesM], [W + o, spec.eavesM]),
      line("A-ELEV-ROOF", [-o, spec.eavesM - mm(200)], [W + o, spec.eavesM - mm(200)]),
      line("A-ELEV-ROOF", [-o, spec.eavesM - mm(265)], [W + o, spec.eavesM - mm(265)]),
      line("A-ELEV-ROOF", [-o, spec.eavesM], [-o, spec.eavesM - mm(200)]),
      line("A-ELEV-ROOF", [W + o, spec.eavesM], [W + o, spec.eavesM - mm(200)]),
    );
  }
  if (simpleRoof) {
    // No ridge cap, no verge board: the plane and nothing on it.
  } else if (ridge > spec.eavesM && view === "eaves-side") {
    // Seen from the side, the ridge tile is a line along the top --
    // along the ridge, that is, which on a hip stops short of both
    // ends. Drawn full width it was the last thing still squaring
    // off a hipped roof at the detailed level.
    out.push(line("A-ELEV-ROOF", [ridgeL, ridge - mm(100)], [ridgeR, ridge - mm(100)]));
  } else if (ridge > spec.eavesM) {
    // The verge board down each slope, and the ridge tile end-on.
    const half = spec.roof === "hipped" ? W * 0.25 : W / 2;
    out.push(
      line("A-ELEV-ROOF", [-o, spec.eavesM + mm(100)], [half, ridge + mm(100)]),
      line(
        "A-ELEV-ROOF",
        [spec.roof === "hipped" ? W - half : half, ridge + mm(100)],
        [W + o, spec.eavesM + mm(100)],
      ),
    );
    if (spec.roof === "gable") {
      out.push(line("A-ELEV-ROOF", [half - 0.3, ridge], [half + 0.3, ridge]));
    }
  }

  /*
   * The stack sits on the ridge, so the gable end shows it at the
   * apex and the eaves side along the roof.
   */
  if (spec.chimney && ridge > spec.eavesM) {
    /*
     * ── The stack is seated, not balanced on the apex ────────
     *
     * Started at ridge level on a gable end, a 900 stack stood
     * on a single point with its sides hanging in the air
     * either side of the apex. A stack straddles the ridge, so
     * its sides come out of the roof where they cross the
     * slopes — half its width down the pitch — and the roof
     * lines then run in front of it.
     */
    const stackW = 0.9;
    const drop =
      view === "eaves-side"
        ? 0
        : (stackW / 2) * Math.tan((pitch * Math.PI) / 180);
    /*
     * On a terrace or a semi the stack is on the party wall.
     *
     * 0.72 of the way along is where a stack sits on a detached
     * house with an internal chimney breast. On the Mendip
     * terrace it is on the party line, shared with next door --
     * which is both where it is and why one unit's elevation
     * shows it at the edge rather than three quarters along.
     */
    const at =
      view === "eaves-side"
        ? spec.chimneyAtM != null
          ? spec.chimneyAtM
          : W * 0.72
        : W / 2;
    out.push(...chimney(at, ridge - drop, stackW, 0.95 + drop));
  }

  /*
   * ── Ground ─────────────────────────────────────────────────
   *
   * The line stays in plain mode because the building has to
   * stand on something; the earth hatching goes, because it is
   * notation about the ground rather than the ground itself.
   */
  if (plain) {
    /*
     * A short run-on and a plinth course, as the reference
     * drawings have: the ground line stops just past the
     * building rather than running 1.5 m into empty paper, and
     * the plinth gives the base of the wall the second line it
     * reads with.
     */
    /*
     * The ground stops where the building stops.
     *
     * It ran 600 past each corner, which is the convention and is
     * wrong here: on a gable end the wall, the verge and the
     * ground all finish at different x, and the eye reads the
     * longest of them as the edge of the building. Charlie's note
     * was "the floor is overhanging" -- the floor was the only
     * thing he could see sticking out.
     */
    out.push(
      line("A-ELEV-WALL", [0, 0], [W, 0]),
      // The damp course, which is where the doors sit.
      line("A-ELEV-ROOF", [0, spec.dpcM], [W, spec.dpcM]),
    );
  } else {
    out.push(line("A-ELEV-WALL", [0, 0], [W, 0]));
    for (let x = -1.4; x < W + 1.5; x += 0.35) {
      out.push(line("A-ELEV-HATCH", [x, 0], [x - 0.18, -0.18]));
    }
  }

  // ── Openings ───────────────────────────────────────────────────
  /*
   * ── What the wing hides ──────────────────────────────────────
   *
   * A single-storey extension across the back of a house stands
   * in front of the ground-floor windows, and the first version
   * of this drew them anyway: a rear elevation with casements
   * showing through a solid extension wall. In a line drawing
   * there is no depth to save you -- an opening behind a wall is
   * simply not drawn.
   *
   * Overlapping is enough, and the first version of this was
   * wrong to ask for more. I reasoned that a window the wing only
   * half covers is a junction worth showing -- but a wall is
   * opaque, so what you see is not half a window, it is the
   * extension's end wall ruled straight down through one, which
   * reads as a cable or a crack and is the first thing anyone
   * notices on the drawing.
   *
   * Whether the window should be there at all is a real question
   * and belongs to whoever designs the extension, not to the
   * renderer. Drawing a line through it does not ask that
   * question, it just makes a mess.
   */
  const hiddenByWing = (op: ElevSheetOpening): boolean =>
    (spec.wings ?? []).some(
      (w) =>
        op.u1 > w.u0 + 1e-6 && op.u0 < w.u1 - 1e-6 && op.sillM < w.eavesM - 1e-6,
    );
  for (const op of spec.openings) {
    if (hiddenByWing(op)) continue;
    out.push(...opening({ ...op, plain, detail }));
  }

  /*
   * ── The wing, drawn over the house ───────────────────────────
   *
   * Last, and on purpose. A single-storey extension stands in
   * front of the elevation behind it, so its walls and roof cross
   * the ground-floor windows of the house, and in a line drawing
   * the thing nearer the viewer is simply the thing drawn after.
   * Trying to clip the house to it would mean knowing which of
   * its openings the wing hides, which is a question the wing
   * answers by being there.
   *
   * What is not drawn is as deliberate: no ground line of its
   * own, no separate datums, no second scale bar. It is part of
   * the same building on the same sheet at the same level, and a
   * drawing that measures it twice invites the two figures to
   * disagree.
   */
  /*
   * Several, because an articulated house shows more than one
   * block on a face: an outrigger with a lean-to against it is
   * two, and a front gable beside a bay is two more. They are
   * drawn in the order given, which the projection sorts so the
   * nearest comes last -- see massToElevations.
   */
  for (const wing of spec.wings ?? []) {
    if (!(wing.u1 > wing.u0 && wing.eavesM > 0)) continue;
    const wEaves = wing.eavesM;
    const wRidge = wing.ridgeM ?? wEaves;
    const wRoof = wing.roof ?? (wRidge > wEaves ? "gable" : "flat");
    const wo = 0.15; // Its own, smaller, overhang.

    out.push(
      // Returns to the ground, and the face between them.
      line("A-ELEV-WALL", [wing.u0, 0], [wing.u0, wEaves]),
      line("A-ELEV-WALL", [wing.u1, 0], [wing.u1, wEaves]),
      line("A-ELEV-WALL", [wing.u0, 0], [wing.u1, 0]),
    );

    if (wRoof === "flat") {
      out.push(
        line("A-ELEV-WALL", [wing.u0 - wo, wEaves], [wing.u1 + wo, wEaves]),
        line("A-ELEV-ROOF", [wing.u0 - wo, wEaves - mm(140)], [wing.u1 + wo, wEaves - mm(140)]),
        line("A-ELEV-ROOF", [wing.u0 - wo, wEaves], [wing.u0 - wo, wEaves - mm(140)]),
        line("A-ELEV-ROOF", [wing.u1 + wo, wEaves], [wing.u1 + wo, wEaves - mm(140)]),
      );
    } else if (wRoof === "gable") {
      const mid = (wing.u0 + wing.u1) / 2;
      out.push(
        line("A-ELEV-WALL", [wing.u0 - wo, wEaves], [mid, wRidge]),
        line("A-ELEV-WALL", [mid, wRidge], [wing.u1 + wo, wEaves]),
        line("A-ELEV-ROOF", [wing.u0 - wo, wEaves - mm(180)], [wing.u1 + wo, wEaves - mm(180)]),
      );
    } else {
      /* Lean-to. The high side is against the house, so the slope
       * runs up towards whichever end that is -- which the caller
       * knows and this does not. */
      const up = wRoof === "lean-to-right";
      out.push(
        line(
          "A-ELEV-WALL",
          [wing.u0 - wo, up ? wEaves : wRidge],
          [wing.u1 + wo, up ? wRidge : wEaves],
        ),
        // The low eaves, with a fascia under it.
        line(
          "A-ELEV-ROOF",
          [up ? wing.u0 - wo : wing.u1 + wo, wEaves - mm(180)],
          [up ? wing.u0 - wo : wing.u1 + wo, wEaves],
        ),
      );
    }

    for (const op of wing.openings ?? []) {
      out.push(...opening({ ...op, plain, detail }));
    }

    /*
     * Named even on a plain drawing.
     *
     * Plain drops the lettering, and this looks like lettering --
     * but it is the same kind of thing as the view title, which
     * plain keeps: it says what you are looking at rather than how
     * big it is. On a planning drawing, which half of the building
     * is the proposal is not a detail anyone should have to infer
     * from the roof line.
     */
    if (wing.label) {
      const at = (wing.u0 + wing.u1) / 2 - (wing.label.length * CHAR_W) / 2;
      out.push(text("A-ELEV-ANNO", [at, wEaves + 0.35], MIN_TEXT, wing.label));
    }
  }

  /*
   * ── Piers between the openings ─────────────────────────────
   *
   * On a detailed drawing the brickwork between two openings
   * is articulated: the pier reads as a pier rather than as
   * the leftover between two holes. It is a pair of lines
   * either side of the gap, and it is the first thing to go
   * when the drawing is meant to be plain.
   */
  if (detail === "detailed" && spec.openings.length > 1) {
    const ground = [...spec.openings]
      .filter((p) => p.sillM < spec.eavesM / 2)
      .sort((a, b) => a.u0 - b.u0);
    for (let i = 0; i < ground.length - 1; i += 1) {
      const gap = ground[i + 1].u0 - ground[i].u1;
      if (gap < 0.3 || gap > 1.2) continue;
      const top = Math.max(ground[i].headM, ground[i + 1].headM) + 0.12;
      for (const x of [ground[i].u1 + 0.06, ground[i + 1].u0 - 0.06]) {
        out.push(line("A-ELEV-ROOF", [x, 0], [x, top]));
      }
    }
  }

  // Canopy over the entrance, where this face has one.
  const door = spec.canopy
    ? spec.openings.find((op) => op.kind === "door")
    : undefined;
  let canopyHole: { x0: number; y0: number; x1: number; y1: number } | null = null;
  if (door) {
    /*
     * A canopy belongs to its door.
     *
     * It was 2 m wide whatever the door was, and floated 350
     * above the head. Over a 900 door at the end of a 5.4 m
     * terrace that put a 2 m slab in mid-air, overlapping the
     * window beside it and oversailing the corner -- it read as
     * a separate object somebody had left on the wall.
     *
     * So it is sized from the door and sits just above its head,
     * and it is kept inside the frontage, because a canopy that
     * leaves the building is worse than no canopy.
     */
    const cx = (door.u0 + door.u1) / 2;
    const doorW = Math.abs(door.u1 - door.u0);
    const halfWanted = doorW / 2 + 0.3;
    /*
     * And it stops short of whatever is next to the door.
     *
     * On the Mendip terrace the door is 900 from a window, so a
     * canopy 300 wider each side crossed its reveal by 100 and
     * sat on top of it. Overlapping an opening is the one thing
     * that cannot be read as a shallow canopy -- it reads as a
     * mistake.
     */
    let clear = Math.min(cx, Math.max(0, W - cx));
    for (const other of spec.openings) {
      if (other === door) continue;
      if (other.sillM > door.headM || other.headM < door.sillM - 0.5) continue;
      const gap =
        other.u1 <= door.u0
          ? cx - other.u1
          : other.u0 >= door.u1
            ? other.u0 - cx
            : 0;
      if (gap > 0) clear = Math.min(clear, gap - 0.05);
    }
    const half = Math.max(doorW / 2, Math.min(halfWanted, clear));
    const y0 = door.headM + 0.12;
    const y1 = y0 + 0.4;
    /* The face is set back from the edge, as a canopy is. */
    const top = Math.max(0.12, half - 0.25);
    out.push(
      line("A-ELEV-ROOF", [cx - half, y0], [cx + half, y0]),
      line("A-ELEV-ROOF", [cx - half, y0], [cx - top, y1]),
      line("A-ELEV-ROOF", [cx + half, y0], [cx + top, y1]),
      line("A-ELEV-ROOF", [cx - top, y1], [cx + top, y1]),
    );
    canopyHole = { x0: cx - half, y0: y0 - 0.06, x1: cx + half, y1 };
  }

  /*
   * ── Wall coursing, kept off everything built into the wall ──────
   *
   * Clipping to the glass alone left the banding running straight
   * through the cills, the lintels and the canopy, so an opening
   * read as a rectangle somebody had drawn on top of the brickwork
   * rather than a hole in it. The hole each opening punches in the
   * hatch is the opening plus its surround: the reveal either side,
   * the cill below and the lintel above, and a door's threshold.
   */
  const reveal = mm(110);
  const holes = spec.openings.map((op) => ({
    x0: op.u0 - reveal,
    y0: op.sillM - (op.kind === "door" ? mm(90) : mm(110)),
    x1: op.u1 + reveal,
    y1: op.headM + mm(110),
  }));
  if (canopyHole) holes.push(canopyHole);

  /*
   * A label written on the wall needs the wall cleared behind it.
   *
   * "RWP" and "Boiler flue" sit on the brickwork, and the coursing
   * ran straight through the letters. The hatch takes a hole the
   * size of the text, the same way it does for an opening.
   */
  const labelHole = (x: number, y: number, chars: number) => {
    holes.push({
      x0: x - 0.05,
      y0: y - 0.04,
      x1: x + chars * charW,
      y1: y + 0.16,
    });
  };

  /*
   * ── Rainwater goods and services ───────────────────────────
   *
   * On at every level now. A downpipe with no gutter at the top
   * of it is a pipe to nowhere, which is why these used to go off
   * together -- but the answer was to keep the gutter, not to drop
   * both. They are on the building.
   */
  for (const x of downpipes ? (spec.rwpAt ?? []) : []) {
    /*
     * ── A downpipe that cannot be read as a wall line ───────────
     *
     * Two parallel verticals a hundred millimetres apart, run
     * close to the corner of the building, are exactly what the
     * outer leaf of the wall looks like — and the complaint was
     * fair: on a printed sheet the pair read as a duplicated wall
     * edge rather than as a pipe.
     *
     * Three things fix it, and all three are what a real one has.
     * The pipe starts below the gutter and stops above the ground
     * rather than running the full height of the wall, so neither
     * end lines up with a wall line. It has brackets at
     * centres, which nothing structural does. And it ends in a
     * shoe turned out over a gully, which is unmistakably
     * plumbing.
     */
    const top = spec.eavesM - mm(330);
    /*
     * ── Where the pipe lands ─────────────────────────────────
     *
     * 300 above the ground, into a gully -- unless there is a
     * single-storey extension in the way, in which case the pipe
     * was drawn straight down through its roof and its wall to a
     * gully inside the new kitchen. A drawn pipe passing through
     * a drawn building is the kind of error that survives a
     * check, because each half of it is right.
     *
     * It lands on the roof below instead, a little above the
     * covering, which is what actually happens: the water goes
     * into the extension's own gutter or onto its roof and away.
     * The shoe turns out over whatever it lands on, so that is
     * drawn at the same level rather than at the ground.
     */
    const onWing = (spec.wings ?? [])
      .filter((w) => x > w.u0 - 0.1 && x < w.u1 + 0.1)
      .reduce((h, w) => Math.max(h, w.eavesM), 0);
    const foot = onWing > 0 ? onWing + 0.12 : 0.3;
    const bore = mm(68);
    out.push(
      line("A-ELEV-SERV", [x, foot], [x, top]),
      line("A-ELEV-SERV", [x + bore, foot], [x + bore, top]),
      // Swan neck off the gutter outlet.
      line("A-ELEV-SERV", [x, top], [x - mm(90), spec.eavesM - mm(200)]),
      line("A-ELEV-SERV", [x + bore, top], [x - mm(22), spec.eavesM - mm(200)]),
    );
    // Brackets, at the spacing they are actually fixed at.
    for (let y = foot + 0.6; y < top - 0.2; y += 1.8) {
      out.push(
        line("A-ELEV-SERV", [x - mm(45), y], [x + bore + mm(45), y]),
        line("A-ELEV-SERV", [x - mm(45), y], [x - mm(45), y + mm(60)]),
        line("A-ELEV-SERV", [x + bore + mm(45), y], [x + bore + mm(45), y + mm(60)]),
      );
    }
    // The shoe, turned out over whatever it discharges onto.
    const shoe = onWing > 0 ? onWing + 0.02 : 0.06;
    out.push(
      line("A-ELEV-SERV", [x, foot], [x - mm(130), shoe]),
      line("A-ELEV-SERV", [x + bore, foot], [x - mm(62), shoe]),
      line("A-ELEV-SERV", [x - mm(130), shoe], [x - mm(62), shoe]),
    );
    /*
     * The label goes to whichever side has the sheet, not the wall.
     *
     * A downpipe sits a few hundred millimetres in from the corner,
     * so a label always written to its right runs into the
     * brickwork on the right-hand pipe and is unreadable.
     *
     * The pipe itself is fabric and is drawn at every level; the
     * three letters naming it are annotation, and go with the rest
     * of the lettering when the drawing is meant to be plain.
     */
    if (figures) {
      const nearRight = x > W / 2;
      const lx = nearRight ? x - 0.62 : x + 0.22;
      out.push(text("A-ELEV-ANNO", [lx, 0.6], MIN_TEXT, "RWP"));
      labelHole(lx, 0.6, 3);
    }
  }
  if (spec.svpAt != null && !plain) {
    /*
     * The stack, labelled on the wall rather than in the sky.
     *
     * The note used to be written beside the vent terminal at
     * eaves level, which on a gable end puts it inside the roof
     * triangle on top of the tile hatching. It reads on the
     * brickwork, like the downpipe label, and the terminal height
     * is what the drawing shows rather than what the words say.
     */
    const sx = spec.svpAt;
    out.push(
      line("A-ELEV-SERV", [sx, 0], [sx, spec.eavesM + 0.6]),
      line("A-ELEV-SERV", [sx + 0.11, 0], [sx + 0.11, spec.eavesM + 0.6]),
      // The open terminal, drawn so the vent is unmistakable.
      line("A-ELEV-SERV", [sx - 0.07, spec.eavesM + 0.6], [sx + 0.18, spec.eavesM + 0.6]),
    );
    const sLabel = "SVP 110";
    const slx = sx > W / 2 ? sx - 0.1 - sLabel.length * charW : sx + 0.22;
    out.push(text("A-ELEV-ANNO", [slx, 1.25], MIN_TEXT, sLabel));
    labelHole(slx, 1.25, sLabel.length);
  }
  if (spec.flueAt != null && !plain) {
    /*
     * The flue terminal, with its label clear of it.
     *
     * The text used to start 350 mm along at the mid-height of the
     * two terminal lines, which at 110 mm high put the words
     * between them with the strokes running through the letters.
     * It now sits a clear 200 mm below the lower line and further
     * out, with the terminal closed off so it reads as a box.
     */
    const fx = spec.flueAt;
    out.push(
      line("A-ELEV-SERV", [fx, 2.2], [fx + 0.25, 2.2]),
      line("A-ELEV-SERV", [fx, 2.35], [fx + 0.25, 2.35]),
      line("A-ELEV-SERV", [fx + 0.25, 2.2], [fx + 0.25, 2.35]),
    );
    /*
     * Centred under the terminal, and nudged into whatever gap
     * there is between the openings either side of it.
     *
     * Written to the right of the terminal it ran straight into
     * the jamb of the next window along; a flue is usually sited
     * on a pier between two openings, so the only clear space is
     * directly below it.
     */
    const label = "Boiler flue";
    const lw = label.length * charW;
    let lx = fx + 0.125 - lw / 2;
    const leftEdge = Math.max(
      0,
      ...spec.openings.filter((p) => p.u1 <= fx).map((p) => p.u1),
    );
    const rightEdge = Math.min(
      W,
      ...spec.openings.filter((p) => p.u0 >= fx + 0.25).map((p) => p.u0),
    );
    lx = Math.max(leftEdge + 0.1, Math.min(lx, rightEdge - lw - 0.1));
    out.push(text("A-ELEV-ANNO", [lx, 1.78], MIN_TEXT, label));
    labelHole(lx, 1.78, label.length);
  }

  /*
   * The coursing, now that everything sitting on it is known.
   *
   * Off in plain mode with the roof tiles. It is not on the list
   * of things to strip, but leaving it made the walls the
   * loudest thing on a drawing whose whole purpose is the
   * massing: four façades of horizontal banding with the
   * openings competing against it. Hatching is a statement
   * about the material, which is the kind of statement this
   * mode exists to leave out.
   */
  if (!plain) out.push(...brickHatch(0, 0, W, spec.eavesM, holes));

  /*
   * ── Everything that describes the building ─────────────────
   *
   * Datums, both dimension chains, the pitch callout and the
   * material leaders are one decision, not five: either this is
   * a drawing somebody builds from or it is a picture of the
   * house. Gating them together is also what keeps the two
   * modes honest — there is no way to end up with half the
   * annotation, which is what a per-item flag would allow.
   */
  /*
   * How far right the drawing reaches.
   *
   * With the annotation on, the dimension chain is the
   * right-hand edge and sets it. With it off there is nothing
   * out there, so the extent is the building plus its overhang
   * and the view is not mostly empty paper.
   */
  let chainX = W + 0.6;
  if (figures) {
    /*
     * ── Datum lines and level markers, right-hand side ─────────────
     *
     * The markers stand clear of the ground line, which runs 1.5 m
     * past the building: at W + 1.2 the ground datum's triangle and
     * its "GL +0.000" sat inside the ground hatching, with the hatch
     * ticks running through the figure that every other level on the
     * drawing is measured from.
     */
    const datumX = W + 2.0;
    const levels: [number, string][] = [
      [0, "GL +0.000"],
      [spec.dpcM, `DPC +${spec.dpcM.toFixed(3)}`],
      [spec.groundFflM, `GF FFL +${spec.groundFflM.toFixed(3)}`],
    ];
    if (spec.firstFflM != null) levels.push([spec.firstFflM, `FF FFL +${spec.firstFflM.toFixed(3)}`]);
    levels.push([spec.eavesM, `EAVES +${spec.eavesM.toFixed(3)}`]);
    if (ridge > spec.eavesM) levels.push([ridge, `RIDGE +${ridge.toFixed(3)}`]);

    /*
     * Labels stepped out where the levels are close together.
     *
     * Ground, DPC and ground floor level sit inside 400 mm of each
     * other, so at 1:100 their labels landed on top of one another
     * and the three most-checked figures on the drawing were the
     * three that could not be read. Each label within 350 mm of the
     * one below it is moved a label's width further out.
     */
    const sorted = [...levels].sort((a, b) => a[0] - b[0]);
    let lastY = -Infinity;
    let step = 0;
    let maxStep = 0;
    for (const [y, label] of sorted) {
      step = y - lastY < 0.35 ? step + 1 : 0;
      maxStep = Math.max(maxStep, step);
      lastY = y;
      const lx = datumX + step * 1.7;
      out.push(...dashed("A-ELEV-DIMS", [-0.6, y], [datumX, y]));
      // The marker itself: a small triangle on the datum.
      out.push(
        line("A-ELEV-DIMS", [datumX, y], [datumX + 0.18, y + 0.1]),
        line("A-ELEV-DIMS", [datumX + 0.18, y + 0.1], [datumX + 0.18, y - 0.1]),
        line("A-ELEV-DIMS", [datumX + 0.18, y - 0.1], [datumX, y]),
        // Ground level reads above its own line, not into the hatch.
        text("A-ELEV-DIMS", [lx + 0.28, y === 0 ? -0.33 : y - 0.05], MIN_TEXT + 10, label),
      );
      if (step) out.push(line("A-ELEV-DIMS", [datumX + 0.18, y], [lx + 0.22, y]));
    }

    // ── Vertical dimension chain ───────────────────────────────────
    // Clear of the level labels, however far they had to step out.
    chainX = datumX + maxStep * 1.7 + 2.6;
    /*
     * The heights, dropping stops rather than leaving them blank.
     *
     * Same rule as the chain across the bottom and for the same
     * reason: a rise too small to carry a figure used to be ticked
     * and left unlabelled, so on a house with, say, a 200 mm step
     * between ground floor level and the DPC the printed figures
     * would not have added up to the overall. A stop within 300 mm
     * of the one below it leaves the chain, so the figures always
     * reconcile with GL to ridge.
     */
    const raw = [0, spec.groundFflM, spec.firstFflM, spec.eavesM, ridge]
      .filter((v): v is number => v != null)
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort((a, b) => a - b);
    const stops: number[] = [];
    for (const y of raw) {
      if (stops.length && y - stops[stops.length - 1] < 0.3) {
        if (y === ridge) stops[stops.length - 1] = ridge;
        continue;
      }
      stops.push(y);
    }
    if (stops[0] !== 0) stops.unshift(0);
    if (stops[stops.length - 1] !== ridge) stops.push(ridge);

    out.push(line("A-ELEV-DIMS", [chainX, stops[0]], [chainX, stops[stops.length - 1]]));
    for (const y of stops) {
      out.push(line("A-ELEV-DIMS", [chainX - 0.12, y], [chainX + 0.12, y]));
    }
    for (let i = 0; i < stops.length - 1; i += 1) {
      const span = stops[i + 1] - stops[i];
      out.push(
        text("A-ELEV-DIMS", [chainX + 0.18, (stops[i] + stops[i + 1]) / 2], MIN_TEXT, (span * 1000).toFixed(0)),
      );
    }
    // Overall, on its own line outboard of the chain.
    out.push(
      line("A-ELEV-DIMS", [chainX + 1.2, 0], [chainX + 1.2, ridge]),
      line("A-ELEV-DIMS", [chainX + 1.08, 0], [chainX + 1.32, 0]),
      line("A-ELEV-DIMS", [chainX + 1.08, ridge], [chainX + 1.32, ridge]),
      text("A-ELEV-DIMS", [chainX + 1.38, ridge / 2], MIN_TEXT + 20, `${(ridge * 1000).toFixed(0)} overall`),
    );

    // ── Roof pitch callout ─────────────────────────────────────────
    if (pitch > 0.5 && view === "gable-end") {
      const px = W * 0.18;
      const py = spec.eavesM + 0.15;
      const run = 1.0;
      const rise = run * Math.tan((pitch * Math.PI) / 180);
      out.push(
        line("A-ELEV-DIMS", [px, py], [px + run, py]),
        line("A-ELEV-DIMS", [px + run, py], [px + run, py + rise]),
        line("A-ELEV-DIMS", [px, py], [px + run, py + rise]),
        text("A-ELEV-DIMS", [px + run + 0.2, py + rise / 2], MIN_TEXT + 40, `${pitch.toFixed(0)}°`),
      );
    }

    // ── Material leaders ───────────────────────────────────────────
    const m = spec.materials ?? {};
    const CHAR = charW;

    /**
     * A leader with its text beside the shoulder, not through it.
     *
     * DXF TEXT is placed from its left-hand end, so a leader pointing
     * left needs the insertion moved back by the width of the label —
     * otherwise the words run back across the building, which is what
     * put "Facing brickwork to match existing" over the front wall.
     */
    const leader = (
      from: [number, number],
      to: [number, number],
      label: string,
      side: "left" | "right",
    ) => {
      const shoulder = side === "right" ? 0.45 : -0.45;
      const end: [number, number] = [to[0] + shoulder, to[1]];
      const textX =
        side === "right" ? end[0] + 0.1 : end[0] - 0.1 - label.length * CHAR;
      out.push(
        line("A-ELEV-ANNO", from, to),
        line("A-ELEV-ANNO", to, end),
        text("A-ELEV-ANNO", [textX, to[1] + 0.06], MIN_TEXT, label),
      );
    };

    /*
     * Annotation left, levels and dimensions right.
     *
     * Keeping all three callouts on the same side as the datum
     * markers meant leaders crossing the dimension chain. The
     * finishes now read down the left of the sheet and the figures
     * down the right, which is the convention and also the only
     * arrangement where neither has to cross the building.
     */
    leader(
      [W * 0.3, (spec.eavesM + ridge) / 2],
      [-1.4, ridge + 0.3],
      m.roof ?? "Interlocking concrete roof tiles",
      "left",
    );
    leader(
      [W * 0.06, spec.eavesM * 0.62],
      [-1.4, spec.eavesM * 0.78],
      m.walls ?? "Facing brickwork to match existing",
      "left",
    );
    /*
     * The pitch, on the faces where it cannot be drawn.
     *
     * A triangle on the eaves side would claim an angle that is not
     * in that view — the slope runs away from the viewer. The figure
     * still has to appear, because it is one of the numbers checked
     * against the gable end, so it comes out on a leader with the
     * other callouts instead of floating over the tile coursing
     * where it had nothing but luck keeping it legible.
     */
    if (pitch > 0.5 && view === "eaves-side") {
      leader(
        [W * 0.3, (spec.eavesM + ridge) / 2],
        [-1.4, ridge + 0.75],
        `Roof pitch ${pitch.toFixed(0)}° — see gable end`,
        "left",
      );
    }

    /*
     * The rainwater goods, pointing at where they actually are.
     *
     * On an eaves side the gutter runs the length of the face, so
     * anywhere along it will do. On a gable end it exists only as
     * the stub you see end-on at each eaves corner, and a leader
     * landing mid-wall there reads as though it were labelling the
     * verge. It goes to the corner.
     */
    leader(
      view === "eaves-side"
        ? [W * 0.14, spec.eavesM - mm(230)]
        : [-o + 0.04, spec.eavesM - mm(130)],
      [-1.4, spec.eavesM + 0.45],
      "Gutter 100 wide × 65 deep on 200 fascia, 68 dia. RWP",
      "left",
    );
    // The window callout points at a real opening, low on the face.
    const lowest = [...spec.openings]
      .filter((op) => op.kind !== "door")
      .sort((a, b) => a.sillM - b.sillM)[0];
    if (lowest) {
      leader(
        [lowest.u0 + 0.1, (lowest.sillM + lowest.headM) / 2],
        [-1.4, lowest.sillM - 0.25],
        m.windows ?? "White uPVC double-glazed casement windows",
        "left",
      );
    }

    /*
     * ── Horizontal dimensions, under the building ──────────────────
     *
     * The sheet had heights down the right and nothing across the
     * bottom, so the width of the face and the setting-out of the
     * openings in it could only be scaled off. Openings in turn on
     * the first line, the overall width under it.
     */
    {
      const dimY = -0.45;
      const stops = [0, W];
      for (const op of spec.openings.filter((p) => p.sillM < spec.eavesM / 2)) {
        stops.push(Number(op.u0.toFixed(3)), Number(op.u1.toFixed(3)));
      }
      /*
       * Every stop that survives gets a figure, and they add up.
       *
       * Segments too narrow to carry a figure at 1:100 used to be
       * drawn and left blank, so the chain read 900, 1400, 1300 …
       * and came out short of the overall by whatever had been
       * skipped — the one arithmetic error nobody forgives on a
       * drawing. A stop closer than 350 mm to the one before it is
       * now dropped from the chain rather than kept and left
       * unlabelled, so what is printed always sums to the total.
       */
      const across: number[] = [];
      for (const x of [...new Set(stops)]
        .filter((v) => v >= 0 && v <= W)
        .sort((a, b) => a - b)) {
        if (across.length && x - across[across.length - 1] < 0.35) {
          // Keep the run's end, never the overall extremes.
          if (x === W) across[across.length - 1] = W;
          continue;
        }
        across.push(x);
      }
      if (across[0] !== 0) across.unshift(0);
      if (across[across.length - 1] !== W) across.push(W);

      out.push(line("A-ELEV-DIMS", [0, dimY], [W, dimY]));
      for (const x of across) {
        out.push(line("A-ELEV-DIMS", [x, dimY - 0.12], [x, dimY + 0.12]));
      }
      for (let i = 0; i < across.length - 1; i += 1) {
        const span = across[i + 1] - across[i];
        out.push(
          text(
            "A-ELEV-DIMS",
            [(across[i] + across[i + 1]) / 2 - span * 0.22, dimY + 0.08],
            MIN_TEXT,
            (span * 1000).toFixed(0),
          ),
        );
      }
      // Overall, on its own line below the chain.
      out.push(
        line("A-ELEV-DIMS", [0, dimY - 0.55], [W, dimY - 0.55]),
        line("A-ELEV-DIMS", [0, dimY - 0.67], [0, dimY - 0.43]),
        line("A-ELEV-DIMS", [W, dimY - 0.67], [W, dimY - 0.43]),
        text(
          "A-ELEV-DIMS",
          [W / 2 - 0.6, dimY - 0.47],
          MIN_TEXT + 20,
          `${(W * 1000).toFixed(0)} overall`,
        ),
      );
    }
  }

  // ── Title, orientation and scale ───────────────────────────────
  const title = spec.orientation
    ? `${spec.name} (${spec.orientation})`
    : spec.name;
  out.push(text("A-ELEV-ANNO", [0, -1.75], 200, title.toUpperCase()));
  /* Under the title, where the title is read, and at the title's
   * own size rather than as a footnote -- a warning set smaller
   * than the thing it qualifies is a warning nobody reads. */
  if (spec.provisional) {
    out.push(
      text(
        "A-ELEV-ANNO",
        [0, -2.55],
        200,
        "PRELIMINARY - DIMENSIONS ASSUMED, NOT SURVEYED",
      ),
    );
  }
  /*
   * The scale note, unless the sheet is going to say it.
   *
   * A view issued on its own has to carry its own scale. On a
   * combined sheet the title block states it once, and four views
   * each saying "1:100 @ A3" under a block saying "@ A1" is a
   * contradiction on the face of the drawing — the sort a checker
   * has to stop and resolve.
   */
  if (spec.scaleNote !== false && figures) {
    out.push(text("A-ELEV-DIMS", [0, -2.2], MIN_TEXT + 20, spec.scaleNote ?? "1:100 @ A3"));
  }
  /*
   * Graphic scale bar under the title: 5 m in metre divisions.
   *
   * Off in plain mode. A bar is a measuring instrument, and a
   * drawing stripped of its dimensions is not one somebody
   * should be scaling off — offering the bar would invite
   * exactly the use the mode is unsuited to.
   */
  const by = -2.7;
  /*
   * ── One bar, whatever the drawing says elsewhere ───────────
   *
   * The annotated drawing carried a five-metre rule numbered
   * every metre with "metres" beside it; the plain one carried
   * the practice's rule, SCALE over a round length with the
   * figure under it. Two conventions on two drawings of the
   * same building, and a reader comparing them had to notice
   * which was which before trusting either.
   *
   * It is the practice's rule now, on all three presets. The
   * length still follows the building — the largest round
   * length that fits it — so what changes between drawings is
   * the number, which is the thing it is supposed to tell you.
   */
  const bar = [1, 2, 5, 10, 20, 50].reduce(
    (best, m) => (m <= Math.max(1, W) ? m : best),
    1,
  );
  const mid = bar / 2;
  const step = bar >= 20 ? 5 : 1;
  out.push(
    text("A-ELEV-ANNO", [mid - 2.5 * (MIN_TEXT / 1000) * 0.59, by + 0.5], MIN_TEXT, "SCALE"),
    line("A-ELEV-DIMS", [0, by], [bar, by]),
  );
  for (let i = 0; i <= bar; i += step) {
    const tall = i % (step * 5) === 0;
    out.push(
      line("A-ELEV-DIMS", [i, by - (tall ? 0.2 : 0.11)], [i, by + (tall ? 0.2 : 0.11)]),
    );
  }
  out.push(
    line("A-ELEV-DIMS", [0, by], [0.3, by + 0.13]),
    line("A-ELEV-DIMS", [0, by], [0.3, by - 0.13]),
    line("A-ELEV-DIMS", [bar, by], [bar - 0.3, by + 0.13]),
    line("A-ELEV-DIMS", [bar, by], [bar - 0.3, by - 0.13]),
    text(
      "A-ELEV-DIMS",
      [mid - 2.5 * (MIN_TEXT / 1000) * 0.59, by - 0.52],
      MIN_TEXT,
      `${bar * 1000}`,
    ),
  );

  return {
    rows: out,
    width: chainX + 3.6,
      height: ridge + 4.2,
  };
}

/** The layer table entries, with lineweights, for the DXF header. */
export function elevationLayerRows(): string[] {
  const out: string[] = [];
  for (const l of ELEVATION_LAYERS) {
    out.push(
      pair(0, "LAYER"),
      pair(2, l.name),
      pair(70, 0),
      pair(62, l.colour),
      pair(6, "CONTINUOUS"),
      // Lineweight in hundredths of a millimetre, as DXF carries it.
      pair(370, Math.round(l.lineweightMm * 100)),
    );
  }
  return out;
}
