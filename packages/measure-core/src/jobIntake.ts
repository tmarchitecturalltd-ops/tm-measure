/**
 * Turning a trigger into a brief, once.
 *
 * ── Two ways a job arrives ────────────────────────────────────────
 *
 * A labelled email, which carries an address and whatever the
 * client wrote, and an app submission, which carries measured
 * geometry and almost no prose. They have nothing in common except
 * that both should end in the same pack, so the first thing to do
 * with either is turn it into the one shape the generator takes.
 *
 * ── Why dedupe is not optional ────────────────────────────────────
 *
 * Both triggers fire more than once for the same job. The email
 * ingest runs on a timer and re-reads the label; a submission can
 * be sent twice from a phone with a bad signal; and the dashboard
 * polls. Without a key, a job that arrives three times is drawn
 * three times, and the three runs land in Drive under the same
 * names in an order nobody controls — so the file somebody opens
 * is whichever run finished last, which may not be the one the
 * dashboard is showing.
 *
 * The key is the job and what it contained. The same payload twice
 * is the same run and is skipped; a payload that has changed is a
 * new run, because something about the building did.
 */

import type { DrawingBrief, DetailLevel, DrawingType } from "./drawingPack.ts";
import type { HouseElevations } from "./elevationSet.ts";

export type TriggerSource = "email" | "app" | "manual";

/** What a labelled email gives us, as the Apps Script returns it. */
export type EmailJob = {
  jobId: string;
  client?: string;
  address?: string;
  /** Free text from the thread, which may carry sizes. */
  body?: string;
  files?: { name: string; url: string }[];
  createdAt?: string;
};

/** What the app sends when somebody finishes measuring. */
export type AppSubmission = {
  submissionId: string;
  jobId?: string;
  address?: string;
  widthM?: number;
  depthM?: number;
  storeys?: number;
  storeyHeightM?: number;
  pitchDeg?: number;
  roof?: HouseElevations["roof"];
  /** Metres projecting at the rear, where one was measured. */
  extensionDepthM?: number;
  submittedAt?: string;
};

/**
 * Where a number on the drawing came from.
 *
 * ── Why this is recorded per field ────────────────────────────────
 *
 * A list of sentences saying what was assumed is enough to warn
 * somebody and not enough to correct it: to put a form in front of
 * Charlie with the guessed fields marked, the provenance has to
 * live on the field rather than in prose about it. It is also what
 * lets an override be told apart afterwards — a number he typed is
 * not the same kind of fact as one read out of an email, and the
 * drawing should be able to say which it had.
 */
export type FieldSource = "measured" | "parsed" | "assumed" | "override";

export type FieldOrigin = {
  value: number | string;
  source: FieldSource;
  note?: string;
};

export type Trigger = {
  source: TriggerSource;
  /** Identifies the thing that fired, for the dedupe key. */
  id: string;
  jobId: string;
  brief: DrawingBrief;
  /** Everything needed to show where this came from. */
  label: string;
  at: string;
  /** Set when something had to be assumed rather than read. */
  assumptions: string[];
  /** Per field, so a form can mark the guesses. */
  origins: Record<string, FieldOrigin>;
  /** What arrived, kept so a reader can see why they got this. */
  raw: Record<string, unknown>;
};

/**
 * Sizes out of a sentence.
 *
 * Clients write "the house is 8.4 x 6.2" or "9600 wide" and that
 * is often all there is. Reading it is worth doing because the
 * alternative is a default that is wrong in a way nobody notices:
 * a drawing of the right shape and the wrong size looks finished.
 *
 * Anything found this way is recorded as an assumption, so the
 * dashboard can say where the number came from.
 */
