/**
 * The Building Regulations notes: the specification, in words.
 *
 * ── Why this is a sheet and not a drawing ─────────────────────────
 *
 * The practice sells a "full package" and the thing that makes it
 * full is not another elevation, it is the specification: what the
 * foundation is, what the wall is built of, what the U-values are,
 * how the room is ventilated, where the water goes. Building
 * Control reads this before it reads the plans. It has been
 * retyped on every job.
 *
 * It is words because it is words on a real drawing too. A section
 * can show a slab; only a note can say 100 mm concrete on 150 mm
 * insulation on a radon membrane on compacted hardcore. Drawing
 * that at 1:50 is a construction detail, which is a different
 * drawing at a different scale, and inventing one from a brief
 * would be inventing a specification.
 *
 * ── Why the figures are given with a date on them ─────────────────
 *
 * The limiting U-values for new elements in an extension are not
 * folklore and they are not stable. Approved Document L Volume 1
 * has been through the 2021 edition with 2023 amendments, and a
 * 2026 edition published in March 2026 that takes effect for most
 * work in March 2027. Trade sites disagree with each other about
 * the current numbers, and at least one still quotes the old
 * AD L1B table.
 *
 * So every figure here carries the edition it came from and the
 * date it was written down, the sheet says plainly that they are
 * to be confirmed against the current Approved Document and with
 * Building Control, and they are parameters rather than
 * constants. A specification that looks authoritative and is a
 * year out of date is worse than one that admits what it is: the
 * first gets built, and the second gets checked.
 */

import { strokeText } from "./strokeFont.ts";

export type Uvalues = {
  wall: number;
  roof: number;
  floor: number;
  window: number;
  door: number;
};

/**
 * The practice's working figures, and where they came from.
 *
 * Deliberately one object with a source string attached rather
 * than five numbers scattered through the text: when the edition
 * changes, the thing that has to change is one object, and the
 * sheet that goes out says which one it used.
 */
export const AD_L_EXTENSION_2021: Uvalues & { source: string } = {
  wall: 0.18,
  roof: 0.15,
  floor: 0.18,
  window: 1.4,
  door: 1.4,
  source:
    "Limiting values for new thermal elements in an extension, " +
    "Approved Document L Volume 1 (2021 edition, 2023 amendments), " +
    "Table 4.2. To be confirmed against the current edition.",
};

export type RegsBrief = {
  project: string;
  /** What is being built, in the practice's own words. */
  works?: string;
  u?: Uvalues & { source?: string };
  /** Foundation depth where it is known; otherwise a note. */
  foundationDepthM?: number;
  /** Set where the work is a rear extension with a flat roof. */
  flatRoof?: boolean;
  /** Mains drainage unless somebody says otherwise. */
  drainage?: "mains" | "septic" | "unknown";
  date?: string;
  drawingNumber?: string;
  revision?: string;
};

export type NoteSection = { heading: string; lines: string[] };

/**
 * The notes, as headings and lines.
 *
 * Returned as data rather than a formatted string so the same
 * specification can go on a drawing sheet, into a PDF and into
 * the covering email without being retyped or drifting between
 * them -- which is the whole complaint this answers.
 */
