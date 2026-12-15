"use client";

/**
 * app/architect/import/page.tsx
 *
 * A client's PDF, turned into a job's geometry.
 *
 * Most work arrives as somebody else's drawing: an estate agent's
 * floor plan, a previous architect's set, a client's own measured
 * sketch. Those PDFs are vector, so the walls are already in the
 * file and tracing them by hand is half an hour spent recovering
 * information we were given.
 *
 * ── Why this is semi-automatic ────────────────────────────────────
 *
 * Automatic detection was tried properly, against a real client
 * file, three ways: parallel line pairs, closed rectangles, and
 * walking the sides of any polygon. Each found more than the last
 * and none found everything, because drawings do not agree with each
 * other -- on that one file some walls are closed boxes, some are
 * loose face lines, and the sheet border is a 27 m line that looks
 * exactly like a wall until you measure it.
 *
 * Chasing the last third with thresholds produces an extractor
 * tuned to one client's PDF. So detection proposes, and Charlie
 * disposes: the walls it found are drawn in red over the original,
 * and a click adds one it missed or removes one it invented. Thirty
 * seconds, and the rooms are built from a set a human has agreed
 * with.
 *
 * Nothing leaves the browser. The PDF is fetched from the job's
 * Drive folder as base64 and parsed here.
 */

import Link from "next/link";
import {
  ENDPOINT_KEY,
  SECRET_KEY,
  savedEndpoint,
  savedSecret,
} from "@/lib/connection";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readPdfPages } from "@/lib/readPdfPages";
import {
  buildImportedDxf,
  detectOpenings,
  roomLabels,
  largestCluster,
  splitPlansByGap,
  calibrateScale,
  detectWallsInPaths,
  detectWalls,
  drawingScore,
  routeJob,
  traceCandidates,
  wallsToMetres,
  blocksFromRooms,
  blocksFromWalls,
  faceOpeningsFromPlan,
  frontFaceFromPlan,
  largestPrintedDimensionM,
  looksLikeABuilding,
  roomsFromWalls,
  turnFootprint,
  buildDetailedPlanDxf,
  type PdfPage,
  type Calibration,
} from "@tm-designs/measure-core";
import type { RoomDraft } from "@tm-designs/measure-core";

const DEFAULT_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbxHHqUOQ__4RFdxyWKdN2wYi9FgG0bI6MqPtEO9FaiUst52erlLM-fp4O-stup8moQW/exec";

type Job = {
  jobId: string;
  createdAt: string;
  client: string;
  clientEmail: string;
  address: string;
  threadUrl: string;
  files: { name: string; url: string }[];
  status: string;
  /* Links found in the thread by the ingest. Absent on rows written
   * before the Links column existed, which is most of them. */
  links?: string[];
};

type WallM = {
  a: { x: number; z: number };
  b: { x: number; z: number };
  thicknessM: number;
};

/** What this job has and what to do about it. */
function routeOf(j: Job) {
  return routeJob(j.files, (j.links || []).join("\n"));
}

/**
 * The file picker.
 *
 * Shown whenever a job has more than one PDF on it, which is most
 * of the real ones: our invoice, the client's lease pack, a quote,
 * and somewhere among them the plans. The ranking decides which
 * opens first; this decides when the ranking is wrong.
 */