export function sizesFromText(text: string): {
  widthM?: number;
  depthM?: number;
  storeys?: number;
  /** A garage or outbuilding, which is not drawn as a house. */
  garage?: { doors?: number; doorHeightM?: number };
  found: string[];
} {
  const found: string[] = [];
  const out: {
    widthM?: number;
    depthM?: number;
    storeys?: number;
    garage?: { doors?: number; doorHeightM?: number };
    found: string[];
  } = { found };
  if (!text) return out;

  // "8.4 x 6.2", "8.4m x 6.2m", "8400 x 6200"
  const pair = /(\d+(?:\.\d+)?)\s*(?:m|mm)?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:m|mm)?/i.exec(text);
  if (pair) {
    const a = Number(pair[1]);
    const b = Number(pair[2]);
    // Over 100 is plainly millimetres.
    const w = a > 100 ? a / 1000 : a;
    const d = b > 100 ? b / 1000 : b;
    if (w > 1 && w < 60 && d > 1 && d < 60) {
      out.widthM = w;
      out.depthM = d;
      found.push(`size ${w} x ${d} m read from the message`);
    }
  }

  /*
   * A garage is not a small house.
   *
   * Run one through the house generator and it comes back with
   * a hall, a stair and a front door in the middle of the
   * façade — wrong in a way that looks finished. The word is
   * worth watching for, and so is the number of doors, because
   * that is the first thing anybody says about a garage.
   */
  if (/\b(garage|outbuilding|car\s?port|cart\s?lodge)\b/i.test(text)) {
    const doors =
      /\b(single|double|triple|two|three|four|\d)\s*(?:bay|door|garage)/i.exec(text);
    const word = doors?.[1]?.toLowerCase();
    const count =
      word && /^\d+$/.test(word)
        ? Number(word)
        : { single: 1, double: 2, two: 2, triple: 3, three: 3, four: 4 }[word ?? ""];
    const tall = /doors?\s*(?:are\s*)?(\d{3,4})\s*(?:mm)?\s*(?:tall|high)/i.exec(text);
    out.garage = {
      doors: count,
      doorHeightM: tall ? Number(tall[1]) / 1000 : undefined,
    };
    out.storeys = 1;
    found.push(
      `outbuilding${count ? ` with ${count} doors` : ""} read from the message — drawn as a garage, not a house`,
    );
  }

  /*
   * ── Whose storeys ─────────────────────────────────────────
   *
   * "a single storey rear extension on a two-storey semi" has
   * two storey counts in it and only one of them is the house.
   * Taking the first match read that brief as a bungalow and
   * drew the whole thing one storey high — found by running a
   * real client's email through, which is what the fixtures
   * are for.
   *
   * A count followed within a few words by "extension" is the
   * extension's, so it is skipped; the first one that is not
   * is the building's.
   */
  const counts = [...text.matchAll(/\b(single|one|two|three)[-\s]?storey\b/gi)];
  for (const m of counts) {
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (/\b(extension|addition|outrigger|rear|side)\b/i.test(after)) continue;
    const n = { single: 1, one: 1, two: 2, three: 3 }[m[1].toLowerCase()];
    if (n) {
      out.storeys = n;
      found.push(`${n} storey read from the message`);
      break;
    }
  }
  if (out.storeys === undefined && counts.length) {
    // Every mention was an extension's; the house itself is
    // unstated and must say so rather than borrow the number.
    found.push("storeys only mentioned for the extension, not the house");
  }
  return out;
}

const DEFAULTS = {
  widthM: 8.4,
  depthM: 6.2,
  storeys: 2,
  pitchDeg: 35,
  roof: "gable" as const,
  frontFaces: "S" as const,
};

export type IntakeSettings = {
  type?: DrawingType;
  detailLevel?: DetailLevel;
  paper?: "A3" | "A2" | "A1";
  /** The job number the practice is using; sheet codes are added. */
  numberBase?: string;
  revision?: string;
};

