/**
 * The generator, with nobody watching.
 *
 * ── The gap this closes ───────────────────────────────────────────
 *
 * Everything up to now assumed a person. The Apps Script sweeps
 * Gmail on a timer and writes the job down, but the drawing itself
 * happened in whichever browser tab was open, so a thread tagged on
 * a Friday evening sat as a row in a spreadsheet until somebody came
 * back and pressed a button. For an office of two that is a tool
 * with a person wired into the middle of it.
 *
 * Nothing in the generator actually needed the browser. It is
 * arithmetic on numbers and strings: DXF is text, the PDF writer is
 * hand-rolled, the zip is hand-rolled, and the lettering is a stroke
 * font rather than a request to a font engine. The one exception was
 * `TextEncoder` in the zip writer, which is now fifteen lines of
 * UTF-8 in the same file.
 *
 * So this is the whole pipeline behind one function, bundled to a
 * single script that runs wherever there is a JavaScript engine --
 * in practice, inside the same Apps Script that already has the
 * Gmail and Drive permissions and already runs on a trigger.
 *
 * ── What it deliberately does not decide ──────────────────────────
 *
 * It draws from what the email said and marks everything it had to
 * guess. It does not pretend the guesses are measurements, and the
 * pack it produces is a first issue for Charlie to correct, not an
 * answer to send a client. The provenance comes back with the files
 * for exactly that reason: a sheet built on a default width is worth
 * having, and worth having labelled.
 */

import { buildDrawingPack } from "./drawingPack.ts";
import type { DrawingBrief } from "./drawingPack.ts";
import { triggerFromEmail, triggerFromSubmission } from "./jobIntake.ts";
import type { AppSubmission, EmailJob } from "./jobIntake.ts";
import { packZip } from "./zipPack.ts";

export type ServerFile = {
  name: string;
  /** Text files arrive as text; the zip arrives base64. */
  text?: string;
  base64?: string;
};

export type ServerPack = {
  ok: boolean;
  jobId: string;
  /** What the title block will say. */
  project: string;
  files: ServerFile[];
  /** Every gate, so a failure is visible without opening anything. */
  passed: boolean;
  failures: string[];
  /** Fields nobody measured, named. */
  assumptions: string[];
  error?: string;
};

/** Base64 without Buffer or btoa, both of which are somebody's runtime. */
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : "=";
    out += i + 2 < bytes.length ? B64[c & 63] : "=";
  }
  return out;
}

/**
 * A brief to a pack, with the zip already encoded.
 *
 * Only the files worth keeping unattended: the DXFs a draughtsman
 * opens, the PDF that gets looked at, and the zip of the lot. The
 * SVG previews are for the dashboard and would treble the size of
 * something being written to Drive by a timer.
 */
export function packFromBrief(brief: DrawingBrief): ServerPack {
  try {
    const pack = buildDrawingPack(brief);
    const files: ServerFile[] = [];
    for (const f of pack.files) {
      if (/\.svg$/i.test(f.name)) continue;
      if (/\.pdf$/i.test(f.name)) {
        // The PDF writer emits latin1 text; each char is one byte.
        const bytes = new Uint8Array(f.body.length);
        for (let i = 0; i < f.body.length; i += 1) {
          bytes[i] = f.body.charCodeAt(i) & 0xff;
        }
        files.push({ name: f.name, base64: bytesToBase64(bytes) });
      } else {
        files.push({ name: f.name, text: f.body });
      }
    }
    files.push({
      name: (brief.info?.drawingNumber ?? "TM-000") + "-pack.zip",
      base64: bytesToBase64(packZip(pack.files)),
    });
    return {
      ok: true,
      jobId: brief.info?.project ?? "",
      project: brief.info?.project ?? "",
      files,
      passed: pack.report.passed,
      /* A failure is a title and the problems under it. Flattened
       * to lines here, because what reads this is a cell in a
       * spreadsheet and a note in a Drive folder. */
      failures: pack.report.failures.map(
        (f) => f.title + (f.problems.length ? ": " + f.problems.join("; ") : ""),
      ),
      assumptions: [],
    };
  } catch (err) {
    return {
      ok: false,
      jobId: "",
      project: "",
      files: [],
      passed: false,
      failures: [],
      assumptions: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** A tagged email, straight through to files. */
export function packFromEmail(job: EmailJob): ServerPack {
  const trigger = triggerFromEmail(job);
  const out = packFromBrief(trigger.brief);
  out.jobId = trigger.jobId;
  out.assumptions = trigger.assumptions;
  return out;
}

/** A submission from the app, same road. */
export function packFromSubmission(sub: AppSubmission): ServerPack {
  const trigger = triggerFromSubmission(sub);
  const out = packFromBrief(trigger.brief);
  out.jobId = trigger.jobId;
  out.assumptions = trigger.assumptions;
  return out;
}
