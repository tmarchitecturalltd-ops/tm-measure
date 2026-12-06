/**
 * What a job has on it, and therefore what to do with it.
 *
 * ── The problem this solves ───────────────────────────────────────
 *
 * The import page assumed every tagged thread carried a PDF of the
 * client's plans, because the first ones did. Then a quotation for a
 * raised deck arrived with two phone photographs on it, and an
 * enquiry about a C3-to-C4 conversion arrived with no attachment at
 * all -- just a link to an agent's brochure. Both are ordinary
 * enquiries. Neither is a broken job. Both dead-ended, one of them
 * reporting "Invalid PDF structure" about a JPEG.
 *
 * The fix is not a better guess at which file to open. It is to stop
 * pretending there is only one kind of job. A thread carries a
 * drawing, or photographs, or a link, or nothing, and each wants a
 * different next move -- trace it, measure it, open the link, or ask
 * the client. Said out loud on the card, that is a minute's work for
 * whoever is looking. Left unsaid, it is a dead end they have to
 * diagnose.
 *
 * ── Why it lives here ─────────────────────────────────────────────
 *
 * In measure-core rather than in the page, because the same question
 * is asked in three places -- the Apps Script writing the row, the
 * import page drawing the card, and the intake deciding whether a
 * pack can be built -- and three answers that drift apart is how the
 * page came to disagree with the file it was opening.
 */

export type JobFileRef = { name: string; url?: string };

/** What kind of thing a file on a job is. */
export type JobFileKind = "drawing" | "photo" | "document" | "other";

export type JobAssets = {
  drawings: JobFileRef[];
  photos: JobFileRef[];
  documents: JobFileRef[];
  other: JobFileRef[];
};

/**
 * Extensions, not MIME types.
 *
 * The job row stores a name and a Drive URL and nothing else, and a
 * name is what the client's phone called it. That is a weaker signal
 * than a content type, but it is the signal that survives the trip
 * through the sheet, and the cost of getting it wrong is a card that
 * says "photo" above a PDF -- not a crash.
 */
const DRAWING_EXT = /\.(pdf|dxf|dwg)$/i;
const PHOTO_EXT = /\.(jpe?g|png|heic|heif|webp|gif|tiff?)$/i;
const DOC_EXT = /\.(docx?|rtf|pages|txt|xlsx?|csv|ods|odt)$/i;

export function classifyJobFile(file: JobFileRef): JobFileKind {
  const n = file.name || "";
  if (DRAWING_EXT.test(n)) return "drawing";
  if (PHOTO_EXT.test(n)) return "photo";
  if (DOC_EXT.test(n)) return "document";
  return "other";
}

export function classifyJobFiles(files: JobFileRef[]): JobAssets {
  const out: JobAssets = { drawings: [], photos: [], documents: [], other: [] };
  for (const f of files || []) {
    const kind = classifyJobFile(f);
    if (kind === "drawing") out.drawings.push(f);
    else if (kind === "photo") out.photos.push(f);
    else if (kind === "document") out.documents.push(f);
    else out.other.push(f);
  }
  return out;
}

/* ── Which PDF ───────────────────────────────────────────────────
 *
 * "The first PDF on the job" turned out to be no better a guess
 * than "the first file" was. A real thread -- an extension enquiry
 * for 59A Ardoch Road -- carried two: our own invoice and the
 * buyer's leasehold pack. The page took the invoice and traced the
 * borders of its table, reporting 108 lines and no walls, which is
 * a true account of an invoice and a waste of everyone's afternoon.
 *
 * An invoice, a quotation, a lease pack and a floor plan are all
 * PDFs. The only thing separating them before one is opened is the
 * name the sender gave it, so that is what is scored: words that
 * mean "this is a drawing" lift it, words that mean "this is
 * paperwork" sink it below zero. Nothing is ever hidden -- the
 * picker on the page lists every file, because a ranking on
 * filenames will be wrong often enough that the override is not
 * optional.
 */

/** Names that mean paperwork, however much it looks like a drawing. */
const NOT_A_DRAWING =
  /\b(invoice|quote|quotation|estimate|receipt|terms|t&cs|contract|agreement|lease|leasehold|deed|epc|homebuyer|hb|report|certificate|insurance|guarantee|statement|remittance|brochure|signed)\b/i;

/** Names that mean a drawing. */
const LOOKS_LIKE_A_DRAWING =
  /\b(plan|plans|floorplan|floor[-_ ]?plan|elevation|elevations|section|sections|survey|measured|existing|proposed|drawing|drawings|site|block|layout|ga|as[-_ ]?built)\b/i;

/** Higher is more likely to be the client's plans. Below zero is paperwork. */
export function drawingScore(name: string): number {
  const n = String(name || "");
  let score = 0;
  if (LOOKS_LIKE_A_DRAWING.test(n)) score += 3;
  if (NOT_A_DRAWING.test(n)) score -= 4;
  // A drawing number or revision -- "…_T1", "rev B", "P01" -- is a
  // habit of drawing offices and nobody else.
  if (/\b(rev\s?[a-z]\d?|[tpc]\d{1,2})\b/i.test(n)) score += 1;
  return score;
}

/**
 * Every PDF on the job, most likely to be the plans first.
 *
 * Stable within a score, so two files that look equally plausible
 * stay in the order the client attached them.
 */
