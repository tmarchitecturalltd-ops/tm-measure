"use client";

/**
 * app/architect/elevations/page.tsx
 *
 * Four elevations of a house, from four numbers.
 *
 * ── Why this is its own page ──────────────────────────────────────
 *
 * Elevations were only ever produced as part of a sheet: either the
 * importer's, off a client's PDF, or the proposal tool's. Both are
 * the right place when there is a job to attach them to, and both
 * are the wrong place when somebody wants to see what a 8.4 by 6.2
 * two-storey would look like before anyone has sent anything. That
 * came up often enough to be worth a page.
 *
 * ── Everything happens here ───────────────────────────────────────
 *
 * The geometry is built in the browser, so there is no endpoint to
 * configure, nothing to upload and nothing to wait for but the
 * drawing itself. Generating is still an explicit action with its
 * own states, because silently redrawing on every keystroke makes
 * it impossible to tell a slow draw from a broken one.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ELEVATION_SIDES,
  buildElevationPack,
  reportLines,
  type CheckReport,
  type ElevationStyle,
  type ElevSetSide,
  type ElevSheetInfo,
  type HouseElevations,
} from "@tm-designs/measure-core";

const ENDPOINT_KEY = "tm.architect.endpoint";
const SECRET_KEY = "tm.architect.secret";

/** A job as the Apps Script endpoint returns it. */
type Job = {
  jobId: string;
  client: string;
  address: string;
  status: string;
};

type Generated = Record<ElevSetSide, { dxf: string; svg: string }> & {
  /** All four on one sheet, with the title block. */
  sheet: { dxf: string; svg: string };
  report: CheckReport;
};

type ViewKey = ElevSetSide | "sheet";

/* The sheet is last, because it is the thing you check once the
   four views are right rather than the one you start from. */
const VIEWS: ViewKey[] = [...ELEVATION_SIDES, "sheet"];

const LABEL: Record<ViewKey, string> = {
  front: "Front",
  rear: "Rear",
  left: "Left side",
  right: "Right side",
  sheet: "All four (sheet)",
};

