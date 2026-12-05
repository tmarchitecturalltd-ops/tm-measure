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
import { useCallback, useMemo, useState } from "react";
import {
  ELEVATION_SIDES,
  elevationSet,
  dxfToSvg,
  type ElevSetSide,
  type HouseElevations,
} from "@tm-designs/measure-core";

type Generated = Record<ElevSetSide, { dxf: string; svg: string }>;

const LABEL: Record<ElevSetSide, string> = {
  front: "Front",
  rear: "Rear",
  left: "Left side",
  right: "Right side",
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
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [out, setOut] = useState<Generated | null>(null);
  const [side, setSide] = useState<ElevSetSide>("front");
  const [zoom, setZoom] = useState(1);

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
      const built = elevationSet(house);
      const next = {} as Generated;
      for (const s of ELEVATION_SIDES) {
        next[s] = {
          dxf: built[s].dxf,
          svg: dxfToSvg(built[s].dxf, {
            width: 1400,
            height: 900,
            theme: "paper",
          }),
        };
      }
      setOut(next);
      setState("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not draw the elevations.");
      setState("error");
    }
  }, [house]);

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

        {out && (
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
            {/* Side switcher. The four are always generated together,
                so switching is instant and nothing reloads. */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Elevation">
                {ELEVATION_SIDES.map((s) => (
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
                className="rounded-full bg-primary px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-primary"
              >
                All four as DXF
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
