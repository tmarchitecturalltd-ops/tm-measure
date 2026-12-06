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
  found: string[];
} {
  const found: string[] = [];
  const out: { widthM?: number; depthM?: number; storeys?: number; found: string[] } = {
    found,
  };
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

  const storeys = /\b(single|one|two|three)[-\s]?storey\b/i.exec(text);
  if (storeys) {
    const n = { single: 1, one: 1, two: 2, three: 3 }[storeys[1].toLowerCase()];
    if (n) {
      out.storeys = n;
      found.push(`${n} storey read from the message`);
    }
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
    brief: {
      type: settings.type ?? "full",
      detailLevel: settings.detailLevel ?? "plain",
      house,
      info: {
        project: job.address || job.client || "Untitled site",
        drawingNumber: settings.numberBase ?? `TM-${job.jobId.slice(0, 6)}`,
        revision: settings.revision ?? "P1",
        paper: settings.paper ?? "A3",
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
