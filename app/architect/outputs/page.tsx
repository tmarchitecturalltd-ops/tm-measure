"use client";

/**
 * app/architect/outputs/page.tsx
 *
 * Packs that made themselves, and what became of them.
 *
 * ── What this page is ─────────────────────────────────────────────
 *
 * Two things arrive without anyone asking: an email somebody has
 * labelled for drawing, and a submission from the app. Both should
 * end in a pack, and until now both ended in a job sitting in a
 * list waiting for a person to open the drawings page and retype
 * what the client had already written.
 *
 * This watches for both, turns each into a brief, draws it, checks
 * it, and puts the result here with its DXFs and a PDF.
 *
 * ── What it is honest about ───────────────────────────────────────
 *
 * The drawing happens in this browser tab. There is no server in
 * this product to run it on — the Apps Script endpoint stores
 * files and reads Gmail, it does not draw — so a trigger is acted
 * on when somebody has this page open, and the page says so rather
 * than implying a robot is watching overnight.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  TriggerQueue,
  buildDrawingPack,
  packSummary,
  reportLines,
  triggerFromEmail,
  triggerFromSubmission,
  type AppSubmission,
  type EmailJob,
  type Trigger,
} from "@tm-designs/measure-core";
import { listRuns, saveRun, type StoredRun } from "@/lib/runStore";

const ENDPOINT_KEY = "tm.architect.endpoint";
const SECRET_KEY = "tm.architect.secret";

type Status = "queued" | "generating" | "ready" | "failed";

type PackRow = {
  id: string;
  jobId: string;
  label: string;
  source: Trigger["source"];
  at: string;
  status: Status;
  detail?: string;
  revision?: string;
  number?: string;
  summary?: string;
  reason?: string;
  assumptions: string[];
  run?: StoredRun;
};

const SOURCE_LABEL: Record<Trigger["source"], string> = {
  email: "Tagged email",
  app: "App submission",
  manual: "Made by hand",
};

export default function OutputsPage() {
  const [endpoint, setEndpoint] = useState("");
  const [secret, setSecret] = useState("");
  const [watching, setWatching] = useState(false);
  const [rows, setRows] = useState<PackRow[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  /*
   * One queue for the life of the page, because the point of it
   * is remembering what has already been drawn.
   */
  const queue = useRef(new TriggerQueue());

  useEffect(() => {
    setEndpoint(window.localStorage.getItem(ENDPOINT_KEY) ?? "");
    setSecret(window.localStorage.getItem(SECRET_KEY) ?? "");
    void listRuns().then((runs) => {
      setRows((prev) => {
        const have = new Set(prev.map((r) => r.id));
        const past: PackRow[] = runs
          .filter((r) => !have.has(r.id))
          .map((r) => ({
            id: r.id,
            jobId: r.jobId,
            label: r.project,
            source: (r.params?.source as Trigger["source"]) ?? "manual",
            at: r.at,
            status: r.passed ? "ready" : "failed",
            detail: r.detail,
            summary: r.summary,
            reason: r.passed ? undefined : r.summary,
            assumptions: (r.params?.assumptions as string[]) ?? [],
            run: r,
          }));
        return [...prev, ...past];
      });
    });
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

  const update = useCallback((id: string, patch: Partial<PackRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  /**
   * Draw one trigger, and keep what came of it.
   *
   * The row goes up before the work starts, so a job that takes
   * a second does not look like nothing happening, and a job
   * that throws leaves a row saying why rather than vanishing.
   */
  const runTrigger = useCallback(
    async (t: Trigger) => {
      setRows((prev) => [
        {
          id: t.id,
          jobId: t.jobId,
          label: t.label,
          source: t.source,
          at: t.at,
          status: "queued",
          detail: t.brief.detailLevel,
          revision: t.brief.info.revision,
          number: t.brief.info.drawingNumber,
          assumptions: t.assumptions,
        },
        ...prev.filter((r) => r.id !== t.id),
      ]);
      update(t.id, { status: "generating" });
      // Let the row paint before the arithmetic blocks the thread.
      await new Promise((r) => setTimeout(r, 0));

      try {
        const pack = buildDrawingPack(t.brief);
        const run: StoredRun = {
          id: t.id,
          at: new Date().toISOString(),
          project: t.brief.info.project,
          jobId: t.jobId,
          type: t.brief.type,
          detail: t.brief.detailLevel ?? "plain",
          summary: packSummary(pack),
          passed: pack.report.passed,
          savedToJob: false,
          params: { source: t.source, assumptions: t.assumptions, ...t.brief.house },
          files: pack.files.map((f) => ({ name: f.name, kind: f.kind, body: f.body })),
        };
        await saveRun(run);
        update(t.id, {
          status: pack.report.passed ? "ready" : "failed",
          summary: packSummary(pack),
          reason: pack.report.passed
            ? undefined
            : pack.report.failures
                .map((f) => `${f.title}: ${f.problems[0] ?? ""}`)
                .join("; "),
          run,
        });
      } catch (e) {
        update(t.id, {
          status: "failed",
          reason: e instanceof Error ? e.message : "Generation threw.",
        });
      }
    },
    [update],
  );

  /** Look for anything new and draw it. */
  const sweep = useCallback(async () => {
    if (!endpoint || busy) return;
    setBusy(true);
    setNote("");
    try {
      // Pull anything labelled since the last trigger run first.
      await post({ action: "ingest" }).catch(() => undefined);
      const json = await post({ action: "jobs" });
      const jobs = (json.jobs as EmailJob[]) ?? [];
      const subs = (json.submissions as AppSubmission[]) ?? [];

      const triggers = [
        ...jobs.map((j) => triggerFromEmail(j)),
        ...subs.map((s) => triggerFromSubmission(s)),
      ];
      const fresh = triggers.filter((t) => !queue.current.isDuplicate(t));
      if (!fresh.length) setNote("Nothing new since the last look.");

      for (const t of triggers) {
        void queue.current.submit(t, runTrigger);
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Could not reach the endpoint.");
    } finally {
      setBusy(false);
    }
  }, [endpoint, busy, post, runTrigger]);

  /*
   * While the page is open, look every two minutes. It is not a
   * scheduler and does not pretend to be one — the heading says
   * as much — but it means a job labelled during the morning is
   * drawn before anybody asks for it.
   */
  useEffect(() => {
    if (!watching) return;
    void sweep();
    const timer = setInterval(() => void sweep(), 120000);
    return () => clearInterval(timer);
  }, [watching, sweep]);

  const download = useCallback((name: string, body: string, mime: string) => {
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

  const [preview, setPreview] = useState<{ label: string; svg: string } | null>(null);

  const ordered = useMemo(
    () => [...rows].sort((a, b) => b.at.localeCompare(a.at)),
    [rows],
  );

  const tone: Record<Status, string> = {
    queued: "text-on-surface-variant",
    generating: "text-on-surface-variant",
    ready: "text-primary",
    failed: "text-error",
  };

  return (
    <div className="min-h-dvh bg-surface pb-16 text-on-surface">
      <header className="mx-auto max-w-5xl px-4 pt-10 md:px-6">
        <Link href="/architect" className="text-xs font-bold uppercase tracking-widest text-primary">
          ← Dashboard
        </Link>
        <h1 className="font-display mt-3 text-3xl font-black">Output</h1>
        <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
          Packs made from labelled emails and app submissions, with their DXFs and a
          print-ready PDF. The drawing happens in this tab, so a trigger is picked up
          while this page is open rather than overnight.
        </p>
      </header>

      <main className="mx-auto mt-6 max-w-5xl space-y-6 px-4 md:px-6">
        <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setWatching((w) => !w)}
              disabled={!endpoint}
              className={`rounded-full px-5 py-2 text-xs font-bold uppercase tracking-widest disabled:opacity-60 ${
                watching
                  ? "bg-primary text-on-primary"
                  : "border border-outline-variant/40 text-on-surface"
              }`}
            >
              {watching ? "Watching" : "Start watching"}
            </button>
            <button
              type="button"
              onClick={() => void sweep()}
              disabled={!endpoint || busy}
              className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest disabled:opacity-60"
            >
              {busy ? "Looking…" : "Look now"}
            </button>
            <Link
              href="/architect/elevations"
              className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-surface-variant"
            >
              Draw one by hand
            </Link>
            {note && <span className="text-xs text-on-surface-variant">{note}</span>}
          </div>
          {!endpoint && (
            <p className="mt-3 text-xs text-on-surface-variant">
              Set the Apps Script endpoint on the dashboard before watching.
            </p>
          )}
        </section>

        {ordered.length === 0 ? (
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-8 text-center text-sm text-on-surface-variant">
            Nothing yet. Label an email <code>TM/job</code> or submit measurements from
            the app, then press Look now.
          </section>
        ) : (
          <section className="space-y-3">
            {ordered.map((r) => (
              <article
                key={r.id}
                className={`rounded-xl border p-5 ${
                  r.status === "failed"
                    ? "border-error/50 bg-error-container/20"
                    : "border-outline-variant/30 bg-surface-container-low"
                }`}
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="rounded-full border border-outline-variant/40 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    {SOURCE_LABEL[r.source]}
                  </span>
                  <span className="text-sm font-bold">{r.label}</span>
                  <span className={`text-xs font-bold uppercase tracking-widest ${tone[r.status]}`}>
                    {r.status === "generating"
                      ? "Generating…"
                      : r.status === "queued"
                        ? "Queued"
                        : r.status === "ready"
                          ? "Ready"
                          : "Failed"}
                  </span>
                  <span className="tabular-nums text-xs text-on-surface-variant">
                    {new Date(r.at).toLocaleString()}
                  </span>
                  {r.number && (
                    <span className="text-xs text-on-surface-variant">
                      {r.number} rev {r.revision} · {r.detail}
                    </span>
                  )}
                </div>

                {r.summary && (
                  <p className="mt-2 text-xs text-on-surface-variant">{r.summary}</p>
                )}
                {r.reason && (
                  <p className="mt-2 text-xs font-bold text-error" role="alert">
                    {r.reason}
                  </p>
                )}

                {/* What had to be assumed, because a pack drawn
                    from a sentence is only as good as the
                    sentence and nobody should have to guess
                    which numbers were real. */}
                {r.assumptions.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs text-on-surface-variant">
                    {r.assumptions.map((a) => (
                      <li key={a}>· {a}</li>
                    ))}
                  </ul>
                )}

                {r.run && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        for (const f of r.run!.files.filter((f) => f.kind === "dxf")) {
                          download(f.name, f.body, mimeFor(f.kind));
                        }
                      }}
                      className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
                    >
                      Download DXF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const pdf = r.run!.files.find((f) => f.kind === "pdf");
                        if (pdf) download(pdf.name, pdf.body, "application/pdf");
                      }}
                      disabled={!r.run.files.some((f) => f.kind === "pdf")}
                      className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest disabled:opacity-50"
                    >
                      Download PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        for (const f of r.run!.files) download(f.name, f.body, mimeFor(f.kind));
                      }}
                      className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-on-primary"
                    >
                      Download pack ({r.run.files.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const sheet =
                          r.run!.files.find((f) => /sheet\.svg$/.test(f.name)) ??
                          r.run!.files.find((f) => f.kind === "svg");
                        if (sheet) setPreview({ label: r.label, svg: sheet.body });
                      }}
                      className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
                    >
                      Preview
                    </button>
                  </div>
                )}
              </article>
            ))}
          </section>
        )}

        {preview && (
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold">{preview.label}</p>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
              >
                Close
              </button>
            </div>
            <div className="mt-4 overflow-auto rounded-lg border border-outline-variant/20 bg-white">
              <div dangerouslySetInnerHTML={{ __html: preview.svg }} />
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