/** A labelled email, as something the generator can draw. */
export function triggerFromEmail(
  job: EmailJob,
  settings: IntakeSettings = {},
): Trigger {
  const read = sizesFromText(job.body ?? "");
  const assumptions: string[] = [...read.found];
  const house: HouseElevations = {
    ...DEFAULTS,
    widthM: read.widthM ?? DEFAULTS.widthM,
    depthM: read.depthM ?? DEFAULTS.depthM,
    storeys: read.storeys ?? DEFAULTS.storeys,
  };
  if (read.widthM === undefined) {
    assumptions.push(
      `size not stated — drawn at ${house.widthM} x ${house.depthM} m, to be confirmed`,
    );
  }
  if (read.storeys === undefined) {
    assumptions.push(`storeys not stated — drawn as ${house.storeys}`);
  }

  const garage = read.garage;
  return {
    source: "email",
    /*
     * Keyed on what the email contained, not just which job it
     * was. A thread that gains a reply with the real sizes in it
     * should produce a new drawing; the same thread read again
     * should not.
     */
    id: `email:${job.jobId}:${hash(`${job.address ?? ""}|${job.body ?? ""}`)}`,
    jobId: job.jobId,
    label: job.address || job.client || job.jobId,
    at: job.createdAt ?? new Date().toISOString(),
    assumptions,
    origins: {
      widthM: {
        value: house.widthM,
        source: read.widthM === undefined ? "assumed" : "parsed",
        note: read.widthM === undefined ? "no size in the message" : "read from the message",
      },
      depthM: {
        value: house.depthM,
        source: read.depthM === undefined ? "assumed" : "parsed",
      },
      storeys: {
        value: house.storeys,
        source: read.storeys === undefined ? "assumed" : "parsed",
      },
      pitchDeg: { value: house.pitchDeg ?? 35, source: "assumed", note: "practice standard" },
      roof: { value: String(house.roof), source: "assumed" },
    },
    raw: {
      jobId: job.jobId,
      address: job.address,
      client: job.client,
      body: job.body,
      files: job.files?.map((f) => f.name),
    },
    brief: {
      // A garage has no floor plan worth drawing.
      type: garage ? "elevations" : (settings.type ?? "full"),
      detailLevel: settings.detailLevel ?? "plain",
      building: garage ? "garage" : undefined,
      garage: garage
        ? { widthM: house.widthM, depthM: house.depthM, doors: garage.doors, doorHeightM: garage.doorHeightM }
        : undefined,
      house,
      info: {
        project: job.address || job.client || "Untitled site",
        drawingNumber: settings.numberBase ?? `TM-${job.jobId.slice(0, 6)}`,
        revision: settings.revision ?? "P1",
        paper: settings.paper ?? "A3",
        /*
         * Any size nobody gave us makes the whole sheet
         * preliminary.
         *
         * Not "some of it is assumed" -- a drawing is one piece of
         * paper and it is either dimensioned from a survey or it
         * is not. A plan at the wrong width is wrong everywhere on
         * it, so a single unmeasured figure condemns the sheet,
         * and the stamp comes off when the figure is corrected on
         * the dashboard rather than when somebody decides it looks
         * about right.
         */
        provisional: read.widthM === undefined || read.depthM === undefined,
      },
    },
  };
}

