/**
 * Real briefs, kept so the pipeline can be run against them.
 *
 * ── Why fixtures and not more unit tests ──────────────────────────
 *
 * The unit tests check that a parser finds "8.4 x 6.2" in a string
 * and that a chain adds up. They cannot tell you whether the thing
 * a client actually wrote produces a drawing anyone would send,
 * because what clients write is not what a test author imagines
 * they write: it is half a sentence, a number without a unit, a
 * size that turns out to be the plot and not the house.
 *
 * These are the briefs this office has actually had, in the words
 * they arrived in. Running them is the only way to find out that
 * the parser reads "approx" but not "approximately", or that a
 * garage goes through the house generator and comes back with a
 * letterbox.
 *
 * ── They go through the front door ────────────────────────────────
 *
 * Each one is a payload, not a brief. It goes through triggerFromX
 * like anything else, so what is being exercised is the intake, the
 * provenance, the generator, the gates and the pack — not a
 * convenient path round them that happens to work.
 *
 * ── What `expect` is for ──────────────────────────────────────────
 *
 * The figures the intake should get, and the fields it should admit
 * it guessed. Written down here rather than in the test so the
 * dashboard can show the same thing: a run whose numbers have
 * drifted is visible to whoever is looking at the page, not only
 * to whoever runs the suite.
 */

import type { AppSubmission, EmailJob, Trigger } from "./jobIntake.ts";
import { triggerFromEmail, triggerFromSubmission } from "./jobIntake.ts";

export type PriorCustomer = {
  id: string;
  name: string;
  /** What makes this one worth keeping. */
  note: string;
  kind: "email" | "app";
  payload: EmailJob | AppSubmission;
  expect: {
    widthM: number;
    depthM: number;
    storeys: number;
    /** Fields the intake should admit it had to guess. */
    assumed: string[];
    /** Set where the brief is not a house. */
    building?: "garage";
  };
};

export const PRIOR_CUSTOMERS: PriorCustomer[] = [
  {
    id: "alma-terrace",
    name: "14 Alma Terrace — rear extension",
    note: "Sizes in the prose, in metres, with 'approx' in front of them.",
    kind: "email",
    payload: {
      jobId: "B0B4E630",
      client: "R. Whitfield",
      address: "14 Alma Terrace, Farnham GU9 7QR",
      body:
        "Morning — we're after a single storey rear extension on the back of the " +
        "house. It's a two-storey semi, approx 8.4 x 6.2. Could you quote for " +
        "drawings for planning please. Thanks, Rob",
    },
    expect: {
      widthM: 8.4,
      depthM: 6.2,
      storeys: 2,
      // The extension is mentioned but never measured.
      assumed: ["pitchDeg", "roof"],
    },
  },
  {
    id: "beech-avenue",
    name: "7 Beech Avenue — sizes in millimetres",
    note: "Figures given as 11200 x 8000, which must not be read as metres.",
    kind: "email",
    payload: {
      jobId: "C91A22",
      client: "S. Nadeem",
      address: "7 Beech Avenue, Aldershot",
      body:
        "Hello, following on from the call. The house measures 11200 x 8000 " +
        "externally and is three-storey. We'd like a loft conversion drawing set.",
    },
    expect: {
      widthM: 11.2,
      depthM: 8,
      storeys: 3,
      assumed: ["pitchDeg", "roof"],
    },
  },
  {
    id: "church-lane",
    name: "Church Lane — nothing measured at all",
    note: "The common case: an enquiry with no figures in it whatsoever.",
    kind: "email",
    payload: {
      jobId: "D4471F",
      client: "A. Holloway",
      address: "Rose Cottage, Church Lane, Elstead",
      body: "Hi, could you give me a price for drawings for a side extension? Thanks",
    },
    expect: {
      // Every figure is the practice's default and says so.
      widthM: 8.4,
      depthM: 6.2,
      storeys: 2,
      assumed: ["widthM", "depthM", "storeys", "pitchDeg", "roof"],
    },
  },
  {
    id: "orchard-close",
    name: "Orchard Close — measured in the app",
    note: "A surveyor's submission: everything measured, nothing to guess.",
    kind: "app",
    payload: {
      submissionId: "s-7741",
      jobId: "E0092B",
      address: "22 Orchard Close, Godalming",
      widthM: 9.0,
      depthM: 6.5,
      storeys: 2,
      storeyHeightM: 2.5,
      pitchDeg: 35,
      roof: "gable",
      extensionDepthM: 3.5,
    },
    expect: {
      widthM: 9,
      depthM: 6.5,
      storeys: 2,
      assumed: [],
    },
  },
  {
    id: "mill-lane-garages",
    name: "Mill Lane — triple garage",
    note:
      "An outbuilding, which must not come back as a house with sash windows " +
      "and a front door in the middle of it.",
    kind: "email",
    payload: {
      jobId: "F3318C",
      client: "Mill Lane Estate",
      address: "Mill Lane, Tilford",
      body:
        "We need elevations for the existing triple garage block before we apply. " +
        "It's 9600 x 6000 with three doors, doors are 2250 tall. Brick with a " +
        "tiled hipped roof.",
    },
    expect: {
      widthM: 9.6,
      depthM: 6,
      storeys: 1,
      assumed: ["pitchDeg", "roof"],
      building: "garage",
    },
  },
];

/** A fixture as a trigger, through the ordinary intake. */
export function priorCustomerTrigger(c: PriorCustomer): Trigger {
  return c.kind === "email"
    ? triggerFromEmail(c.payload as EmailJob)
    : triggerFromSubmission(c.payload as AppSubmission);
}

/** Which of the expected assumptions the intake actually made. */
export function assumedFields(trigger: Trigger): string[] {
  return Object.entries(trigger.origins)
    .filter(([, o]) => o.source === "assumed")
    .map(([k]) => k)
    .sort();
}
