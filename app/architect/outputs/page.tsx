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
  currentValues,
  dxfToSvg,
  packSummary,
  packZip,
  PRIOR_CUSTOMERS,
  assumedFields,
  priorCustomerTrigger,
  triggerFromEmail,
  triggerFromSubmission,
  withOverrides,
  type AppSubmission,
  type EmailJob,
  type Overrides,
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
  /** Kept so the card can re-run it with corrections. */
  trigger?: Trigger;
  uploaded?: boolean;
  /** Set on a replay: what the fixture is for, and any drift. */
  fixtureNote?: string;
  drift?: string[];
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
  const [lastChecked, setLastChecked] = useState<string>("");
  const [queueDepth, setQueueDepth] = useState(0);
  const [editing, setEditing] = useState<string>("");
  const [autoSync, setAutoSync] = useState(false);
  const [showRaw, setShowRaw] = useState<string>("");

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
   * Push a pack into the job's Drive folder.
   *
   * One file at a time, because the endpoint takes one at a
   * time; the point is that it is the same folder the client's
   * own documents are in, so nobody has to be told where the
   * drawings went.
   */
  const uploadFiles = useCallback(
    async (jobId: string, files: StoredRun["files"]) => {
      const toBase64 = (text: string, binary: boolean) => {
        if (binary) {
          // The PDF is already bytes in a string; encoding it as
          // UTF-8 would corrupt every byte over 127.
          let out = "";
          for (let i = 0; i < text.length; i += 1) {
            out += String.fromCharCode(text.charCodeAt(i) & 0xff);
          }
          return btoa(out);
        }
        const bytes = new TextEncoder().encode(text);
        let binaryStr = "";
        for (const b of bytes) binaryStr += String.fromCharCode(b);
        return btoa(binaryStr);
      };
      for (const f of files) {
        await post({
          action: "job_save",
          id: jobId,
          name: f.name,
          base64: toBase64(f.body, f.kind === "pdf"),
          mimeType: mimeFor(f.kind),
        });
      }
    },
    [post],
  );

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
          trigger: t,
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
        if (autoSync && pack.report.passed && t.jobId && endpoint) {
          /*
           * Only a pack that passed goes up on its own. A failed
           * one still lands in the list to be looked at, but
           * pushing it into the client's folder would put a
           * drawing nobody has checked where somebody might
           * send it.
           */
          void uploadFiles(t.jobId, run.files).then(
            () => update(t.id, { uploaded: true }),
            () => undefined,
          );
        }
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
    [update, autoSync, endpoint],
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
      setQueueDepth(queue.current.size);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Could not reach the endpoint.");
    } finally {
      setLastChecked(new Date().toISOString());
      setBusy(false);
    }
  }, [endpoint, busy, post, runTrigger]);

  /**
   * A made-up trigger, to see the whole path without waiting for
   * a client.
   *
   * It is the real intake code on a sample payload, not a
   * shortcut round it, so what comes out is what a real email or
   * submission of that shape would produce — which is the only
   * way the thing is worth testing with.
   */
  const simulate = useCallback(
    (kind: "email" | "app") => {
      const stamp = new Date().toISOString().slice(11, 19);
      const t =
        kind === "email"
          ? triggerFromEmail({
              jobId: `SAMPLE-${stamp}`,
              address: "12 Sample Road, Farnham",
              body: "Hi — it's a two-storey, about 8.4 x 6.2, after a rear extension.",
            })
          : triggerFromSubmission({
              submissionId: `SAMPLE-${stamp}`,
              address: "12 Sample Road, Farnham",
              widthM: 9.0,
              depthM: 6.5,
              storeys: 2,
              pitchDeg: 35,
              extensionDepthM: 3.5,
            });
      void queue.current.submit(t, runTrigger);
      setQueueDepth(queue.current.size);
    },
    [runTrigger],
  );

  /**
   * Replay a brief this office has had before.
   *
   * ── Why it reports against what was expected ──────────────
   *
   * A replay that just draws something tells you nothing. Each
   * fixture carries the figures the intake ought to get, so the
   * card can say whether it still gets them — a parser that
   * drifts shows up on the page rather than only in the suite,
   * and whoever is looking at the drawings is the person who
   * would notice the number is wrong.
   */
  const replay = useCallback(
    (id: string) => {
      const fixture = PRIOR_CUSTOMERS.find((c) => c.id === id);
      if (!fixture) return;
      const t = priorCustomerTrigger(fixture);
      const got = {
        widthM: t.brief.house.widthM,
        depthM: t.brief.house.depthM,
        storeys: t.brief.house.storeys,
      };
      const drift: string[] = [];
      if (got.widthM !== fixture.expect.widthM)
        drift.push(`width ${got.widthM} where ${fixture.expect.widthM} was expected`);
      if (got.depthM !== fixture.expect.depthM)
        drift.push(`depth ${got.depthM} where ${fixture.expect.depthM} was expected`);
      if (got.storeys !== fixture.expect.storeys)
        drift.push(`${got.storeys} storeys where ${fixture.expect.storeys} were expected`);
      const guessed = assumedFields(t).join(",");
      const wanted = [...fixture.expect.assumed].sort().join(",");
      if (guessed !== wanted) {
        drift.push(`guessed ${guessed || "nothing"}, expected ${wanted || "nothing"}`);
      }

      void queue.current.submit(t, runTrigger).then((r) => {
        setQueueDepth(queue.current.size);
        if (r === undefined) {
          setNote(`${fixture.name} has already been replayed this session.`);
          return;
        }
        setRows((prev) =>
          prev.map((row) =>
            row.id === t.id
              ? {
                  ...row,
                  label: fixture.name,
                  fixtureNote: fixture.note,
                  drift,
                }
              : row,
          ),
        );
      });
    },
    [runTrigger],
  );

  /** Draw it again with the figures corrected. */
  const rerun = useCallback(
    (row: PackRow, overrides: Overrides) => {
      if (!row.trigger) return;
      const next = withOverrides(row.trigger, overrides);
      setEditing("");
      void queue.current.submit(next, runTrigger).then((r) => {
        setQueueDepth(queue.current.size);
        if (r === undefined) setNote("Those corrections have already been drawn.");
      });
    },
    [runTrigger],
  );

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
        {/* This said Dashboard and went to /architect, which is the
            submissions list -- so the way out of Outputs landed
            somewhere nobody had asked for. The label and the
            destination now agree, and both mean the tools index. */}
        <Link href="/" className="text-xs font-bold uppercase tracking-widest text-primary">
          ← Home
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
            <label className="flex items-center gap-2 text-xs text-on-surface-variant">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
              />
              Push passing packs to Drive
            </label>
            {note && <span className="text-xs text-on-surface-variant">{note}</span>}
          </div>

          {/* What the worker is doing, so a quiet page can be told
              apart from a broken one. */}
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-on-surface-variant">
            <span>
              Last checked:{" "}
              {lastChecked ? new Date(lastChecked).toLocaleTimeString() : "not yet"}
            </span>
            <span>Triggers seen this session: {queueDepth}</span>
            <span>{watching ? "Looking every two minutes" : "Not watching"}</span>
          </div>

          {/* ── Briefs this office has actually had ─────────
              Run through the real intake, not a shortcut round
              it, so what comes out is what those clients would
              get today. */}
          <div className="mt-3 border-t border-outline-variant/20 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-on-surface-variant">Replay a past brief:</span>
              {PRIOR_CUSTOMERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.note}
                  onClick={() => replay(c.id)}
                  className="rounded-full border border-outline-variant/40 px-4 py-1 text-xs font-bold"
                >
                  {c.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => PRIOR_CUSTOMERS.forEach((c) => replay(c.id))}
                className="rounded-full bg-primary px-4 py-1 text-xs font-bold uppercase tracking-widest text-on-primary"
              >
                Run all {PRIOR_CUSTOMERS.length}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-on-surface-variant">Or a made-up one:</span>
              <button
                type="button"
                onClick={() => simulate("email")}
                className="rounded-full border border-outline-variant/40 px-4 py-1 text-xs font-bold uppercase tracking-widest"
              >
                Tagged email
              </button>
              <button
                type="button"
                onClick={() => simulate("app")}
                className="rounded-full border border-outline-variant/40 px-4 py-1 text-xs font-bold uppercase tracking-widest"
              >
                App submission
              </button>
            </div>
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

                {r.fixtureNote && (
                  <p className="mt-2 text-xs italic text-on-surface-variant">
                    {r.fixtureNote}
                  </p>
                )}
                {r.drift && r.drift.length > 0 && (
                  <p className="mt-2 text-xs font-bold text-error" role="alert">
                    Intake has drifted: {r.drift.join("; ")}
                  </p>
                )}
                {r.drift && r.drift.length === 0 && (
                  <p className="mt-2 text-xs text-primary">
                    Intake read this brief exactly as it did before.
                  </p>
                )}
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

                {/* Where each figure came from, so the guesses are
                    visible before anybody issues the drawing. */}
                {r.trigger && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {Object.entries(r.trigger.origins).map(([k, o]) => (
                      <span
                        key={k}
                        title={o.note ?? o.source}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${
                          o.source === "assumed"
                            ? "bg-error-container/40 text-error"
                            : o.source === "override"
                              ? "bg-primary/15 text-primary"
                              : "bg-surface-container text-on-surface-variant"
                        }`}
                      >
                        {k} {o.value}
                        {o.source === "assumed" ? " · guessed" : ""}
                        {o.source === "override" ? " · yours" : ""}
                      </span>
                    ))}
                  </div>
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
                        const zip = packZip(r.run!.files);
                        const a = document.createElement("a");
                        a.href = URL.createObjectURL(
                          // Copied into a plain buffer: a typed
                          // array over a shared one is not a BlobPart.
                          new Blob([new Uint8Array(zip).buffer as ArrayBuffer], {
                            type: "application/zip",
                          }),
                        );
                        a.download = `${r.label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-pack.zip`;
                        a.click();
                        URL.revokeObjectURL(a.href);
                      }}
                      className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
                    >
                      Download .zip
                    </button>
                    <button
                      type="button"
                      disabled={!endpoint || !r.jobId}
                      onClick={() => {
                        update(r.id, { reason: undefined });
                        void uploadFiles(r.jobId, r.run!.files).then(
                          () => update(r.id, { uploaded: true }),
                          (e) =>
                            update(r.id, {
                              reason: e instanceof Error ? e.message : "Upload failed.",
                            }),
                        );
                      }}
                      className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest disabled:opacity-50"
                    >
                      {r.uploaded ? "In Drive ✓" : "Upload to Drive"}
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

                <div className="mt-3 flex flex-wrap gap-2">
                  {r.trigger && (
                    <button
                      type="button"
                      onClick={() => setEditing(editing === r.id ? "" : r.id)}
                      className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
                    >
                      {editing === r.id ? "Close" : "Edit parameters"}
                    </button>
                  )}
                  {r.trigger && (
                    <button
                      type="button"
                      onClick={() => setShowRaw(showRaw === r.id ? "" : r.id)}
                      className="rounded-full border border-outline-variant/40 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-on-surface-variant"
                    >
                      {showRaw === r.id ? "Hide what arrived" : "What arrived"}
                    </button>
                  )}
                </div>

                {/* The payload as it came in, beside what was made
                    of it, so a wrong drawing can be traced to the
                    sentence that caused it. */}
                {showRaw === r.id && r.trigger && (
                  <pre className="mt-3 overflow-auto rounded-lg border border-outline-variant/20 bg-surface-container-lowest p-3 text-[11px] leading-relaxed">
                    {JSON.stringify(r.trigger.raw, null, 2)}
                  </pre>
                )}

                {editing === r.id && r.trigger && (
                  <OverrideForm
                    trigger={r.trigger}
                    onCancel={() => setEditing("")}
                    onRun={(o) => rerun(r, o)}
                  />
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
            <div className="tm-drawing mt-4 overflow-auto rounded-lg border border-outline-variant/20 bg-white">
              <div dangerouslySetInnerHTML={{ __html: preview.svg }} />
            </div>
          </section>
        )}

        <DrawnOnTheServer
          endpoint={endpoint}
          post={post}
          download={download}
          onPreview={(label, svg) => setPreview({ label, svg })}
        />
      </main>
    </div>
  );
}

/**
 * The figures behind a pack, with the guesses marked.
 *
 * ── Why the form is pre-filled rather than blank ──────────────────
 *
 * The job is correcting one or two numbers, not restating the
 * building. A blank form makes somebody retype what was already
 * right, and retyping is where the second mistake comes from. So
 * everything is filled in and the fields that were guessed are
 * flagged, which turns the task into reading five numbers and
 * changing the one that is wrong.
 */
function OverrideForm({
  trigger,
  onRun,
  onCancel,
}: {
  trigger: Trigger;
  onRun: (overrides: Overrides) => void;
  onCancel: () => void;
}) {
  const start = currentValues(trigger);
  const [values, setValues] = useState(start);

  const guessed = (key: string) => trigger.origins[key]?.source === "assumed";
  const set = <K extends keyof typeof values>(key: K, v: (typeof values)[K]) =>
    setValues((s) => ({ ...s, [key]: v }));

  const field = (
    label: string,
    key: "widthM" | "depthM" | "storeys" | "pitchDeg" | "extensionDepthM",
    step: number,
    suffix: string,
  ) => (
    <label className="block">
      <span className="font-label mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
        {label}
        {guessed(key) && <span className="text-error">guessed</span>}
      </span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step={step}
          value={values[key]}
          onChange={(e) => set(key, Number(e.target.value) as never)}
          className={`w-full rounded border px-3 py-2 text-sm tabular-nums outline-none ring-primary/40 focus:ring-2 ${
            guessed(key)
              ? "border-error/60 bg-error-container/10"
              : "border-outline-variant/30 bg-surface-container-lowest"
          }`}
        />
        <span className="text-xs text-on-surface-variant">{suffix}</span>
      </div>
    </label>
  );

  return (
    <div className="mt-3 rounded-lg border border-outline-variant/30 bg-surface-container-lowest p-4">
      <p className="text-xs text-on-surface-variant">
        Correct anything that was guessed. Running it again issues the next revision —
        the pack it replaces stays in the list.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {field("Width", "widthM", 0.1, "m")}
        {field("Depth", "depthM", 0.1, "m")}
        {field("Storeys", "storeys", 1, "")}
        {field("Roof pitch", "pitchDeg", 1, "°")}
        {field("Rear extension", "extensionDepthM", 0.1, "m")}
        <label className="block">
          <span className="font-label mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Roof
            {guessed("roof") && <span className="text-error">guessed</span>}
          </span>
          <select
            value={values.roof}
            onChange={(e) => set("roof", e.target.value)}
            className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm"
          >
            <option value="gable">Gable</option>
            <option value="hipped">Hipped</option>
            <option value="mono">Mono-pitch</option>
            <option value="flat">Flat</option>
          </select>
        </label>
        <label className="block">
          <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Detail
          </span>
          <select
            value={values.detailLevel}
            onChange={(e) => set("detailLevel", e.target.value)}
            className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm"
          >
            <option value="plain">Plain</option>
            <option value="modern">Modern</option>
            <option value="detailed">Detailed</option>
          </select>
        </label>
        <label className="block">
          <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Sheet size
          </span>
          <select
            value={values.paper}
            onChange={(e) => set("paper", e.target.value)}
            className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm"
          >
            <option value="A3">1:100 @ A3</option>
            <option value="A1">1:100 @ A1</option>
          </select>
        </label>
        <label className="block">
          <span className="font-label mb-1 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Revision
          </span>
          <input
            value={values.revision}
            onChange={(e) => set("revision", e.target.value)}
            className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm"
          />
          <span className="mt-1 block text-xs text-on-surface-variant">
            Bumps on its own if you leave it
          </span>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            onRun({
              widthM: values.widthM,
              depthM: values.depthM,
              storeys: values.storeys,
              pitchDeg: values.pitchDeg,
              extensionDepthM: values.extensionDepthM,
              roof: values.roof as Overrides["roof"],
              detailLevel: values.detailLevel as Overrides["detailLevel"],
              paper: values.paper as Overrides["paper"],
              // Only sent when it was changed by hand; otherwise
              // the next revision is worked out for them.
              revision: values.revision === start.revision ? undefined : values.revision,
            })
          }
          className="rounded-full bg-primary px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-primary"
        >
          Draw it again
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/**
 * The drawings the script made, on the dashboard.
 *
 * ── Why this exists ──────────────────────────────────────────────
 *
 * Moving the drawing onto a timer put the output somewhere nobody
 * wanted to go. The pack appears in Drive, four folders deep,
 * named after a job id -- which is the right place for it to live
 * and the wrong place to have to look. "Where can I see these on
 * the dashboard, I don't want Google Drive too" is the correct
 * complaint: a job that drew itself is still a job you check in
 * the same place as all the others.
 *
 * So the files come back through the same endpoint that made them.
 * Nothing is re-drawn here -- these are the bytes the script
 * wrote, fetched by name -- because a browser that re-draws to show
 * you what the server drew is showing you something else.
 *
 * DXFs are rendered for the screen with the viewer this app
 * already has. The PDF and the zip download, since neither is
 * worth building a reader for.
 */
function DrawnOnTheServer({
  endpoint,
  post,
  download,
  onPreview,
}: {
  endpoint: string;
  post: (body: Record<string, unknown>) => Promise<Record<string, unknown>>;
  download: (name: string, body: string, mime: string) => void;
  onPreview: (label: string, svg: string) => void;
}) {
  type ServerJob = {
    jobId: string;
    address: string;
    client: string;
    status: string;
    notes?: string;
    files: { name: string; url: string }[];
  };
  const [jobs, setJobs] = useState<ServerJob[]>([]);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!endpoint) return;
    setBusy("Looking…");
    setNote("");
    try {
      const json = await post({ action: "jobs" });
      setJobs(((json.jobs as ServerJob[]) ?? []).filter((j) => j.files?.length));
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Could not reach the endpoint.");
    } finally {
      setBusy("");
    }
  }, [endpoint, post]);

  useEffect(() => {
    void load();
  }, [load]);

  /* Only the generated drawings, not the client's own attachments:
   * an invoice and a holiday photo are on the job too, and they are
   * not what anyone is looking for under this heading. */
  const drawn = (j: ServerJob) =>
    j.files.filter((f) => /\.(dxf|pdf|zip)$/i.test(f.name));

  const open = useCallback(
    async (job: ServerJob, name: string) => {
      setBusy("Fetching " + name + "…");
      setNote("");
      try {
        const json = await post({ action: "job_file", id: job.jobId, name });
        const file = json.file as { base64: string };
        const binary = atob(file.base64);
        if (/\.dxf$/i.test(name)) {
          // DXF is text; the base64 is of its bytes.
          let text = "";
          for (let i = 0; i < binary.length; i += 1) {
            text += String.fromCharCode(binary.charCodeAt(i) & 0xff);
          }
          onPreview(
            (job.address || job.jobId) + " — " + name,
            dxfToSvg(text, { width: 1100, height: 760, theme: "paper" }),
          );
          return;
        }
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const mime = /\.pdf$/i.test(name) ? "application/pdf" : "application/zip";
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([bytes], { type: mime }));
        a.download = name;
        a.click();
        URL.revokeObjectURL(a.href);
      } catch (e) {
        setNote(e instanceof Error ? e.message : "Could not fetch that file.");
      } finally {
        setBusy("");
      }
    },
    [post, onPreview],
  );

  return (
    <section className="mt-6 rounded-2xl border border-outline-variant/40 bg-surface-container-low p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-headline text-base">Drawn on the server</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            Packs the script made on its own, from a tagged email. No tab
            was open when these were drawn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest"
        >
          {busy || "Refresh"}
        </button>
      </div>

      {note && <p className="mt-3 text-sm text-error">{note}</p>}

      {!jobs.length && !busy && (
        <p className="mt-4 text-sm text-on-surface-variant">
          Nothing yet. Label a thread <code>TM/job</code> in Gmail and the
          script draws it on its next sweep.
        </p>
      )}

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {jobs.map((j) => {
          const files = drawn(j);
          return (
            <div
              key={j.jobId}
              className="rounded-xl border border-outline-variant/30 p-4"
            >
              <p className="font-headline text-sm">{j.address || j.client}</p>
              <p className="mt-1 text-xs text-on-surface-variant">
                {j.jobId} · {j.status}
                {files.length ? " · " + files.length + " drawings" : ""}
              </p>
              {/*
               * The assumptions, where whoever is looking at the
               * drawing is looking. A sheet built on a default
               * width is worth having and worth labelling, and a
               * note filed in a spreadsheet column is neither.
               */}
              {j.notes && (
                <p className="mt-2 whitespace-pre-line text-xs text-on-surface-variant">
                  {j.notes}
                </p>
              )}
              {!files.length ? (
                <p className="mt-3 text-xs text-on-surface-variant">
                  Not drawn yet.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {files.map((f) => (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => void open(j, f.name)}
                      className="rounded-full border border-outline-variant/40 px-3 py-1.5 text-xs font-bold"
                    >
                      {/\.dxf$/i.test(f.name) ? "View " : "Download "}
                      {f.name.replace(/\.(dxf|pdf|zip)$/i, "")}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