/** An app submission, as something the generator can draw. */
export function triggerFromSubmission(
  sub: AppSubmission,
  settings: IntakeSettings = {},
): Trigger {
  const assumptions: string[] = [];
  const house: HouseElevations = {
    ...DEFAULTS,
    widthM: sub.widthM ?? DEFAULTS.widthM,
    depthM: sub.depthM ?? DEFAULTS.depthM,
    storeys: sub.storeys ?? DEFAULTS.storeys,
    storeyHeightM: sub.storeyHeightM,
    pitchDeg: sub.pitchDeg ?? DEFAULTS.pitchDeg,
    roof: sub.roof ?? DEFAULTS.roof,
  };
  if (sub.widthM === undefined || sub.depthM === undefined) {
    assumptions.push(
      `footprint not measured — drawn at ${house.widthM} x ${house.depthM} m`,
    );
  }
  if (sub.pitchDeg === undefined) {
    assumptions.push("roof pitch not measured — drawn at 35°, the practice standard");
  }

  return {
    source: "app",
    /*
     * A submission has its own id, so the same one sent twice by
     * a phone with a bad signal is one run.
     */
    id: `app:${sub.submissionId}`,
    jobId: sub.jobId ?? sub.submissionId,
    label: sub.address || sub.jobId || sub.submissionId,
    at: sub.submittedAt ?? new Date().toISOString(),
    assumptions,
    origins: {
      widthM: { value: house.widthM, source: sub.widthM === undefined ? "assumed" : "measured" },
      depthM: { value: house.depthM, source: sub.depthM === undefined ? "assumed" : "measured" },
      storeys: { value: house.storeys, source: sub.storeys === undefined ? "assumed" : "measured" },
      pitchDeg: {
        value: house.pitchDeg ?? 35,
        source: sub.pitchDeg === undefined ? "assumed" : "measured",
        note: sub.pitchDeg === undefined ? "practice standard" : undefined,
      },
      roof: { value: String(house.roof), source: sub.roof ? "measured" : "assumed" },
      extensionDepthM: {
        value: sub.extensionDepthM ?? 0,
        source: sub.extensionDepthM === undefined ? "assumed" : "measured",
      },
    },
    raw: { ...sub },
    brief: {
      type: settings.type ?? "full",
      detailLevel: settings.detailLevel ?? "plain",
      house,
      extension: sub.extensionDepthM ? { depthM: sub.extensionDepthM } : undefined,
      info: {
        project: sub.address || sub.jobId || "Untitled site",
        drawingNumber: settings.numberBase ?? `TM-${(sub.jobId ?? sub.submissionId).slice(0, 6)}`,
        revision: settings.revision ?? "P1",
        paper: settings.paper ?? "A3",
        /* A surveyor's submission carries its own sizes, so this
         * is normally false -- which is the point of the flag: it
         * distinguishes a measured job from a parsed one, and the
         * app is the only path that actually measures anything. */
        provisional: sub.widthM === undefined || sub.depthM === undefined,
      },
    },
  };
}

/** A short, stable hash of a string, for the dedupe key. */
function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * One run at a time per job, and never the same run twice.
 *
 * ── Why a queue and not a lock ────────────────────────────────────
 *
 * Two triggers for one job are not an error — a client emails
 * sizes and then the surveyor submits measurements, half a minute
 * apart, and both should be drawn. What must not happen is both
 * writing the same filenames at once, because the result is a
 * folder holding half of one run and half of another with nothing
 * to say so.
 *
 * So triggers for a job run in the order they arrived, and a
 * trigger already seen is dropped rather than queued.
 */
export class TriggerQueue {
  private seen = new Set<string>();
  private chains = new Map<string, Promise<unknown>>();

  /** True if this exact trigger has been taken before. */
  isDuplicate(trigger: Trigger): boolean {
    return this.seen.has(trigger.id);
  }

  /** Forget everything; for tests and for a deliberate re-run. */
  reset(): void {
    this.seen.clear();
    this.chains.clear();
  }

  /** How many triggers are known, duplicates excluded. */
  get size(): number {
    return this.seen.size;
  }

  /**
   * Run a trigger, unless it has already been run.
   *
   * Resolves to undefined for a duplicate, which the caller can
   * treat as "nothing to do" rather than as a failure.
   */
  async submit<T>(
    trigger: Trigger,
    run: (t: Trigger) => Promise<T> | T,
  ): Promise<T | undefined> {
    if (this.seen.has(trigger.id)) return undefined;
    this.seen.add(trigger.id);

    const previous = this.chains.get(trigger.jobId) ?? Promise.resolve();
    /*
     * The chain must not break on a failed run: one job that
     * throws would otherwise stop every later trigger for it.
     */
    const next = previous.then(
      () => run(trigger),
      () => run(trigger),
    );
    this.chains.set(
      trigger.jobId,
      next.catch(() => undefined),
    );
    return next;
  }
}

export type Overrides = {
  widthM?: number;
  depthM?: number;
  storeys?: number;
  storeyHeightM?: number;
  pitchDeg?: number;
  roof?: HouseElevations["roof"];
  extensionDepthM?: number;
  detailLevel?: DetailLevel;
  type?: DrawingType;
  paper?: "A3" | "A2" | "A1";
  revision?: string;
};

/** P1 becomes P2, P9 becomes P10, and anything else is left alone. */
export function nextRevision(current: string | undefined): string {
  const m = /^([A-Za-z]*)(\d+)$/.exec((current ?? "P1").trim());
  if (!m) return current ?? "P1";
  return `${m[1]}${Number(m[2]) + 1}`;
}