export function traceCandidates(files: JobFileRef[]): JobFileRef[] {
  return (files || [])
    .filter((f) => /\.pdf$/i.test(f.name))
    .map((f, i) => ({ f, i, score: drawingScore(f.name) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((x) => x.f);
}

/**
 * The PDF to open, or nothing.
 *
 * Nothing, rather than the least bad option, when every candidate
 * scores below zero: a job carrying only an invoice has no drawing
 * on it, and saying so sends Charlie to the measurements form
 * instead of to a traced invoice. He can still pick it by hand.
 */
export function traceableFile(files: JobFileRef[]): JobFileRef | null {
  const ranked = traceCandidates(files);
  if (!ranked.length) return null;
  return drawingScore(ranked[0].name) < 0 ? null : ranked[0];
}

/* ── Links in the body ────────────────────────────────────────────
 *
 * Estate-agent brochures, Dropbox folders, WeTransfer. A client who
 * has a floor plan but no file to attach sends a link, and until now
 * that link sat in the thread where nothing could see it.
 *
 * The hard part is not finding URLs. It is that a marketing email is
 * ninety per cent URLs -- unsubscribe, tracking pixels, the sender's
 * own footer, a logo. So anything that looks like plumbing is
 * dropped, and the rest are ranked, because the one the client meant
 * is usually the one they typed into the sentence.
 */

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

/** Footer, tracking and our own links -- never the thing the client meant. */
const NOISE = [
  /unsubscribe/i,
  /\/track(ing)?\//i,
  /googleusercontent|gstatic|doubleclick|googleadservices/i,
  /\.(png|gif|jpe?g|svg|css|js|ico)(\?|$)/i,
  /mailchimp|sendgrid|hubspot|constantcontact|klaviyo/i,
  /tmdesignsltd\.com/i,
  /mail\.google\.com/i,
  /^https?:\/\/(www\.)?(facebook|instagram|twitter|x|linkedin|youtube)\.com/i,
];

/** Hosts that are, in this trade, nearly always the plans. */
const LIKELY_PLANS =
  /(rexsoftware|rightmove|onthemarket|zoopla|dropbox|wetransfer|drive\.google|1drv\.ms|sharepoint|icloud)/i;

export type JobLink = {
  url: string;
  /** Higher is more likely to be what the client meant. */
  rank: number;
};

/**
 * Links worth showing, best first.
 *
 * Deduplicated on the URL with any trailing punctuation stripped,
 * since a URL at the end of a sentence collects the full stop.
 */
export function linksInBody(body: string): JobLink[] {
  const seen = new Map<string, JobLink>();
  for (const raw of String(body || "").match(URL_RE) || []) {
    const url = raw.replace(/[.,;:!?)\]]+$/, "");
    if (!url || seen.has(url)) continue;
    if (NOISE.some((re) => re.test(url))) continue;
    seen.set(url, { url, rank: rankLink(url) });
  }
  return [...seen.values()].sort((a, b) => b.rank - a.rank);
}

function rankLink(url: string): number {
  if (/\.pdf(\?|$)/i.test(url)) return 3;
  if (LIKELY_PLANS.test(url)) return 2;
  return 1;
}

/* ── The verdict ──────────────────────────────────────────────── */

export type JobRouteKind = "drawing" | "photos" | "links" | "empty";

export type JobRoute = {
  kind: JobRouteKind;
  /** What the job has, in the words the card shows. */
  has: string;
  /** What to do about it. */
  next: string;
  assets: JobAssets;
  links: JobLink[];
  /** The PDF to trace, when there is one. */
  trace: JobFileRef | null;
};

/**
 * One sentence about what is on the job and one about what to do.
 *
 * The order matters and is not alphabetical: a drawing beats
 * photographs beats a link beats nothing, because that is the order
 * of how much work each saves. A job with a PDF *and* photographs is
 * a tracing job; the photographs are reference.
 */
export function routeJob(
  files: JobFileRef[],
  body = "",
): JobRoute {
  const assets = classifyJobFiles(files);
  const links = linksInBody(body);
  const trace = traceableFile(assets.drawings);

  if (trace) {
    return {
      kind: "drawing",
      has: plural(assets.drawings.length, "drawing") + " on the thread",
      next: "Trace " + trace.name,
      assets,
      links,
      trace,
    };
  }

  /* PDFs that are all paperwork. The invoice-and-lease-pack case:
   * there are files, they are even PDFs, and not one of them is a
   * drawing. Sending Charlie to the measurements form is right, but
   * only if the card says why -- otherwise it reads as the page
   * having missed the attachments. */
  const paperwork = traceCandidates(assets.drawings);
  if (paperwork.length) {
    return {
      kind: "photos",
      has: plural(paperwork.length, "PDF") + ", none of them a drawing",
      next: "Enter measurements",
      assets,
      links,
      trace: null,
    };
  }

  // A DXF or DWG with no PDF: there is a drawing, we just cannot
  // read it here. Saying so beats offering to trace nothing.
  if (assets.drawings.length) {
    return {
      kind: "links",
      has: assets.drawings.map((f) => f.name).join(", "),
      next: "Open it in CAD — this page traces PDFs only",
      assets,
      links,
      trace: null,
    };
  }

  if (assets.photos.length) {
    return {
      kind: "photos",
      has: plural(assets.photos.length, "photo") + ", no drawing",
      next: "Enter measurements",
      assets,
      links,
      trace: null,
    };
  }

  if (links.length) {
    return {
      kind: "links",
      has: plural(links.length, "link") + ", no attachment",
      next: "Open the link, then enter measurements",
      assets,
      links,
      trace: null,
    };
  }

  return {
    kind: "empty",
    has: "Nothing attached",
    next: "Ask the client for a PDF floor plan or measurements",
    assets,
    links,
    trace: null,
  };
}

function plural(n: number, word: string): string {
  return n + " " + word + (n === 1 ? "" : "s");
}
