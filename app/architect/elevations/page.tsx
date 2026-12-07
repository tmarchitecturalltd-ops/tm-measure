"use client";

/**
 * app/architect/elevations/page.tsx
 *
 * A job's drawings, from the figures somebody quotes.
 *
 * ── Why this page does more than its path says ────────────────────
 *
 * It started as elevations and now produces plans and full packs
 * too. The URL stays what it is because it is in people's history
 * and in at least one email; the heading says what it actually
 * does. Renaming the route would cost more than the stale word in
 * the path does.
 *
 * ── One call, not three ───────────────────────────────────────────
 *
 * Everything goes through buildDrawingPack, which is what the
 * batch command calls. The page does not assemble views, sheets
 * and gates itself — the moment it did, the drawing reviewed here
 * and the one produced by an overnight run would start to differ,
 * and nobody would know which was which.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ELEVATION_SIDES,
  buildDrawingPack,
  packSummary,
  withFrontGable,
  withOutrigger,
  withSideExtension,
  type MassBlock,
  reportLines,
  type DetailLevel,
  type DrawingBrief,
  type DrawingPack,
  type DrawingType,
  type ElevSetSide,
  type ElevSheetInfo,
  type HouseElevations,
} from "@tm-designs/measure-core";
import {
  listRuns,
  markSaved,
  saveRun,
  type StoredRun,
} from "@/lib/runStore";

const ENDPOINT_KEY = "tm.architect.endpoint";
const SECRET_KEY = "tm.architect.secret";

/** A job as the Apps Script endpoint returns it. */
type Job = { jobId: string; client: string; address: string; status: string };

const TYPES: { id: DrawingType; label: string; note: string }[] = [
  { id: "elevations", label: "Elevations", note: "Four views and a sheet" },
  { id: "plans", label: "Floor plans", note: "Each floor and a sheet" },
  { id: "full", label: "Full pack", note: "Both, on one run" },
];

const DETAILS: { id: DetailLevel; label: string; note: string }[] = [
  { id: "plain", label: "Plain", note: "House style: the building and a scale bar" },
  { id: "modern", label: "Modern", note: "Plain, with the stock detail dropped too" },
  { id: "detailed", label: "Detailed", note: "Levels, chains and callouts to build from" },
];

/**
 * The shapes this office actually draws.
 *
 * ── Why a picker and not a block editor ──────────────────────────
 *
 * The massing model takes any list of rectangles, which is the
 * right thing for the model and the wrong thing to put in front of
 * somebody with a drawing to get out. Four named forms cover
 * nearly every job here, each wants two or three numbers, and a
 * general footprint editor would be a worse CAD package bolted
 * onto a tool whose point is not having to open CAD.
 *
 * Anything stranger than these is a job for the tracer, or for
 * drawing by hand. Saying so is better than a blank canvas that
 * implies otherwise.
 */
const FORMS = [
  { id: "box", label: "Simple", note: "One rectangle: the width and depth above" },
  { id: "outrigger", label: "Rear outrigger", note: "Back-addition down one flank" },
  { id: "front-gable", label: "Front gable", note: "A bay breaking the front plane" },
  { id: "side-extension", label: "Side extension", note: "A wing on a flank, set back" },
] as const;

type FormId = (typeof FORMS)[number]["id"] | "traced";