/**
 * The same job, drawn again with corrected figures.
 *
 * ── Why this is a new trigger and not a mutation ──────────────────
 *
 * Correcting an assumption produces a different drawing of the
 * same building, and a different drawing needs its own revision
 * and its own place in the record: overwriting the first one would
 * lose the fact that something went out with a guess in it. So the
 * override is a trigger in its own right, with an id derived from
 * what was changed — which also means the queue treats it as new
 * work rather than a duplicate, and means pressing the button
 * twice with the same corrections does not draw it twice.
 *
 * The revision bumps unless one is given, because a drawing issued
 * twice under one revision is the problem a revision exists to
 * prevent.
 */
export function withOverrides(trigger: Trigger, overrides: Overrides): Trigger {
  const house: HouseElevations = {
    ...trigger.brief.house,
    widthM: overrides.widthM ?? trigger.brief.house.widthM,
    depthM: overrides.depthM ?? trigger.brief.house.depthM,
    storeys: overrides.storeys ?? trigger.brief.house.storeys,
    storeyHeightM: overrides.storeyHeightM ?? trigger.brief.house.storeyHeightM,
    pitchDeg: overrides.pitchDeg ?? trigger.brief.house.pitchDeg,
    roof: overrides.roof ?? trigger.brief.house.roof,
  };

  const extDepth =
    overrides.extensionDepthM ?? trigger.brief.extension?.depthM ?? 0;
  const revision = overrides.revision ?? nextRevision(trigger.brief.info.revision);

  /*
   * Only the fields that actually changed are marked as
   * overridden. Re-running without touching a field leaves it
   * saying where it originally came from, which is what somebody
   * reading the record a month later needs.
   */
  const origins = { ...trigger.origins };
  const mark = (key: keyof Overrides, before: unknown) => {
    const after = overrides[key];
    if (after === undefined || after === before) return;
    origins[key as string] = { value: after as number | string, source: "override" };
  };
  mark("widthM", trigger.brief.house.widthM);
  mark("depthM", trigger.brief.house.depthM);
  mark("storeys", trigger.brief.house.storeys);
  mark("storeyHeightM", trigger.brief.house.storeyHeightM);
  mark("pitchDeg", trigger.brief.house.pitchDeg);
  mark("roof", trigger.brief.house.roof);
  mark("extensionDepthM", trigger.brief.extension?.depthM ?? 0);

  const changed = Object.entries(origins)
    .filter(([, o]) => o.source === "override")
    .map(([k]) => k);

  return {
    ...trigger,
    id: `${trigger.id}:rev${revision}:${hash(JSON.stringify(overrides))}`,
    at: new Date().toISOString(),
    origins,
    assumptions: changed.length
      ? [`corrected by hand: ${changed.join(", ")}`]
      : ["re-run with no changes"],
    brief: {
      ...trigger.brief,
      type: overrides.type ?? trigger.brief.type,
      detailLevel: overrides.detailLevel ?? trigger.brief.detailLevel,
      house,
      extension: extDepth > 0 ? { depthM: extDepth } : undefined,
      info: {
        ...trigger.brief.info,
        revision,
        paper: overrides.paper ?? trigger.brief.info.paper,
      },
    },
  };
}

/** The figures a form should show, taken from the trigger. */
export function currentValues(trigger: Trigger): Required<
  Pick<Overrides, "widthM" | "depthM" | "storeys" | "pitchDeg" | "extensionDepthM">
> & { roof: string; detailLevel: string; paper: string; revision: string } {
  return {
    widthM: trigger.brief.house.widthM,
    depthM: trigger.brief.house.depthM,
    storeys: trigger.brief.house.storeys,
    pitchDeg: trigger.brief.house.pitchDeg ?? 35,
    extensionDepthM: trigger.brief.extension?.depthM ?? 0,
    roof: String(trigger.brief.house.roof ?? "gable"),
    detailLevel: trigger.brief.detailLevel ?? "plain",
    paper: String(trigger.brief.info.paper ?? "A3"),
    revision: trigger.brief.info.revision ?? "P1",
  };
}