export default function ElevationsPage() {
  const [house, setHouse] = useState<HouseElevations>({
    widthM: 8.4,
    depthM: 6.2,
    storeys: 2,
    storeyHeightM: 2.5,
    pitchDeg: 35,
    roof: "gable",
    frontFaces: "S",
  });
  const [info, setInfo] = useState<ElevSheetInfo>({
    project: "",
    title: "PROPOSED ELEVATIONS",
    drawingNumber: "TM-000-EL-01",
    revision: "P1",
    paper: "A3",
  });
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [out, setOut] = useState<Generated | null>(null);
  const [side, setSide] = useState<ViewKey>("front");
  const [zoom, setZoom] = useState(1);

  /*
   * Which views to produce.
   *
   * All four is the normal case and the default; a single side is
   * for when one face has been redrawn and only that one needs
   * reissuing. Either way the whole set is generated, because the
   * four have to agree with each other and checking that is most
   * of what the gates do — the choice decides what is offered to
   * download, not what gets drawn.
   */
  const [wanted, setWanted] = useState<"all" | ElevSetSide>("all");

  /*
   * The drawing style, and plain is the default.
   *
   * Plain is what these drawings look like when they leave the
   * office: the building, a scale bar and a title. The annotated
   * version — levels, dimension chains, material callouts — is
   * the one to ask for when somebody has to build from it.
   */
  const [style, setStyle] = useState<ElevationStyle>("plain");

  /*
   * The job this set belongs to, so the drawings can go back to it.
   *
   * Elevations generated against a project are worth keeping with
   * the project; ones typed in to see what a size looks like are
   * not. The picker is optional for that reason.
   */
  const [endpoint, setEndpoint] = useState("");
  const [secret, setSecret] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveNote, setSaveNote] = useState("");

  useEffect(() => {
    setEndpoint(window.localStorage.getItem(ENDPOINT_KEY) ?? "");
    setSecret(window.localStorage.getItem(SECRET_KEY) ?? "");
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
    if (job?.address) setInfo((v) => ({ ...v, project: job.address }));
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
   * Drawing four elevations is a few hundred milliseconds of
   * arithmetic, which is long enough to look broken and short
   * enough that a spinner flashes. The yield before the work lets
   * the "working" state paint, so the button always visibly
   * responds to being pressed.
   */
  const generate = useCallback(async () => {
    setState("working");
    setError("");
    try {
      if (!(house.widthM > 1) || !(house.depthM > 1)) {
        throw new Error("Width and depth both need to be more than a metre.");
      }
      if (!(house.storeys >= 1) || house.storeys > 4) {
        throw new Error("Storeys has to be between 1 and 4.");
      }
      await new Promise((r) => setTimeout(r, 0));

      /*
       * One call builds the views, the sheet and the report.
       *
       * The batch command calls the same thing, so a drawing
       * downloaded here and one produced by a scheduled run are
       * the same file, checked the same way.
       */
      const pack = buildElevationPack(
        house,
        { ...info, project: info.project.trim() || "Untitled site" },
        { style },
      );
      const next = {} as Generated;
      for (const s of ELEVATION_SIDES) {
        next[s] = { dxf: pack.sides[s].dxf, svg: pack.sides[s].svg };
      }
      next.sheet = pack.sheet;
      next.report = pack.report;
      setOut(next);
      setState("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not draw the elevations.");
      setState("error");
    }
  }, [house, info, style]);

  const download = useCallback(
    (name: string, body: BlobPart, type: string) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([body], { type }));
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    },
    [],
  );

  /*
   * PNG is rendered from the SVG we already have.
   *
   * Drawing it a second time on a canvas would be a second
   * implementation to keep in step; rasterising the SVG means the
   * image is the drawing by construction.
   */
  const downloadPng = useCallback(async () => {
    if (!out) return;
    const svg = out[side].svg;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not rasterise the drawing."));
        img.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = 2800;
      canvas.height = 1800;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No canvas available in this browser.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) download(`${side}-elevation.png`, blob, "image/png");
      }, "image/png");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save a PNG.");
      setState("error");
    } finally {
      URL.revokeObjectURL(url);
    }
  }, [out, side, download]);

  /**
   * Put the drawings back on the job, in Drive.
   *
   * A set that lives only in a browser tab is one refresh from
   * gone, and the next person to open the job has no way of
   * knowing it was ever made. What goes up is the sheet, the
   * views the person asked for, and the check report, so the job
   * carries the evidence the drawings passed as well as the
   * drawings.
   */
  const saveToJob = useCallback(async () => {
    if (!out || !jobId) return;
    setSaveState("saving");
    setSaveNote("");
    const toBase64 = (text: string) => {
      const bytes = new TextEncoder().encode(text);
      let binary = "";
      for (const b of bytes) binary += String.fromCharCode(b);
      return btoa(binary);
    };
    try {
      const files: { name: string; body: string; mime: string }[] = [
        { name: "elevations-sheet.dxf", body: out.sheet.dxf, mime: "application/dxf" },
        { name: "elevations-sheet.svg", body: out.sheet.svg, mime: "image/svg+xml" },
      ];
      for (const s of wanted === "all" ? ELEVATION_SIDES : [wanted]) {
        files.push({ name: `${s}-elevation.dxf`, body: out[s].dxf, mime: "application/dxf" });
      }
      files.push({
        name: "elevation-checks.txt",
        body: reportLines(out.report).join("\n"),
        mime: "text/plain",
      });

      for (const f of files) {
        await post({
          action: "job_save",
          id: jobId,
          name: f.name,
          base64: toBase64(f.body),
          mimeType: f.mime,
        });
      }
      setSaveNote(`${files.length} files saved to the job`);
      setSaveState("saved");
    } catch (e) {
      setSaveNote(e instanceof Error ? e.message : "Could not save to the job.");
      setSaveState("error");
    }
  }, [out, jobId, wanted, post]);

  const downloadAllDxf = useCallback(() => {
    if (!out) return;
    for (const s of ELEVATION_SIDES) {
      download(`${s}-elevation.dxf`, out[s].dxf, "application/dxf");
    }
  }, [out, download]);

  const preview = useMemo(() => (out ? out[side].svg : ""), [out, side]);

  const num = (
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

  return (
    <div className="min-h-dvh bg-surface pb-16 text-on-surface">
      <header className="mx-auto max-w-5xl px-4 pt-10 md:px-6">
        <Link href="/architect" className="text-xs font-bold uppercase tracking-widest text-primary">
          ← Dashboard
        </Link>
        <h1 className="font-display mt-3 text-3xl font-black">Elevations</h1>
        <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
          Front, rear and both sides to the practice&apos;s standard — levels, dimension
          chains, materials and rainwater goods — at 1:100 on A3. Download the DXF and
          adjust it in CAD.
        </p>
      </header>

      <main className="mx-auto mt-6 max-w-5xl space-y-6 px-4 md:px-6">
        <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {num("Width across the front", "widthM", 0.1, "m")}
            {num("Depth front to back", "depthM", 0.1, "m")}
            {num("Storeys", "storeys", 1, "")}
            {num("Storey height", "storeyHeightM", 0.05, "m")}
            {num("Roof pitch", "pitchDeg", 1, "°")}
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
          </div>

          {/* The job, and which views are wanted. Both optional:
              a set typed in to see what a size looks like has no
              project behind it and wants all four. */}
          <div className="mt-6 grid gap-4 border-t border-outline-variant/20 pt-5 sm:grid-cols-2">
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
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Drawing style
              </span>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as ElevationStyle)}
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                <option value="plain">Plain — house style</option>
                <option value="annotated">Annotated — levels and dimensions</option>
              </select>
            </label>
            <label className="block">
              <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Views to issue
              </span>
              <select
                value={wanted}
                onChange={(e) => setWanted(e.target.value as "all" | ElevSetSide)}
                className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
              >
                <option value="all">All four elevations</option>
                {ELEVATION_SIDES.map((s) => (
                  <option key={s} value={s}>
                    {LABEL[s]} only
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* What goes in the title block. Only on the combined
              sheet, because a single view is for working on and
              the sheet is the thing that gets issued. */}
          <div className="mt-6 border-t border-outline-variant/20 pt-5">
            <p className="font-label mb-3 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              Title block
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block sm:col-span-2">
                <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                  Project or site address
                </span>
                <input
                  value={info.project}
                  onChange={(e) => setInfo((v) => ({ ...v, project: e.target.value }))}
                  placeholder="14 Alma Terrace, Farnham GU9 7QR"
                  className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
                />
              </label>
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
                </select>
              </label>
              <label className="block">
                <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                  Drawing number
                </span>
                <input
                  value={info.drawingNumber ?? ""}
                  onChange={(e) =>
                    setInfo((v) => ({ ...v, drawingNumber: e.target.value }))
                  }
                  className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
                />
              </label>
              <label className="block">
                <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                  Revision
                </span>
                <input
                  value={info.revision ?? ""}
                  onChange={(e) => setInfo((v) => ({ ...v, revision: e.target.value }))}
                  className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
                />
              </label>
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
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={generate}
              disabled={state === "working"}
              className="rounded-full bg-primary px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-on-primary disabled:opacity-60"
            >
              {state === "working" ? "Drawing…" : "Generate all four elevations"}
            </button>
            {state === "done" && (
              <span className="text-xs font-bold uppercase tracking-widest text-primary">
                Four elevations ready
              </span>
            )}
            {state === "error" && (
              <span role="alert" className="text-xs font-bold text-error">
                {error}
              </span>
            )}
          </div>
        </section>

        {/* ── What the checks found ──────────────────────────────
            These drawings are issued without anyone reviewing
            them first, so the gates run on every pack and what
            they find is put in front of the person about to
            download it, passing or not. */}
        {out && (
          <section
            className={`rounded-xl border p-5 ${
              out.report.passed
                ? "border-outline-variant/30 bg-surface-container-low"
                : "border-error/50 bg-error-container/20"
            }`}
          >
            <p className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              Checks
            </p>
            <p className="mt-1 text-sm font-bold">
              {out.report.passed
                ? `All ${out.report.results.length} checks passed — ready to issue`
                : `${out.report.failures.length} of ${out.report.results.length} checks failed — do not issue`}
            </p>
            <ul className="mt-3 space-y-1 text-xs">
              {out.report.results.map((r) => (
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

        {out && (
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
            {/* Side switcher. The four are always generated together,
                so switching is instant and nothing reloads. */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Elevation">
                {VIEWS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="tab"
                    aria-selected={side === s}
                    onClick={() => setSide(s)}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest ${
                      side === s
                        ? "bg-primary text-on-primary"
                        : "border border-outline-variant/40 text-on-surface-variant"
                    }`}
                  >
                    {LABEL[s]}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                <label htmlFor="zoom">Zoom</label>
                <input
                  id="zoom"
                  type="range"
                  min={0.5}
                  max={4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
                <span className="tabular-nums">{zoom.toFixed(2)}×</span>
              </div>
            </div>

            {/* Zoom scrolls rather than scaling the page, so the
                drawing can be inspected without the controls moving. */}
            <div className="mt-4 overflow-auto rounded-lg border border-outline-variant/20 bg-white">
              <div
                style={{ width: `${zoom * 100}%` }}
                dangerouslySetInnerHTML={{ __html: preview }}
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => download(`${side}-elevation.svg`, out[side].svg, "image/svg+xml")}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                Download SVG
              </button>
              <button
                type="button"
                onClick={() => download(`${side}-elevation.dxf`, out[side].dxf, "application/dxf")}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                Download DXF
              </button>
              <button
                type="button"
                onClick={downloadPng}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                Download PNG
              </button>
              <button
                type="button"
                onClick={downloadAllDxf}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
              >
                Four separate DXFs
              </button>
              {/* The issue drawing: four views, a border and the
                  title block, as one file. */}
              <button
                type="button"
                onClick={() =>
                  download("elevations-sheet.dxf", out.sheet.dxf, "application/dxf")
                }
                className="rounded-full bg-primary px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-primary"
              >
                Sheet as DXF
              </button>
              <button
                type="button"
                onClick={() =>
                  download("elevations-sheet.svg", out.sheet.svg, "image/svg+xml")
                }
                className="rounded-full bg-primary px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-primary"
              >
                Sheet as SVG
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
            <div className="hidden">
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