export default function DrawingsPage() {
  const [type, setType] = useState<DrawingType>("full");
  const [detail, setDetail] = useState<DetailLevel>("plain");
  const [house, setHouse] = useState<HouseElevations>({
    widthM: 8.4,
    depthM: 6.2,
    storeys: 2,
    storeyHeightM: 2.5,
    pitchDeg: 35,
    roof: "gable",
    frontFaces: "S",
  });
  const [extensionDepth, setExtensionDepth] = useState(0);
  /*
   * The plot, for the block plan.
   *
   * Blank rather than zero, and blank means "not known" rather
   * than "nothing there". A boundary nobody has measured is the
   * commonest case by a distance, and a plan that quietly assumes
   * the garden stops at the back wall is a plan that argues the
   * wrong case about overlooking. Leave them empty and the sheet
   * says it was never surveyed.
   */
  const [plot, setPlot] = useState({ front: "", rear: "", left: "", right: "" });
  const [northDeg, setNorthDeg] = useState(0);
  const [form, setForm] = useState<FormId>("box");
  /*
   * A footprint handed over by the importer.
   *
   * A fifth form, and not in the picker: it is not a shape you
   * choose, it is one that arrived, and offering "Traced" on a
   * page with nothing traced would be a dead option on every
   * other visit.
   */
  const [traced, setTraced] = useState<{
    from: string;
    blocks: MassBlock[];
    faceOpenings?: HouseElevations["faceOpenings"];
  } | null>(null);
  /* One bag of numbers for all four forms. They do not overlap
   * enough to be worth four states, and keeping the figures when
   * you switch back and forth is the behaviour anyone expects. */
  const [shape, setShape] = useState({
    wingWidthM: 2.8,
    wingDepthM: 4,
    wingStoreys: 2,
    side: "left" as "left" | "right",
    projectionM: 1.2,
    offsetM: 0.6,
    setBackM: 1,
    wingEavesM: 4.6,
  });

  /*
   * Which drawings to issue.
   *
   * The whole set is always generated and checked — half the
   * gates are about the four elevations agreeing with each other
   * and cannot run on one view — so this decides what comes out,
   * not what gets drawn.
   */
  const [sides, setSides] = useState<ElevSetSide[]>([...ELEVATION_SIDES]);
  const [wantSheets, setWantSheets] = useState(true);
  const [info, setInfo] = useState<ElevSheetInfo>({
    project: "",
    title: "PROPOSED ELEVATIONS",
    drawingNumber: "TM-000-00",
    revision: "P1",
    paper: "A3",
  });

  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [pack, setPack] = useState<DrawingPack | null>(null);
  const [shown, setShown] = useState(0);
  /** A sheet from a past run, shown instead of the current pack. */
  const [previewed, setPreviewed] = useState<{ label: string; svg: string } | null>(null);
  const [zoom, setZoom] = useState(1);

  const [endpoint, setEndpoint] = useState("");
  const [secret, setSecret] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveNote, setSaveNote] = useState("");
  const [runs, setRuns] = useState<StoredRun[]>([]);
  const [runId, setRunId] = useState("");

  useEffect(() => {
    setEndpoint(window.localStorage.getItem(ENDPOINT_KEY) ?? "");
    setSecret(window.localStorage.getItem(SECRET_KEY) ?? "");
    void listRuns().then(setRuns);
    /*
     * Arriving from a job that had nothing to trace.
     *
     * The import page sends `?job=` when the thread carried photos
     * or a link instead of a drawing, so the job is already chosen
     * here and the address already filled in. Read from the URL
     * directly rather than through useSearchParams, which on a
     * static export would need the whole page wrapped in Suspense
     * for one string.
     */
    const fromUrl = new URLSearchParams(window.location.search).get("job");
    if (fromUrl) setJobId(fromUrl);

    /* Left by the import page. Read once and cleared, so a shape
     * traced last week does not quietly attach itself to a job
     * typed in today. */
    try {
      const raw = window.localStorage.getItem("tm.architect.footprint");
      if (raw) {
        window.localStorage.removeItem("tm.architect.footprint");
        const parsed = JSON.parse(raw) as {
          from?: string;
          blocks?: MassBlock[];
          faceOpenings?: HouseElevations["faceOpenings"];
        };
        if (parsed.blocks?.length) {
          setTraced({
            from: parsed.from ?? "an imported plan",
            blocks: parsed.blocks,
            faceOpenings: parsed.faceOpenings,
          });
          setForm("traced");
        }
      }
    } catch {
      /* A corrupt hand-over is not worth failing the page for. */
    }
  }, []);

  const post = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await fetch(endpoint, {
        method: "POST",
        body: JSON.stringify({ ...body, secret }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "The server refused that.");
      return json;
    },
    [endpoint, secret],
  );

  const loadJobs = useCallback(async () => {
    if (!endpoint) return;
    try {
      const json = await post({ action: "jobs" });
      setJobs((json.jobs as Job[]) ?? []);
    } catch (e) {
      setSaveNote(e instanceof Error ? e.message : "Could not load the jobs.");
      setSaveState("error");
    }
  }, [endpoint, post]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  /* Picking a job fills in the address, which is what the title
     block wants and what somebody would otherwise retype. */
  useEffect(() => {
    const job = jobs.find((j) => j.jobId === jobId);
    if (!job) return;
    /*
     * An address, a client, or the job number -- in that order,
     * and never nothing.
     *
     * Sheets were going out with "Untitled site" in the title
     * block because the fill only fired when the job had an
     * address on it, and a job made from a subject line with no
     * postcode in it often has not got one. A drawing number with
     * no project against it is the one field on a title block that
     * has to be right, since it is what the sheet is filed under.
     */
    const name = job.address || job.client || job.jobId;
    if (name) setInfo((v) => ({ ...v, project: name }));
  }, [jobId, jobs]);

  const set = useCallback(
    <K extends keyof HouseElevations>(key: K, value: HouseElevations[K]) => {
      setHouse((h) => ({ ...h, [key]: value }));
    },
    [],
  );

  /*
   * Generate, with the states a person can act on.
   *
   * A full pack is a second or so of arithmetic — long enough to
   * look broken, short enough that a spinner flashes. The yield
   * before the work lets the working state paint, so the button
   * always visibly responds to being pressed.
   */
  const generate = useCallback(async () => {
    setState("working");
    setError("");
    setSaveState("idle");
    setSaveNote("");
    try {
      if (!(house.widthM > 1) || !(house.depthM > 1)) {
        throw new Error("Width and depth both need to be more than a metre.");
      }
      if (!(house.storeys >= 1) || house.storeys > 4) {
        throw new Error("Storeys has to be between 1 and 4.");
      }
      await new Promise((r) => setTimeout(r, 0));

      /*
       * The footprint, where the form is not a plain box.
       *
       * Worked out here rather than held in state so it cannot
       * drift from the width and depth above: those are the main
       * range, and every form is built around them.
       */
      const blocks =
        form === "traced"
          ? traced?.blocks
          : form === "outrigger"
          ? withOutrigger(
              { widthM: house.widthM, depthM: house.depthM, storeys: house.storeys },
              {
                widthM: shape.wingWidthM,
                depthM: shape.wingDepthM,
                storeys: shape.wingStoreys,
                side: shape.side,
              },
            )
          : form === "front-gable"
            ? withFrontGable(
                { widthM: house.widthM, depthM: house.depthM, storeys: house.storeys },
                {
                  widthM: shape.wingWidthM,
                  projectionM: shape.projectionM,
                  offsetM: shape.offsetM,
                  storeys: shape.wingStoreys,
                },
              )
            : form === "side-extension"
              ? withSideExtension(
                  { widthM: house.widthM, depthM: house.depthM, storeys: house.storeys },
                  {
                    widthM: shape.wingWidthM,
                    setBackM: shape.setBackM,
                    depthM: shape.wingDepthM,
                    storeys: shape.wingStoreys,
                    side: shape.side,
                    eavesM: shape.wingEavesM,
                  },
                )
              : undefined;

      /*
       * ── The extension, when the house is not a box ───────────
       *
       * The elevations take the footprint where there is one and
       * the extension special case where there is not, and never
       * both -- otherwise it would be drawn twice. But the floor
       * plans always draw it, so choosing a form while a rear
       * extension was set would have put it on the plans and
       * taken it off the elevations: exactly the disagreement
       * between sheets this work has been about.
       *
       * So where there is a footprint, the extension joins it as
       * another block. Off the back of the main range, which is
       * where a rear extension goes whatever else the house has
       * on it.
       */
      const footprint =
        blocks && extensionDepth > 0
          ? [
              ...blocks,
              {
                id: "rear-extension",
                x0: 0,
                z0: house.depthM,
                x1: house.widthM,
                z1: house.depthM + extensionDepth,
                storeys: 1,
                eavesM: 2.7,
                roof: "flat" as const,
                label: "PROPOSED EXTENSION",
              },
            ]
          : blocks;

      /* Only the sides that were given. A blank is not a zero. */
      const metres = (v: string) => {
        const n = Number(v);
        return v.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : undefined;
      };
      const boundary = {
        frontM: metres(plot.front),
        rearM: metres(plot.rear),
        leftM: metres(plot.left),
        rightM: metres(plot.right),
      };

      const brief: DrawingBrief = {
        type,
        detailLevel: detail,
        boundary: Object.values(boundary).some((v) => v != null)
          ? boundary
          : undefined,
        northDeg: northDeg || undefined,
        house: footprint
          ? {
              ...house,
              blocks: footprint,
              /* Only with the shape they were measured against. A
               * window at 1.2 m along a face is in a different
               * place on a different building. */
              faceOpenings: form === "traced" ? traced?.faceOpenings : undefined,
            }
          : house,
        extension: extensionDepth > 0 ? { depthM: extensionDepth } : undefined,
        info: { ...info, project: info.project.trim() || "Untitled site" },
        only:
          sides.length === ELEVATION_SIDES.length && wantSheets
            ? undefined
            : { elevations: sides, sheets: wantSheets },
      };
      const built = buildDrawingPack(brief);
      setPreviewed(null);
      setPack(built);
      setShown(0);
      setState("done");

      /*
       * Kept with its drawings, not just its description.
       *
       * A list that says a pack was made and cannot produce it
       * is a list of things to regenerate and wonder about.
       */
      const id = `${Date.now()}`;
      const record: StoredRun = {
        id,
        at: new Date().toISOString(),
        project: brief.info.project,
        jobId,
        type,
        detail,
        summary: packSummary(built),
        passed: built.report.passed,
        savedToJob: false,
        params: { ...house, extensionDepth, form, ...shape, ...plot, northDeg, paper: info.paper, revision: info.revision },
        files: built.files.map((f) => ({ name: f.name, kind: f.kind, body: f.body })),
      };
      setRunId(id);
      await saveRun(record);
      setRuns(await listRuns());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not produce the drawings.");
      setState("error");
    }
  }, [type, detail, house, extensionDepth, form, shape, traced, plot, northDeg, info, jobId]);

  const download = useCallback((name: string, body: BlobPart, mime: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: mime }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }, []);

  const mimeFor = (kind: string) =>
    kind === "dxf"
      ? "application/dxf"
      : kind === "svg"
        ? "image/svg+xml"
        : kind === "pdf"
          ? "application/pdf"
          : "text/plain";

  /*
   * PNG is rasterised from the SVG already in hand rather than
   * drawn again, so the image is the drawing by construction.
   */
  const downloadPng = useCallback(
    async (name: string, svg: string) => {
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not rasterise the drawing."));
          img.src = url;
        });
        /*
         * ── Sized from the drawing, not from a guess ─────────
         *
         * The canvas was a fixed 3000 x 2000. A sheet that is
         * not three by two came out stretched, and on a wide
         * one the title block landed on so few pixels that the
         * email address closed up when the letters were only a
         * pixel or two apart. Taking the aspect from the
         * drawing and giving the long edge 4800 pixels puts
         * roughly twice the resolution on the block, which is
         * where the smallest text on the sheet lives.
         */
        const box = /viewBox="([^"]+)"/.exec(svg);
        const aspect = box
          ? Number(box[1].split(" ")[2]) / Number(box[1].split(" ")[3])
          : 1.5;
        const long = 4800;
        const canvas = document.createElement("canvas");
        canvas.width = aspect >= 1 ? long : Math.round(long * aspect);
        canvas.height = aspect >= 1 ? Math.round(long / aspect) : long;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("No canvas available in this browser.");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) download(name, blob, "image/png");
        }, "image/png");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save a PNG.");
        setState("error");
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [download],
  );

  /**
   * Put the whole pack back on the job, in Drive.
   *
   * A set that lives only in a browser tab is one refresh from
   * gone, and the next person to open the job has no way of
   * knowing it was made. The report goes up with the drawings, so
   * the job carries the evidence they passed as well.
   */
  const saveToJob = useCallback(async () => {
    if (!pack || !jobId) return;
    setSaveState("saving");
    setSaveNote("");
    const toBase64 = (text: string) => {
      const bytes = new TextEncoder().encode(text);
      let binary = "";
      for (const b of bytes) binary += String.fromCharCode(b);
      return btoa(binary);
    };
    try {
      for (const f of pack.files) {
        await post({
          action: "job_save",
          id: jobId,
          name: f.name,
          base64: toBase64(f.body),
          mimeType: mimeFor(f.kind),
        });
      }
      setSaveNote(`${pack.files.length} files saved to the job`);
      setSaveState("saved");
      if (runId) {
        await markSaved(runId);
        setRuns(await listRuns());
      }
    } catch (e) {
      setSaveNote(e instanceof Error ? e.message : "Could not save to the job.");
      setSaveState("error");
    }
  }, [pack, jobId, post, runId]);

  /** Everything with a drawing in it, for the preview switcher. */
  const views = useMemo(() => {
    if (!pack) return [] as { label: string; svg: string; base: string }[];
    const out: { label: string; svg: string; base: string }[] = [];
    if (pack.elevations) {
      for (const [side, v] of Object.entries(pack.elevations.sides)) {
        out.push({ label: `${side} elevation`, svg: v.svg, base: `${side}-elevation` });
      }
      out.push({
        label: "Elevations sheet",
        svg: pack.elevations.sheet.svg,
        base: "elevations-sheet",
      });
    }
    if (pack.plans) {
      for (const p of pack.plans.items) {
        out.push({
          label: p.name,
          svg: p.svg,
          base: p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        });
      }
      out.push({
        label: "Floor plans sheet",
        svg: pack.plans.sheet.svg,
        base: "floor-plans-sheet",
      });
    }
    return out;
  }, [pack]);

  const current = views[Math.min(shown, Math.max(0, views.length - 1))];

  const field = (
    label: string,
    key: "widthM" | "depthM" | "storeys" | "storeyHeightM" | "pitchDeg",
    step: number,
    suffix: string,
  ) => (
    <label className="block">
      <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
        {label}
      </span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step={step}
          value={house[key] ?? ""}
          onChange={(e) => set(key, Number(e.target.value))}
          className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
        />
        <span className="text-xs text-on-surface-variant">{suffix}</span>
      </div>
    </label>
  );

  const text = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    placeholder = "",
    wide = false,
  ) => (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
        {label}
      </span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
      />
    </label>
  );

  return (
    <div className="min-h-dvh bg-surface pb-16 text-on-surface">
      <header className="mx-auto max-w-5xl px-4 pt-10 md:px-6">
        {/* As on Outputs: Dashboard meant the submissions list, not
            the index everyone reads that word as. */}
        <Link href="/" className="text-xs font-bold uppercase tracking-widest text-primary">
          ← Home
        </Link>
        <h1 className="font-display mt-3 text-3xl font-black">Drawings</h1>
        <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
          Elevations, floor plans or both, to the practice standard, with the title
          block filled in. Every pack is checked as it is made and the result is shown
          before you download anything.
        </p>
      </header>

      <main className="mx-auto mt-6 max-w-5xl space-y-6 px-4 md:px-6">
        <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
          {/* ── What to draw ─────────────────────────────────── */}
          <p className="font-label mb-2 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Drawing
          </p>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setType(t.id)}
                title={t.note}
                className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest ${
                  type === t.id
                    ? "bg-primary text-on-primary"
                    : "border border-outline-variant/40 text-on-surface-variant"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <p className="font-label mb-2 mt-5 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Detail
          </p>
          <div className="flex flex-wrap gap-2">
            {DETAILS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDetail(d.id)}
                title={d.note}
                className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest ${
                  detail === d.id
                    ? "bg-primary text-on-primary"
                    : "border border-outline-variant/40 text-on-surface-variant"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-on-surface-variant">
            {DETAILS.find((d) => d.id === detail)?.note}
          </p>

          {/* Which drawings come out. The set is always generated
              and checked — the gates about the four agreeing
              cannot run on one view — so this is about what is
              issued, not what is drawn. */}
          {(type === "elevations" || type === "full") && (
            <>
              <p className="font-label mb-2 mt-5 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Elevations to issue
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {ELEVATION_SIDES.map((sd) => {
                  const on = sides.includes(sd);
                  return (
                    <button
                      key={sd}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setSides((prev) =>
                          on ? prev.filter((x) => x !== sd) : [...prev, sd],
                        )
                      }
                      className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest ${
                        on
                          ? "bg-primary text-on-primary"
                          : "border border-outline-variant/40 text-on-surface-variant"
                      }`}
                    >
                      {sd}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSides([...ELEVATION_SIDES])}
                  className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-on-surface-variant"
                >
                  All four
                </button>
                <label className="ml-2 flex items-center gap-2 text-xs text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={wantSheets}
                    onChange={(e) => setWantSheets(e.target.checked)}
                  />
                  Combined sheets
                </label>
              </div>
              {sides.length === 0 && (
                <p className="mt-2 text-xs text-error">
                  Pick at least one elevation, or turn the sheets on.
                </p>
              )}
            </>
          )}

          {/* ── The building ──────────────────────────────────── */}
          <div className="mt-6 grid gap-4 border-t border-outline-variant/20 pt-5 sm:grid-cols-2 lg:grid-cols-3">
            {field("Width across the front", "widthM", 0.1, "m")}
            {field("Depth front to back", "depthM", 0.1, "m")}
            {field("Storeys", "storeys", 1, "")}
            {field("Storey height", "storeyHeightM", 0.05, "m")}
            {field("Roof pitch", "pitchDeg", 1, "°")}
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Roof
              </span>
              <select
                value={house.roof}
                onChange={(e) => set("roof", e.target.value as HouseElevations["roof"])}
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                <option value="gable">Gable</option>
                <option value="hipped">Hipped</option>
                <option value="mono">Mono-pitch</option>
                <option value="flat">Flat</option>
              </select>
            </label>
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Front faces
              </span>
              <select
                value={house.frontFaces}
                onChange={(e) =>
                  set("frontFaces", e.target.value as HouseElevations["frontFaces"])
                }
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                {["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            {/*
              * The form, beside the figures that describe it.
              *
              * Not in a panel of its own: the width and depth above
              * are the main range of whatever this is, and putting
              * the shape somewhere else invites them to be read as
              * belonging to different things.
              */}
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Form
              </span>
              <select
                value={form}
                onChange={(e) => setForm(e.target.value as FormId)}
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                {FORMS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
                {traced && <option value="traced">Traced</option>}
              </select>
              <span className="mt-1 block text-xs text-on-surface-variant">
                {form === "traced"
                  ? `${traced!.blocks.length === 1 ? "One block" : `${traced!.blocks.length} blocks`} from ${traced!.from}` +
                    (traced!.faceOpenings
                      ? ` · ${Object.values(traced!.faceOpenings).reduce((n, v) => n + (v?.length ?? 0), 0)} openings off the plan, at assumed heights`
                      : "")
                  : FORMS.find((f) => f.id === form)!.note}
              </span>
            </label>

            {form !== "box" && form !== "traced" && (
              <>
                <label className="block">
                  <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    {form === "front-gable" ? "Bay width" : "Wing width"}
                  </span>
                  <input
                    type="number"
                    step={0.1}
                    value={shape.wingWidthM}
                    onChange={(e) => setShape((v) => ({ ...v, wingWidthM: Number(e.target.value) }))}
                    className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    {form === "front-gable" ? "Projection" : "Wing depth"}
                  </span>
                  <input
                    type="number"
                    step={0.1}
                    value={form === "front-gable" ? shape.projectionM : shape.wingDepthM}
                    onChange={(e) =>
                      setShape((v) =>
                        form === "front-gable"
                          ? { ...v, projectionM: Number(e.target.value) }
                          : { ...v, wingDepthM: Number(e.target.value) },
                      )
                    }
                    className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Wing storeys
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={3}
                    value={shape.wingStoreys}
                    onChange={(e) => setShape((v) => ({ ...v, wingStoreys: Number(e.target.value) }))}
                    className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                  />
                </label>
                {form === "front-gable" ? (
                  <label className="block">
                    <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      From the west corner
                    </span>
                    <input
                      type="number"
                      step={0.1}
                      value={shape.offsetM}
                      onChange={(e) => setShape((v) => ({ ...v, offsetM: Number(e.target.value) }))}
                      className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      Which flank
                    </span>
                    <select
                      value={shape.side}
                      onChange={(e) =>
                        setShape((v) => ({ ...v, side: e.target.value as "left" | "right" }))
                      }
                      className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
                    >
                      <option value="left">Left (west)</option>
                      <option value="right">Right (east)</option>
                    </select>
                  </label>
                )}
                {form === "side-extension" && (
                  <>
                    <label className="block">
                      <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                        Set back from the front
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        value={shape.setBackM}
                        onChange={(e) => setShape((v) => ({ ...v, setBackM: Number(e.target.value) }))}
                        className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                      />
                    </label>
                    <label className="block">
                      <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                        Its eaves height
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        value={shape.wingEavesM}
                        onChange={(e) => setShape((v) => ({ ...v, wingEavesM: Number(e.target.value) }))}
                        className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                      />
                      {/* Below the main eaves is the whole point: a
                          wing level with the original reads as a
                          wider house, which is what the design
                          guidance exists to prevent. */}
                      <span className="mt-1 block text-xs text-on-surface-variant">
                        Keep it below the main eaves
                      </span>
                    </label>
                  </>
                )}
              </>
            )}

            {/*
              * ── The plot ─────────────────────────────────────
              *
              * Four figures and a bearing, for the block plan.
              * Left blank they stay unknown, and the sheet says
              * the boundary was never surveyed rather than
              * drawing a garden nobody measured -- which is the
              * right default, because the distance from the
              * proposal to the boundary is the first figure an
              * officer looks at and the one most often argued
              * over.
              */}
            {(type === "plans" || type === "full") &&
              (
                [
                  ["front", "To the front boundary"],
                  ["rear", "To the rear boundary"],
                  ["left", "To the left boundary"],
                  ["right", "To the right boundary"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    {label}
                  </span>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    placeholder="not measured"
                    value={plot[key]}
                    onChange={(e) =>
                      setPlot((v) => ({ ...v, [key]: e.target.value }))
                    }
                    className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                  />
                  <span className="mt-1 block text-xs text-on-surface-variant">
                    metres, from the building
                  </span>
                </label>
              ))}
            {(type === "plans" || type === "full") && (
              <label className="block">
                <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                  North, degrees
                </span>
                <input
                  type="number"
                  step={5}
                  min={0}
                  max={359}
                  value={northDeg}
                  onChange={(e) => setNorthDeg(Number(e.target.value))}
                  className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                />
                <span className="mt-1 block text-xs text-on-surface-variant">
                  clockwise from the top of the sheet
                </span>
              </label>
            )}
            {(type === "plans" || type === "full") && (
              <label className="block">
                <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                  Rear extension
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step={0.1}
                    value={extensionDepth}
                    onChange={(e) => setExtensionDepth(Number(e.target.value))}
                    className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                  />
                  <span className="text-xs text-on-surface-variant">m deep</span>
                </div>
                <span className="mt-1 block text-xs text-on-surface-variant">
                  0 for existing only
                </span>
              </label>
            )}
          </div>

          {/* ── The job, and the title block ──────────────────── */}
          <div className="mt-6 grid gap-4 border-t border-outline-variant/20 pt-5 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Project
              </span>
              <select
                value={jobId}
                onChange={(e) => setJobId(e.target.value)}
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                <option value="">Not attached to a job</option>
                {jobs.map((j) => (
                  <option key={j.jobId} value={j.jobId}>
                    {j.address || j.client || j.jobId}
                  </option>
                ))}
              </select>
              {!endpoint && (
                <span className="mt-1 block text-xs text-on-surface-variant">
                  Set the Apps Script endpoint on the dashboard to list jobs.
                </span>
              )}
            </label>
            {text(
              "Project or site address",
              info.project,
              (v) => setInfo((s) => ({ ...s, project: v })),
              "14 Alma Terrace, Farnham GU9 7QR",
              true,
            )}
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Sheet title
              </span>
              <select
                value={info.title}
                onChange={(e) => setInfo((v) => ({ ...v, title: e.target.value }))}
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                <option>PROPOSED ELEVATIONS</option>
                <option>EXISTING ELEVATIONS</option>
                <option>PROPOSED FLOOR PLANS</option>
                <option>EXISTING FLOOR PLANS</option>
              </select>
            </label>
            {text("Drawing number", info.drawingNumber ?? "", (v) =>
              setInfo((s) => ({ ...s, drawingNumber: v })),
            )}
            {text("Revision", info.revision ?? "", (v) =>
              setInfo((s) => ({ ...s, revision: v })),
            )}
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Sheet size
              </span>
              <select
                value={info.paper}
                onChange={(e) =>
                  setInfo((v) => ({ ...v, paper: e.target.value as ElevSheetInfo["paper"] }))
                }
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                <option value="A3">1:100 @ A3</option>
                <option value="A2">1:100 @ A2</option>
                <option value="A1">1:100 @ A1</option>
              </select>
            </label>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={generate}
              disabled={state === "working"}
              className="rounded-full bg-primary px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-on-primary disabled:opacity-60"
            >
              {state === "working" ? "Drawing…" : "Generate"}
            </button>
            {state === "done" && pack && (
              <span className="text-xs font-bold uppercase tracking-widest text-primary">
                {packSummary(pack)}
              </span>
            )}
            {state === "error" && (
              <span role="alert" className="text-xs font-bold text-error">
                {error}
              </span>
            )}
          </div>
        </section>

        {/* ── What the checks found ──────────────────────────── */}
        {pack && (
          <section
            className={`rounded-xl border p-5 ${
              pack.report.passed
                ? "border-outline-variant/30 bg-surface-container-low"
                : "border-error/50 bg-error-container/20"
            }`}
          >
            <p className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              Checks
            </p>
            <p className="mt-1 text-sm font-bold">
              {pack.report.passed
                ? `All ${pack.report.results.length} checks passed — ready to issue`
                : `${pack.report.failures.length} of ${pack.report.results.length} checks failed — do not issue`}
            </p>
            <ul className="mt-3 space-y-1 text-xs">
              {pack.report.results.map((r) => (
                <li key={r.id} className={r.passed ? "text-on-surface-variant" : "text-error"}>
                  <span className="font-bold">{r.passed ? "PASS" : "FAIL"}</span> {r.title}
                  {r.problems.map((p) => (
                    <span key={p} className="mt-0.5 block pl-10 text-error">
                      {p}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        )}

        {previewed && (
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold">{previewed.label} — from an earlier run</p>
              <button
                type="button"
                onClick={() => setPreviewed(null)}
                className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
              >
                Close
              </button>
            </div>
            <div className="mt-4 overflow-auto rounded-lg border border-outline-variant/20 bg-white">
              <div dangerouslySetInnerHTML={{ __html: previewed.svg }} />
            </div>
          </section>
        )}

        {/* ── Preview and downloads ──────────────────────────── */}
        {pack && current && (
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Drawing">
                {views.map((v, i) => (
                  <button
                    key={v.base}
                    type="button"
                    role="tab"
                    aria-selected={i === shown}
                    onClick={() => setShown(i)}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest ${
                      i === shown
                        ? "bg-primary text-on-primary"
                        : "border border-outline-variant/40 text-on-surface-variant"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                <label htmlFor="zoom">Zoom</label>
                <input
                  id="zoom"
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
                <span className="tabular-nums">{zoom.toFixed(2)}×</span>
              </div>
            </div>

            {/*
             * ── Fit first, zoom second ──────────────────────────
             *
             * The preview scaled its *container* and left the SVG at
             * whatever size it was written, so a sheet ran off the
             * right of the panel and down past the bottom of the
             * screen, and the zoom control -- whose floor was 0.5 --
             * could not pull it back. You cannot check a drawing you
             * can only see a corner of.
             *
             * So the drawing is told to fill the width it is given
             * and keep its proportions, the panel is capped at
             * something that fits on a screen alongside the
             * controls, and zoom now means what it says: 1 is the
             * whole sheet, above that is a closer look with
             * scrollbars, and it goes down to a quarter for a wide
             * four-view sheet.
             */}
            <div
              className="tm-drawing mt-4 overflow-auto rounded-lg border border-outline-variant/20 bg-white"
              style={{ maxHeight: "72vh" }}
            >
              {/*
               * Fitting the width alone still left a tall sheet
               * running past the bottom of the panel, so 1x meant
               * "the whole width" and you scrolled for the rest.
               * The box is given a height as well as a width, and
               * the SVG's own preserveAspectRatio does the fitting
               * -- so 1x is the whole drawing, on one screen, and
               * zooming grows both dimensions together.
               */}
              <div
                style={{ width: `${zoom * 100}%`, height: `${zoom * 68}vh` }}
                dangerouslySetInnerHTML={{ __html: current.svg }}
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const f = pack.files.find((x) => x.name === `${current.base}.svg`);
                  if (f) download(f.name, f.body, "image/svg+xml");
                }}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                This view — SVG
              </button>
              <button
                type="button"
                onClick={() => {
                  const f = pack.files.find((x) => x.name === `${current.base}.dxf`);
                  if (f) download(f.name, f.body, "application/dxf");
                }}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                This view — DXF
              </button>
              <button
                type="button"
                onClick={() => downloadPng(`${current.base}.png`, current.svg)}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                This view — PNG
              </button>
              <button
                type="button"
                onClick={() => {
                  for (const f of pack.files) download(f.name, f.body, mimeFor(f.kind));
                }}
                className="rounded-full bg-primary px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-primary"
              >
                Everything ({pack.files.length} files)
              </button>
              <button
                type="button"
                onClick={() => {
                  const f = pack.files.find((x) => x.kind === "txt");
                  if (f) download(f.name, f.body, "text/plain");
                }}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                Check report
              </button>
              {jobId && (
                <button
                  type="button"
                  onClick={saveToJob}
                  disabled={saveState === "saving"}
                  className="rounded-full border border-primary px-5 py-2 text-xs font-bold uppercase tracking-widest text-primary disabled:opacity-60"
                >
                  {saveState === "saving" ? "Saving…" : "Save to the job"}
                </button>
              )}
            </div>
            {saveNote && (
              <p
                className={`mt-3 text-xs font-bold ${
                  saveState === "error" ? "text-error" : "text-primary"
                }`}
                role={saveState === "error" ? "alert" : undefined}
              >
                {saveNote}
              </p>
            )}
          </section>
        )}

        {/* ── What has been run before ───────────────────────── */}
        {runs.length > 0 && (
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
            <p className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              Recent runs on this device
            </p>
            <ul className="mt-3 space-y-2 text-xs">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="tabular-nums text-on-surface-variant">
                    {new Date(r.at).toLocaleString()}
                  </span>
                  <span className="font-bold">{r.project}</span>
                  <span className="text-on-surface-variant">
                    {r.type} · {r.detail}
                  </span>
                  <span className={r.passed ? "text-primary" : "text-error"}>{r.summary}</span>
                  {r.savedToJob && <span className="text-primary">in Drive</span>}
                  {/* The drawings themselves are kept, so a past
                      run can be handed over without being made
                      again and wondered about. */}
                  <button
                    type="button"
                    onClick={() => {
                      for (const f of r.files) download(f.name, f.body, mimeFor(f.kind));
                    }}
                    className="rounded-full border border-outline-variant/40 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest"
                  >
                    Download {r.files.length}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sheet =
                        r.files.find((f) => /sheet\.svg$/.test(f.name)) ??
                        r.files.find((f) => f.kind === "svg");
                      if (sheet) {
                        setPack(null);
                        setPreviewed({ label: r.project, svg: sheet.body });
                      }
                    }}
                    className="rounded-full border border-outline-variant/40 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest"
                  >
                    View
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-on-surface-variant">
              Kept on this machine, ten runs deep. The copy saved to a job lives in
              Drive and is the one the next person will find.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