export function regsNotes(brief: RegsBrief): NoteSection[] {
  const u = brief.u ?? AD_L_EXTENSION_2021;
  const mm = (m: number) => `${(m * 1000).toFixed(0)} mm`;
  const foundation = brief.foundationDepthM
    ? `Mass concrete trench fill foundations, minimum ${mm(brief.foundationDepthM)} deep`
    : "Mass concrete trench fill foundations, depth to suit ground conditions and to the satisfaction of Building Control";

  return [
    {
      heading: "GENERAL",
      lines: [
        `All work to comply with the current Building Regulations and with the relevant British Standards and Codes of Practice.`,
        `Figures below are the practice's working specification. They are to be confirmed against the current Approved Document and agreed with Building Control before work starts.`,
        `Do not scale from these drawings. Work to figured dimensions only.`,
        `All dimensions to be checked on site before any work or ordering.`,
        `Any discrepancy between drawings to be reported before proceeding.`,
      ],
    },
    {
      heading: "FOUNDATIONS",
      lines: [
        foundation,
        "Foundations to be taken below any influence of adjacent trees, drains and services.",
        "Existing drains within the footprint to be located before excavation; any run to be diverted or bridged with a lintel to Building Control's approval.",
        "Where the work is within 3 m of a neighbouring structure, the Party Wall etc. Act 1996 applies and notice is to be served by the owner.",
      ],
    },
    {
      heading: "WALLS",
      lines: [
        `New external walls to achieve a U-value no worse than ${u.wall} W/m²K.`,
        "Cavity wall construction: outer leaf facing brick to match existing, insulated cavity, inner leaf blockwork, with wall ties at centres to suit the cavity width.",
        "Cavity trays and weep holes over all openings and at abutments.",
        "Vertical DPC at all reveals; DPC at least 150 mm above finished ground level and lapped with the floor membrane.",
        "Cavity closed at eaves, verges and around openings with a proprietary closer.",
      ],
    },
    {
      heading: "FLOORS",
      lines: [
        `New ground floor to achieve a U-value no worse than ${u.floor} W/m²K.`,
        "Concrete slab on insulation on a damp-proof membrane on compacted hardcore, blinded.",
        "Membrane lapped and sealed to the wall DPC.",
      ],
    },
    {
      heading: "ROOF",
      lines: [
        `New roof to achieve a U-value no worse than ${u.roof} W/m²K.`,
        brief.flatRoof
          ? "Warm deck flat roof: single ply or felt covering on insulation on a vapour control layer on deck, to a minimum fall of 1:40 as laid."
          : "Pitched roof on trussed rafters or cut timbers at centres to the engineer's design, insulated at ceiling level, with the covering to match the existing.",
        "Ventilation to the roof void as required by Approved Document C, or a breathable membrane used in lieu.",
        "Lead flashings and soakers at all abutments, dressed into a chase and pointed.",
      ],
    },
    {
      heading: "WINDOWS AND DOORS",
      lines: [
        `Windows to achieve a U-value no worse than ${u.window} W/m²K; doors no worse than ${u.door} W/m²K.`,
        "Glazing to be double glazed with a low-emissivity coating, argon filled.",
        "Safety glazing to BS 6206 in critical locations: below 800 mm, in and beside doors below 1500 mm.",
        "Trickle ventilators to all habitable rooms unless mechanical ventilation is provided.",
        "Where a habitable room is served by one window, it is to provide a means of escape: a clear opening of at least 0.33 m² with no dimension under 450 mm, and a cill no more than 1100 mm above the floor.",
      ],
    },
    {
      heading: "VENTILATION",
      lines: [
        "Background ventilation by trickle ventilators to habitable rooms.",
        "Extract: kitchen 30 l/s over the hob or 60 l/s elsewhere; utility 30 l/s; bathroom 15 l/s; WC 6 l/s, all with a 15 minute overrun where there is no opening window.",
        "Purge ventilation by openable window to each habitable room.",
      ],
    },
    {
      heading: "DRAINAGE",
      lines: [
        brief.drainage === "septic"
          ? "Foul drainage to the existing private treatment system; capacity to be confirmed."
          : "Foul drainage to connect to the existing system, to be confirmed on site.",
        "Rainwater to the existing surface water system; no surface water to the foul drain.",
        "New runs at a minimum fall of 1:40 for 100 mm foul; rodding access at every change of direction.",
        "Any existing manhole within the works to be relocated or fitted with a double sealed and screwed cover.",
      ],
    },
    {
      heading: "FIRE AND ESCAPE",
      lines: [
        "Mains-wired interlinked smoke alarms to the hallway and landing of each storey, and a heat alarm to the kitchen, with battery backup.",
        "Where the work creates an inner room, an escape route or alarm provision is to be agreed with Building Control.",
        "30 minute fire resistance to the structure separating the dwelling from any attached garage, with a self-closing FD30 door.",
      ],
    },
    {
      heading: "STRUCTURE",
      lines: [
        "All steelwork, lintels and new floor and roof members to the structural engineer's design and calculations.",
        "Padstones under all beam bearings as specified by the engineer.",
        "Temporary support to be designed and installed before any load-bearing structure is removed.",
        "This drawing is a general arrangement and is not a construction detail.",
      ],
    },
    {
      heading: "SOURCE OF THE FIGURES",
      lines: [
        u.source ?? AD_L_EXTENSION_2021.source,
        `Written ${brief.date ?? new Date().toISOString().slice(0, 10)}. Check the current Approved Document before issue.`,
      ],
    },
  ];
}