function TracePicker({
  files,
  value,
  onPick,
}: {
  files: { name: string }[];
  value: string;
  onPick: (name: string) => void;
}) {
  const pdfs = traceCandidates(files);
  if (pdfs.length < 2) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <label className={label + " mb-0"}>Trace</label>
      <select
        value={value}
        onChange={(e) => onPick(e.target.value)}
        className="rounded-lg border border-outline-variant/50 bg-white px-3 py-2 text-sm"
      >
        {pdfs.map((f) => (
          <option key={f.name} value={f.name}>
            {f.name}
            {drawingScore(f.name) < 0 ? " — looks like paperwork" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The link on its own, without the "— saved as …" the ingest adds. */
function linkHref(entry: string): string {
  return entry.split(" — ")[0].trim();
}

const card =
  "rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4";
const label =
  "mb-1 block text-xs font-bold uppercase tracking-widest text-on-surface-variant";
const field =
  "w-full rounded-lg border border-outline-variant/50 bg-white px-3 py-2 text-base";

export default function ImportPage() {
  const [endpoint, setEndpoint] = useState("");
  const [secret, setSecret] = useState("");
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [job, setJob] = useState<Job | null>(null);
  /** The file being traced, so the picker can show and change it. */
  const [traceName, setTraceName] = useState("");
  const [pages, setPages] = useState<PdfPage[]>([]);
  const [pageIndex, setPageIndex] = useState(0);

  const [cal, setCal] = useState<Calibration | null>(null);
  const [ptPerM, setPtPerM] = useState(0);
  /*
   * Storeys, typed rather than inferred.
   *
   * Counting the plans on the sheet worked on paper and not in
   * practice: on a real set the ground and first floors sit close
   * enough together to read as one drawing, so every elevation came
   * out as a bungalow. One number typed once is worth more than a
   * cleverer guess that is wrong.
   */
  const [storeys, setStoreys] = useState(2);
  const [saved, setSaved] = useState("");
  const [walls, setWalls] = useState<WallM[]>([]);
  const [drawing, setDrawing] = useState<{ x: number; z: number } | null>(null);
  const [hover, setHover] = useState<{ x: number; z: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setEndpoint(savedEndpoint(DEFAULT_ENDPOINT));
    setSecret(savedSecret());
  }, []);

  const post = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await fetch(endpoint, {
        method: "POST",
        body: JSON.stringify({ ...body, secret }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Request failed.");
      return json;
    },
    [endpoint, secret],
  );

  const loadJobs = useCallback(async () => {
    setError(null);
    setBusy("Loading jobs…");
    try {
      // Pull anything labelled since the last trigger run first, so a
      // thread labelled a minute ago is already here.
      await post({ action: "ingest" }).catch(() => undefined);
      const json = await post({ action: "jobs" });
      setJobs(json.jobs as Job[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy("");
    }
  }, [post]);

  /** Fetch a job's PDF and read every page's geometry. */
  const openJob = useCallback(
    async (j: Job, chosen?: string) => {
      setError(null);
      setBusy("Reading the PDF…");
      setJob(j);
      setPages([]);
      setWalls([]);
      setCal(null);
      setTraceName(chosen ?? "");
      try {
        /*
         * A PDF or nothing.
         *
         * This used to fall back to the first file on the job, which
         * is only a PDF if the client happened to attach one first.
         * A quotation thread with two photographs on it handed a
         * JPEG to the page reader, which answered "Invalid PDF
         * structure" -- true, and no use at all to whoever is
         * looking at it, because the job is not broken and neither
         * is the file.
         *
         * Now a job with no drawing on it is not an error at all. It
         * is selected like any other and the panel below says what
         * it has and where to go next, because that is a real and
         * ordinary kind of job, not a failure to be reported.
         *
         * `chosen` is the override from the picker. A ranking built
         * on filenames gets the Ardoch Road job right and will get
         * some other job wrong, so the list is always on the page
         * and what is on it is always openable -- including the
         * invoice, if that is what Charlie means to look at.
         */
        const pdf = chosen
          ? j.files.find((f) => f.name === chosen)
          : routeJob(j.files, (j.links || []).join("\n")).trace;
        if (!pdf) return;
        setTraceName(pdf.name);
        const json = await post({
          action: "job_file",
          id: j.jobId,
          name: pdf.name,
        });
        const binary = atob(json.file.base64 as string);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const parsed = await readPdfPages(bytes);
        setPages(parsed);
        // The busiest page is nearly always a plan, so start there
        // rather than on the drawing register.
        let best = 0;
        parsed.forEach((p, i) => {
          if (p.lines.length > parsed[best].lines.length) best = i;
        });
        setPageIndex(best);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy("");
      }
    },
    [post],
  );

  const page = pages[pageIndex];

  // Scale and first-pass walls, whenever the page changes.
  useEffect(() => {
    if (!page) return;
    const c = calibrateScale(page);
    setCal(c);
    const p = c?.ptPerM ?? 0;
    setPtPerM(p);
    if (!p) {
      setWalls([]);
      return;
    }
    /*
     * Both readings, together.
     *
     * Drawings mix conventions -- boxes here, loose face lines
     * there -- so take what each finds and drop the duplicates.
     * Over-detecting is the better failure: deleting a wrong wall
     * is one click, spotting a missing one is work.
     */
    const found = [
      ...detectWallsInPaths(page, p),
      ...detectWalls(page, p),
    ];
    const asM = wallsToMetres(found, p);
    const kept: WallM[] = [];
    for (const w of asM) {
      const dup = kept.some(
        (k) =>
          (Math.hypot(k.a.x - w.a.x, k.a.z - w.a.z) < 0.25 &&
            Math.hypot(k.b.x - w.b.x, k.b.z - w.b.z) < 0.25) ||
          (Math.hypot(k.a.x - w.b.x, k.a.z - w.b.z) < 0.25 &&
            Math.hypot(k.b.x - w.a.x, k.b.z - w.a.z) < 0.25),
      );
      if (!dup) kept.push(w);
    }
    setWalls(kept);
  }, [page]);

  const rooms = useMemo(
    () => (walls.length ? roomsFromWalls(walls) : []),
    [walls],
  );

  /*
   * ── The shape, not just the rooms ────────────────────────────
   *
   * This page has always produced a floor plan and stopped there,
   * so the one kind of job that arrives knowing the building's
   * real shape was the one that threw it away: the elevations
   * drew a box around a traced L.
   *
   * The footprint is the union of the rooms, cut into rectangles
   * along the coordinates its own corners sit on. Which way it
   * faces is a question no plan can answer -- north could be any
   * direction and the drawing could be any way up -- so there is
   * a button to turn it rather than a guess. An earlier version
   * guessed, by turning anything deeper than it was wide, which
   * put the front door of every terrace on the party wall.
   */
  const [turns, setTurns] = useState(0);

  const footprint = useMemo(() => {
    /*
     * Walls first, rooms second.
     *
     * Rooms need closed loops and a traced plan rarely has them:
     * every door is a gap and one missing junction loses the loop,
     * the room and the footprint with it. On a real set the
     * existing ground floor gave no rooms at all from a hundred
     * and sixty-nine walls. Flooding the walls does not care about
     * gaps, so it is tried first, and the room route stays as the
     * fallback for the plans where the loops do close.
     */
    let blocks = walls.length ? blocksFromWalls(walls, { storeys }) : [];
    if (looksLikeABuilding(blocks) && rooms.length) {
      const fromRooms = blocksFromRooms(rooms, { storeys });
      if (!looksLikeABuilding(fromRooms)) blocks = fromRooms;
    }

    /*
     * ── Turned by the drawing, not by hand ───────────────────
     *
     * A British house keeps its hall, its porch and its front
     * door at the front, and a plan nearly always labels them --
     * so which way this faces is a matter of reading the drawing
     * rather than clicking a button until it looks right.
     *
     * When the words are not there it says so and turns nothing.
     * That is the difference between this and the proportion
     * rule I took out, which turned anything deeper than it was
     * wide and so put the front door of every terrace on the
     * party wall: a wrong turn made silently is worse than no
     * turn, because every elevation comes out named for the
     * wrong face and all four are plausible.
     */
    const guess =
      page && blocks.length
        ? frontFaceFromPlan(
            blocks,
            page.texts.map((t) => ({
              at: { x: t.at.x / ptPerM, z: -t.at.y / ptPerM },
              value: t.value,
            })),
          )
        : null;
    const auto = guess?.confident ? guess.turns : 0;

    for (let i = 0; i < (turns + auto) % 4; i += 1) blocks = turnFootprint(blocks);
    return blocks;
  }, [walls, rooms, storeys, turns, page, ptPerM]);

  /*
   * Where the windows actually are.
   *
   * The elevations space them evenly, which is honest on a
   * proposal and a fiction on an existing drawing -- the whole
   * point of an existing elevation is that it is the house that is
   * standing, and an officer comparing it with a photograph will
   * find the windows somewhere else.
   *
   * The plan knows the positions and the widths. It does not know
   * the heights: a plan is a horizontal cut and a sill is not in
   * it, so those stay the practice's figures. Position measured,
   * height assumed, and said so rather than blurred.
   */
  const tracedOpenings = useMemo(() => {
    if (!footprint.length || !walls.length) return undefined;
    const gaps = detectOpenings(walls);
    if (!gaps.length) return undefined;
    /* A detected opening is a centre, a width and the angle the
     * wall runs at; the face matcher wants its two ends. */
    const planOpenings = gaps.map((g) => {
      const r = (g.angleDeg * Math.PI) / 180;
      const hx = (Math.cos(r) * g.widthM) / 2;
      const hz = (Math.sin(r) * g.widthM) / 2;
      return {
        a: { x: g.at.x - hx, z: g.at.z - hz },
        b: { x: g.at.x + hx, z: g.at.z + hz },
        kind: g.kind,
      };
    });
    const per: Record<string, ReturnType<typeof faceOpeningsFromPlan>> = {};
    for (const side of ["front", "rear", "left", "right"] as const) {
      const found = faceOpeningsFromPlan(footprint, planOpenings, side, {
        floor: 0,
        fflM: 0.4,
      });
      if (found.length) per[side] = found;
    }
    return Object.keys(per).length ? per : undefined;
  }, [footprint, walls]);

  /* How the page decided which way round the plan goes, so it can
   * be said rather than silently applied. */
  const facing = useMemo(() => {
    if (!page || !footprint.length || !ptPerM) return null;
    return frontFaceFromPlan(
      footprint,
      page.texts.map((t) => ({
        at: { x: t.at.x / ptPerM, z: -t.at.y / ptPerM },
        value: t.value,
      })),
    );
  }, [page, footprint, ptPerM]);

  /* What the sheet says it is, for comparison. Nothing in the
   * geometry can settle a disagreement between two plausible
   * footprints; the overall dimension printed on the drawing can. */
  const printedM = useMemo(
    () => (page ? largestPrintedDimensionM(page.texts) : null),
    [page],
  );
  const footprintDoubt = useMemo(
    () =>
      footprint.length
        ? looksLikeABuilding(footprint, printedM)
        : "nothing was traced",
    [footprint, printedM],
  );

  /* Why this footprint should not be drawn, if it should not be. */


  /** Everything in metres, for drawing both the PDF and the walls. */
  const view = useMemo(() => {
    if (!page || !ptPerM) return null;
    const toM = (p: { x: number; y: number }) => ({
      x: p.x / ptPerM,
      z: -p.y / ptPerM,
    });
    const lines = page.lines.map((l) => ({ a: toM(l.a), b: toM(l.b) }));
    const pts = lines.flatMap((l) => [l.a, l.b]);
    if (!pts.length) return null;
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minZ = Math.min(...pts.map((p) => p.z));
    const maxZ = Math.max(...pts.map((p) => p.z));
    return { lines, minX, maxX, minZ, maxZ };
  }, [page, ptPerM]);

  /** Where a click landed, in metres. */
  const pointAt = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const svg = svgRef.current;
      if (!svg || !view) return null;
      const r = svg.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width;
      const fy = (e.clientY - r.top) / r.height;
      return {
        x: view.minX + fx * (view.maxX - view.minX),
        z: view.minZ + fy * (view.maxZ - view.minZ),
      };
    },
    [view],
  );

  const onClick = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const p = pointAt(e);
      if (!p) return;
      if (e.shiftKey) {
        // Shift-click removes the wall nearest the pointer.
        let best = -1;
        let bestD = 0.4;
        walls.forEach((w, i) => {
          const dx = w.b.x - w.a.x;
          const dz = w.b.z - w.a.z;
          const L2 = dx * dx + dz * dz || 1;
          const t = Math.max(
            0,
            Math.min(1, ((p.x - w.a.x) * dx + (p.z - w.a.z) * dz) / L2),
          );
          const d = Math.hypot(w.a.x + t * dx - p.x, w.a.z + t * dz - p.z);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        });
        if (best >= 0) setWalls(walls.filter((_, i) => i !== best));
        return;
      }
      /*
       * Snap to what is already there.
       *
       * A room closes only if its walls share corners. Clicking by
       * eye lands you 50 mm out every time, the loop never closes,
       * and the room count stays at nought however carefully you
       * draw -- which is exactly what happened the first time this
       * was used. So every click is pulled to the nearest existing
       * wall end within 400 mm.
       */
      const snap = (q: { x: number; z: number }) => {
        let best = q;
        let bestD = 0.4;
        for (const w of walls) {
          for (const e of [w.a, w.b]) {
            const d = Math.hypot(e.x - q.x, e.z - q.z);
            if (d < bestD) {
              bestD = d;
              best = e;
            }
          }
        }
        return best;
      };

      if (!drawing) {
        setDrawing(snap(p));
        return;
      }
      // Second click finishes a wall. Snap to square: a wall a few
      // degrees off is a wall that will not close a room.
      const snapped = snap(p);
      const dx = snapped.x - drawing.x;
      const dz = snapped.z - drawing.z;
      /*
       * Square, unless the snap says otherwise.
       *
       * Forcing every wall to horizontal or vertical is right for a
       * house and wrong for a corner that was snapped to a real
       * point: moving it to square would undo the snap and reopen
       * the gap. So a snapped end is taken as given.
       */
      const snappedToSomething =
        Math.hypot(snapped.x - p.x, snapped.z - p.z) > 1e-6;
      const end = snappedToSomething
        ? snapped
        : Math.abs(dx) > Math.abs(dz)
          ? { x: snapped.x, z: drawing.z }
          : { x: drawing.x, z: snapped.z };
      if (Math.hypot(end.x - drawing.x, end.z - drawing.z) > 0.3) {
        setWalls([...walls, { a: drawing, b: end, thicknessM: 0.1 }]);
      }
      setDrawing(null);
    },
    [pointAt, walls, drawing],
  );

  const downloadDxf = useCallback(() => {
    if (!walls.length) return;
    /*
     * The whole set, from what was detected.
     *
     * This used to refuse unless the walls closed into rooms, which
     * meant the usual answer was no download at all. Charlie wants a
     * file to open and adjust in CAD, not a tracing exercise in a
     * browser, so it commits to the detection and labels every
     * assumption on the sheet.
     */
    /*
     * Everything the page already knows, handed to the builder.
     *
     * The openings and the room names are in the PDF; not passing
     * them meant the drawing invented evenly spaced windows and
     * unnamed rooms while the real ones sat unused in memory.
     */
    /*
     * Plans split by the white space between them, not by which
     * walls touch. See splitPlansByGap -- connectivity left most of
     * the first floor on the floor.
     */
    const plans = splitPlansByGap(walls);
    const main = plans[0] ?? largestCluster(walls);
    const xs = main.flatMap((w) => [w.a.x, w.b.x]);
    const zs = main.flatMap((w) => [w.a.z, w.b.z]);
    const bounds = {
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      z0: Math.min(...zs),
      z1: Math.max(...zs),
    };
    const others = plans.slice(1, 3);

    const dxf = buildImportedDxf(main, {
      openings: detectOpenings(main),
      roomLabels: page ? roomLabels(page, ptPerM, bounds) : [],
      otherPlans: others,
      projectName: job?.address || job?.client || "Imported plan",
      address: job?.address,
      storeys,
      scaleNote: cal
        ? `${ptPerM.toFixed(2)} pt/m, read from ${cal.agreed} printed dimensions (nearest 1:${cal.nearestScale})`
        : `${ptPerM.toFixed(2)} pt/m, set by hand`,
    });
    const name = `${job?.jobId || "import"}-existing.dxf`;
    const blob = new Blob([dxf], { type: "application/dxf" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);

    /*
     * And on the job, not just in the Downloads folder.
     *
     * "What did we send them?" has to be answerable months later,
     * and the job's Drive folder is where the rest of it lives.
     * The download is for now; the copy on the job is the record.
     */
    if (job?.jobId) {
      const bytes = new TextEncoder().encode(dxf);
      let binary = "";
      bytes.forEach((b) => {
        binary += String.fromCharCode(b);
      });
      void post({
        action: "job_save",
        id: job.jobId,
        name,
        base64: btoa(binary),
        mimeType: "application/dxf",
      })
        .then(() => setSaved(name))
        .catch((err) =>
          setError(err instanceof Error ? err.message : String(err)),
        );
    }

    /*
     * Keep the traced geometry for the proposal tool.
     *
     * Designing the extension used to mean rebuilding the house in
     * the proposal tool by hand, when the import had just worked it
     * all out. Handing it over is a few kilobytes in local storage
     * and saves doing the same job twice.
     */
    window.localStorage.setItem(
      "tm.import.handoff",
      JSON.stringify({
        jobId: job?.jobId ?? "",
        address: job?.address ?? "",
        storeys,
        walls: main,
      }),
    );
  }, [walls, job, cal, ptPerM, storeys, post, page]);

  const X = (p: { x: number; z: number }) =>
    view ? ((p.x - view.minX) / (view.maxX - view.minX)) * 1000 : 0;
  const Y = (p: { x: number; z: number }) =>
    view
      ? ((p.z - view.minZ) / (view.maxZ - view.minZ)) *
        (1000 * ((view.maxZ - view.minZ) / (view.maxX - view.minX)))
      : 0;
  const H = view
    ? 1000 * ((view.maxZ - view.minZ) / (view.maxX - view.minX))
    : 600;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-6">
      {/* Home, not the submissions list.
          Back went to /architect, which is a different queue
          entirely -- so leaving this page landed you somewhere you
          had not been, and getting home took two more clicks. Every
          other tool page goes to the index; this one was the
          exception for no reason anyone could name. */}
      <Link href="/" className="text-sm font-bold text-primary">
        &larr; Home
      </Link>
      <h1 className="font-headline mt-2 text-3xl">Plans sent via email</h1>
      <p className="mt-1 text-sm text-on-surface-variant">
        Jobs arrive by email. Label a thread <code>TM/job</code> in Gmail and it
        appears here with its drawings.
      </p>
      {/* Which build this is, so "did it deploy?" is answered by
          looking rather than by comparing file sizes. */}
      <p className="mt-1 text-xs text-on-surface-variant">
        Build {process.env.NEXT_PUBLIC_BUILD_ID ?? "dev"}
      </p>

      <section className={card + " mt-5"}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={label}>Apps Script endpoint</label>
            <input
              value={endpoint}
              onChange={(e) => {
                setEndpoint(e.target.value);
                window.localStorage.setItem(ENDPOINT_KEY, e.target.value);
              }}
              className={field}
            />
          </div>
          <div>
            <label className={label}>Admin secret</label>
            <input
              type="password"
              value={secret}
              onChange={(e) => {
                setSecret(e.target.value);
                window.localStorage.setItem(SECRET_KEY, e.target.value);
              }}
              className={field}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadJobs()}
          className="mt-3 rounded-lg bg-primary px-5 py-2.5 font-bold text-on-primary"
        >
          {busy || "Load jobs"}
        </button>
        {error && <p className="mt-2 text-sm text-error">{error}</p>}
      </section>

      {jobs && (
        <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {jobs.map((j) => (
            <button
              key={j.jobId}
              type="button"
              onClick={() => void openJob(j)}
              className={`${card} text-left ${job?.jobId === j.jobId ? "ring-2 ring-primary" : ""}`}
            >
              <p className="font-headline text-base">{j.address || j.client}</p>
              {/*
               * What is on the job, not how many files are on it.
               * "4 files" was true of a thread with two photographs
               * and no drawing, and told whoever read it nothing
               * about whether this page could do anything with it.
               */}
              <p className="mt-1 text-xs text-on-surface-variant">
                {j.client} · {routeOf(j).has} · {j.status}
              </p>
              <p className="mt-2 text-xs font-bold text-primary">
                {routeOf(j).next}
              </p>
            </button>
          ))}
          {!jobs.length && (
            <p className="text-sm text-on-surface-variant">
              No jobs yet. Label a thread <code>TM/job</code> in Gmail.
            </p>
          )}
        </section>
      )}

      {/*
       * A job with no drawing on it.
       *
       * This is where the two real threads landed: a deck quotation
       * carrying two phone photographs, and a C3-to-C4 enquiry whose
       * floor plan was behind an agent's brochure link. Neither can
       * be traced and both are perfectly good jobs, so rather than
       * an error they get the three things that are actually useful
       * -- what came in, the links to open, and the door through to
       * the drawings page with the job already selected.
       */}
      {job && !pages.length && !busy && !routeOf(job).trace && (
        <section className={card + " mt-5"}>
          <p className="font-headline text-base">
            {job.address || job.client}
          </p>
          <p className="mt-1 text-sm text-on-surface-variant">
            {routeOf(job).has}. This page traces a drawing out of a PDF, so
            there is nothing here to trace.
          </p>

          {job.files.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {job.files.map((f) => (
                <li key={f.name}>
                  {f.url ? (
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      {f.name}
                    </a>
                  ) : (
                    f.name
                  )}
                </li>
              ))}
            </ul>
          )}

          {(job.links || []).length > 0 && (
            <>
              <p className={label + " mt-4"}>Links in the thread</p>
              <ul className="space-y-1 text-sm">
                {(job.links || []).map((entry) => (
                  <li key={entry}>
                    <a
                      href={linkHref(entry)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline break-all"
                    >
                      {linkHref(entry)}
                    </a>
                    {entry.includes(" — ") && (
                      <span className="ml-2 text-xs text-on-surface-variant">
                        {entry.split(" — ").slice(1).join(" — ")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {/* Even here, where nothing looked like a drawing, the
              PDFs stay openable -- the ranking is a guess and this
              is where it is overruled. */}
          <TracePicker
            files={job.files}
            value={traceName}
            onPick={(name) => void openJob(job, name)}
          />

          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={`/architect/elevations?job=${encodeURIComponent(job.jobId)}`}
              className="rounded-lg bg-primary px-5 py-2.5 font-bold text-on-primary"
            >
              Enter measurements
            </a>
            {job.threadUrl && (
              <a
                href={job.threadUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-outline-variant/50 px-5 py-2.5 font-bold text-primary"
              >
                Open the thread
              </a>
            )}
          </div>
        </section>
      )}

      {pages.length > 0 && (
        <section className={card + " mt-5"}>
          {/* Which file, above which sheet of it: the wrong file
              traced cleanly looks exactly like the right file
              traced badly until you can see its name. */}
          {job && (
            <TracePicker
              files={job.files}
              value={traceName}
              onPick={(name) => void openJob(job, name)}
            />
          )}
          {/*
           * The way out, from here too.
           *
           * "Enter measurements" was only on the panel for a job
           * with nothing to trace, so opening a PDF to check it --
           * which is exactly what you do before deciding a job has
           * no plan on it -- took the button away. The answer to
           * "this sheet is no good either" has to be reachable from
           * the sheet you are looking at.
           */}
          {job && (
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <a
                href={`/architect/elevations?job=${encodeURIComponent(job.jobId)}`}
                className="text-sm font-bold text-primary underline"
              >
                No plan here — enter measurements →
              </a>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className={label + " mb-0"}>Sheet</label>
            <select
              value={pageIndex}
              onChange={(e) => setPageIndex(Number(e.target.value))}
              className="rounded-lg border border-outline-variant/50 bg-white px-3 py-2 text-sm"
            >
              {pages.map((p, i) => (
                <option key={i} value={i}>
                  Sheet {i + 1} — {p.lines.length} lines
                </option>
              ))}
            </select>

            <label className={label + " mb-0"}>Scale</label>
            <input
              value={ptPerM ? ptPerM.toFixed(2) : ""}
              onChange={(e) => setPtPerM(Number(e.target.value) || 0)}
              className="w-28 rounded-lg border border-outline-variant/50 bg-white px-3 py-2 text-sm"
            />
            <label className={label + " mb-0"}>Storeys</label>
            <input
              type="number"
              min={1}
              max={4}
              value={storeys}
              onChange={(e) => setStoreys(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 rounded-lg border border-outline-variant/50 bg-white px-3 py-2 text-sm"
            />

            <span className="text-xs text-on-surface-variant">
              pt/m
              {cal
                ? ` · read from ${cal.agreed} dimensions, nearest 1:${cal.nearestScale}${
                    cal.confident ? "" : " — worth checking"
                  }`
                : " · no printed dimensions found, set it by hand"}
            </span>

            <span className="ml-auto text-sm">
              <strong>{walls.length}</strong> walls traced
            </span>
            <button
              type="button"
              onClick={downloadDxf}
              disabled={!walls.length}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary disabled:opacity-40"
            >
              Download DXF
            </button>
            {saved && (
              <span className="text-xs text-on-surface-variant">
                Saved to the job
              </span>
            )}
            <a
              href="/architect/proposal"
              className="rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary"
            >
              Design an extension &rarr;
            </a>
            {footprint.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setTurns((t) => t + 1)}
                  className="rounded-lg border border-outline-variant/50 px-4 py-2 text-sm font-bold text-primary"
                >
                  Turn a quarter
                </button>
                <button
                  type="button"
                  disabled={!!footprintDoubt}
                  onClick={() => {
                    /* Handed over in storage rather than in the URL:
                     * a footprint is a list of rectangles, and a
                     * query string long enough to hold one is a
                     * query string something will truncate. */
                    window.localStorage.setItem(
                      "tm.architect.footprint",
                      JSON.stringify({
                        at: new Date().toISOString(),
                        from: job?.address || job?.client || "an imported plan",
                        blocks: footprint,
                        faceOpenings: tracedOpenings,
                      }),
                    );
                    window.location.href = job
                      ? `/architect/elevations?job=${encodeURIComponent(job.jobId)}`
                      : "/architect/elevations";
                  }}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary disabled:opacity-40"
                >
                  Draw this shape &rarr;
                </button>
                <span className="self-center text-xs text-on-surface-variant">
                  {footprint.length === 1
                    ? "One block"
                    : `${footprint.length} blocks`}
                  {" · "}
                  {Math.max(...footprint.map((b) => b.x1)).toFixed(1)} ×{" "}
                  {Math.max(...footprint.map((b) => b.z1)).toFixed(1)} m
                  {/*
                    * Said plainly rather than left as a disabled
                    * button nobody can explain. A footprint that is
                    * nearly right gets corrected; one made of strips
                    * gets drawn, and what comes out is a
                    * building-shaped object of the right overall
                    * size, which is the kind of wrong that looks
                    * finished.
                    */}
                  {footprintDoubt && (
                    <span className="text-error">
                      {" · not a shape worth drawing: "}
                      {footprintDoubt}
                    </span>
                  )}
                  {!footprintDoubt && facing && (
                    <span className={facing.confident ? "" : "text-on-surface-variant"}>
                      {" · "}
                      {facing.confident
                        ? `turned to suit: ${facing.because}`
                        : `which way it faces: ${facing.because}`}
                    </span>
                  )}
                  {!footprintDoubt && tracedOpenings && (
                    <span>
                      {" · "}
                      {Object.values(tracedOpenings).reduce((n, v) => n + v.length, 0)}
                      {" openings off the plan"}
                    </span>
                  )}
                  {!footprintDoubt && printedM && (
                    <span
                      className={
                        Math.abs(
                          Math.max(...footprint.map((b) => Math.max(b.x1, b.z1))) -
                            printedM,
                        ) /
                          printedM >
                        0.1
                          ? "text-error"
                          : ""
                      }
                    >
                      {" · the sheet says "}
                      {printedM.toFixed(2)} m
                    </span>
                  )}
                </span>
              </>
            )}
          </div>

          <p className="mt-2 text-xs text-on-surface-variant">
            Red is what was traced from the PDF. Download the DXF and adjust it
            in CAD — nothing here is editable on purpose.
          </p>

          {view && (
            <div
              className="mt-3 overflow-auto rounded-xl border border-outline-variant/30"
              style={{ background: "#13161a", maxHeight: 640 }}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 1000 ${H.toFixed(0)}`}
                style={{ width: "100%", display: "block", cursor: "crosshair" }}

              >
                {/* The client's drawing, as supplied. */}
                {view.lines.map((l, i) => (
                  <line
                    key={i}
                    x1={X(l.a)}
                    y1={Y(l.a)}
                    x2={X(l.b)}
                    y2={Y(l.b)}
                    stroke="#39414b"
                    strokeWidth={0.7}
                  />
                ))}
                {/* Rooms found, filled, so a closed room is obvious. */}
                {rooms.map((r, i) => (
                  <polygon
                    key={`r${i}`}
                    points={r.outline
                      .map((p) => `${X(p).toFixed(1)},${Y(p).toFixed(1)}`)
                      .join(" ")}
                    fill="rgba(54,211,153,0.16)"
                    stroke="#36d399"
                    strokeWidth={1}
                  />
                ))}
                {/* Walls: detected or drawn. */}
                {walls.map((w, i) => (
                  <line
                    key={`w${i}`}
                    x1={X(w.a)}
                    y1={Y(w.a)}
                    x2={X(w.b)}
                    y2={Y(w.b)}
                    stroke="#ff4d4d"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                  />
                ))}
                {/* Wall ends, so it is obvious what a click will
                    snap to rather than a matter of luck. */}
                {walls.flatMap((w, i) =>
                  [w.a, w.b].map((e, k) => (
                    <circle
                      key={`e${i}-${k}`}
                      cx={X(e)}
                      cy={Y(e)}
                      r={2}
                      fill="#36d399"
                    />
                  )),
                )}
                {drawing && hover && (
                  <line
                    x1={X(drawing)}
                    y1={Y(drawing)}
                    x2={X(
                      Math.abs(hover.x - drawing.x) > Math.abs(hover.z - drawing.z)
                        ? { x: hover.x, z: drawing.z }
                        : { x: drawing.x, z: hover.z },
                    )}
                    y2={Y(
                      Math.abs(hover.x - drawing.x) > Math.abs(hover.z - drawing.z)
                        ? { x: hover.x, z: drawing.z }
                        : { x: drawing.x, z: hover.z },
                    )}
                    stroke="#ffd166"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                )}
              </svg>
            </div>
          )}

          {rooms.length > 0 && (
            <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-3">
              {rooms.map((r, i) => (
                <li key={i} className="text-on-surface-variant">
                  {r.name} — {r.areaM2.toFixed(1)} m²
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