/* ── The notes as a sheet ─────────────────────────────────────── */

type Row = string;
const pair = (code: number, value: string | number) => code + "\n" + value;

function text(layer: string, x: number, y: number, h: number, value: string): Row[] {
  const out: Row[] = [];
  for (const stroke of strokeText(value, x, y, h)) {
    for (let i = 0; i < stroke.points.length - 1; i += 1) {
      const [x1, y1] = stroke.points[i];
      const [x2, y2] = stroke.points[i + 1];
      out.push(
        [
          pair(0, "LINE"),
          pair(8, layer),
          pair(10, x1.toFixed(1)),
          pair(20, y1.toFixed(1)),
          pair(30, "0.0"),
          pair(11, x2.toFixed(1)),
          pair(21, y2.toFixed(1)),
          pair(31, "0.0"),
        ].join("\n"),
      );
    }
  }
  return out;
}

/**
 * Wrapped to a column width, because a note that runs off the
 * sheet is a note nobody reads the end of.
 */
function wrap(line: string, chars: number): string[] {
  const words = line.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && (cur + " " + w).length > chars) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + " " + w : w;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * The notes sheet as a DXF, in two columns.
 *
 * Plotted at A3 the whole specification fits on one sheet, which
 * matters: a specification split over two is a specification
 * where half gets lost between the email and the site hut.
 */
export function regsNotesDxf(brief: RegsBrief): string {
  const sections = regsNotes(brief);
  const rows: Row[] = [];
  const H = 190;
  const LEAD = 300;
  const COL = 92;
  const colW = 30000;

  let x = 0;
  let y = 0;
  const title = `BUILDING REGULATIONS NOTES - ${brief.project}`.toUpperCase();
  rows.push(...text("A-NOTE-TITL", 0, y, 320, title));
  y -= 900;
  if (brief.works) {
    for (const l of wrap(brief.works, COL * 2)) {
      rows.push(...text("A-NOTE-TEXT", 0, y, H, l));
      y -= LEAD;
    }
    y -= 300;
  }

  const top = y;
  for (const s of sections) {
    const needed = (s.lines.flatMap((l) => wrap(l, COL)).length + 2) * LEAD;
    /* Move to the second column rather than running off the
     * bottom; a heading stranded alone at the foot of a column is
     * the other way to lose a paragraph. */
    if (y - needed < -21000 && x === 0) {
      x = colW;
      y = top;
    }
    rows.push(...text("A-NOTE-HEAD", x, y, 230, s.heading));
    y -= LEAD * 1.4;
    for (const l of s.lines) {
      for (const part of wrap(l, COL)) {
        rows.push(...text("A-NOTE-TEXT", x, y, H, part));
        y -= LEAD;
      }
      y -= 60;
    }
    y -= 240;
  }

  const layers: [string, number, number][] = [
    ["A-NOTE-TITL", 7, 0.35],
    ["A-NOTE-HEAD", 7, 0.25],
    ["A-NOTE-TEXT", 7, 0.13],
  ];
  const layerRows = layers.flatMap(([name, colour, lw]) => [
    "0\nLAYER",
    "2\n" + name,
    "70\n0",
    "62\n" + colour,
    "370\n" + Math.round(lw * 100),
    "6\nCONTINUOUS",
  ]);

  return (
    [
      "0\nSECTION",
      "2\nHEADER",
      "9\n$INSUNITS",
      "70\n4",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nTABLES",
      "0\nTABLE",
      "2\nLAYER",
      "70\n" + layers.length,
      ...layerRows,
      "0\nENDTAB",
      "0\nENDSEC",
      "0\nSECTION",
      "2\nENTITIES",
      ...rows,
      "0\nENDSEC",
      "0\nEOF",
    ].join("\n") + "\n"
  );
}

/** The same notes as plain text, for the email and the file. */
export function regsNotesText(brief: RegsBrief): string {
  const out: string[] = [`BUILDING REGULATIONS NOTES — ${brief.project}`, ""];
  if (brief.works) out.push(brief.works, "");
  for (const s of regsNotes(brief)) {
    out.push(s.heading);
    for (const l of s.lines) out.push("  • " + l);
    out.push("");
  }
  return out.join("\n");
}
