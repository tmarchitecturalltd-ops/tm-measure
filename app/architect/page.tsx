"use client";

/**
 * app/architect/page.tsx
 *
 * App outputs — list view.
 *
 * Fetches submissions from the Google Apps Script `?action=list`
 * endpoint and renders them as a sortable card list. The Apps Script
 * URL is stored in localStorage so Harry only enters it once per
 * device. No auth — keep the URL private.
 *
 * Static-export-safe (no dynamic params, no server side data).
 */

import Link from "next/link";
import {
  ENDPOINT_KEY,
  SECRET_KEY,
  connectionSource,
  savedEndpoint,
  savedSecret,
} from "@/lib/connection";
import { useCallback, useEffect, useMemo, useState } from "react";

type SubmissionSummary = {
  id: string;
  submittedAt: string | null;
  customerName: string;
  email: string;
  projectName: string;
  roomCount: number;
  approvedAt: string | null;
  status?: "pending" | "in-review" | "approved" | "rejected";
  internalNote?: string;
};


/*
 * The endpoint, prefilled.
 *
 * It is the same URL the app already posts every survey to, so it is
 * not a secret by any reading -- it ships inside the app on every
 * phone. Having to go and find it in Apps Script before the console
 * will show anything is friction for no gain.
 *
 * The admin secret is deliberately NOT prefilled. This same bundle is
 * built into the iOS and Android app that customers install, so a
 * secret written here would be handed to every customer. It stays
 * typed once per browser and kept in localStorage.
 */
const DEFAULT_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbxHHqUOQ__4RFdxyWKdN2wYi9FgG0bI6MqPtEO9FaiUst52erlLM-fp4O-stup8moQW/exec";

/**
 * Allow only Google Apps Script web-app URLs. Anything else would be
 * either a typo or an attempted phishing redirect (since the Apps
 * Script endpoint is the only thing this console is designed to talk
 * to). We accept .../macros/s/<id>/exec and .../macros/u/<n>/s/<id>/exec.
 */
function isValidAppsScriptUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    if (u.hostname !== "script.google.com") return false;
    return /\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]+\/exec\/?$/.test(u.pathname);
  } catch {
    return false;
  }
}

export default function ArchitectListPage() {
  const [endpoint, setEndpoint] = useState("");
  const [endpointInput, setEndpointInput] = useState("");
  const [secret, setSecret] = useState("");
  const [secretInput, setSecretInput] = useState("");
  const [submissions, setSubmissions] = useState<SubmissionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = savedEndpoint(DEFAULT_ENDPOINT);
    setEndpoint(saved);
    setEndpointInput(saved);
    setSecret(savedSecret());
    setSecretInput(savedSecret());
  }, []);

  const fetchList = useCallback(async (url: string, sec: string) => {
    if (!url) return;
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(url, {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "list", ...(sec ? { secret: sec } : {}) }),
      });
      if (!r.ok) throw new Error(`Server responded ${r.status}`);
      const data: { ok?: boolean; error?: string; submissions?: SubmissionSummary[] } = await r.json();
      if (data.ok === false) throw new Error(data.error || "Endpoint returned an error.");
      setSubmissions(data.submissions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (endpoint) void fetchList(endpoint, secret);
  }, [endpoint, secret, fetchList]);

  const saveEndpoint = () => {
    const cleaned = endpointInput.trim();
    if (cleaned && !isValidAppsScriptUrl(cleaned)) {
      setError("Endpoint must be a Google Apps Script /exec URL (script.google.com).");
      return;
    }
    setError(null);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ENDPOINT_KEY, cleaned);
      window.localStorage.setItem(SECRET_KEY, secretInput.trim());
    }
    setEndpoint(cleaned);
    setSecret(secretInput.trim());
  };

  const forgetEndpoint = () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ENDPOINT_KEY);
      window.localStorage.removeItem(SECRET_KEY);
    }
    setEndpoint("");
    setEndpointInput("");
    setSecret("");
    setSecretInput("");
    setSubmissions(null);
  };

  const filtered = useMemo(() => {
    if (!submissions) return [];
    if (filter === "pending") {
      return submissions.filter((s) => (s.status ?? "pending") === "pending");
    }
    if (filter === "approved") {
      return submissions.filter((s) => (s.status ?? "pending") === "approved" || !!s.approvedAt);
    }
    return submissions;
  }, [submissions, filter]);

  return (
    <div className="min-h-screen bg-surface pb-24 pt-10">
      <header className="mx-auto mb-8 max-w-5xl px-4 md:px-6">
        {/* This page had no way out. In a browser you'd reach for the
            back button; in the installed app there isn't one, so the
            only escape was force-quitting. Every other section has this
            — the console was the one that didn't. */}
        <Link
          href="/"
          className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-primary transition-opacity hover:opacity-70"
        >
          <span
            className="material-symbols-outlined"
            style={{ fontSize: "16px" }}
            aria-hidden
          >
            arrow_back
          </span>
          Home
        </Link>
        <p className="font-label text-[10px] font-bold uppercase tracking-[0.3em] text-primary">
          TM Measure
        </p>
        <h1 className="font-headline mt-2 text-3xl text-on-surface md:text-4xl">
          App outputs
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
          Review every customer submission. Open one to inspect measurements, photos and the floor plan, then approve to lock it for export.
        </p>
        {/* The proposal tool draws the work the customer wants onto the
            survey they already sent, so it belongs next to the survey
            rather than behind a URL somebody has to be told. */}
        <Link
          href="/architect/proposal"
          className="mt-4 inline-block rounded-full border border-primary px-4 py-2 text-sm font-bold text-primary"
        >
          Proposal tool — draw a rear extension
        </Link>
        {/* Jobs that arrived as a client's own drawing rather than
            through the app. Same place, because to the person doing
            the work they are the same queue. */}
        <Link
          href="/architect/import"
          className="mt-4 ml-2 inline-block rounded-full border border-outline-variant/60 px-4 py-2 text-sm font-bold text-on-surface-variant"
        >
          Plans sent via email
        </Link>
        {/* Elevations without a job behind them. Often what is
            wanted first is a façade of roughly the right size to
            look at, before anyone has sent a drawing in. */}
        {/* Packs that made themselves, from labelled emails and
            app submissions. */}
        <Link
          href="/architect/outputs"
          className="mt-4 ml-2 inline-block rounded-full border border-outline-variant/60 px-4 py-2 text-sm font-bold text-on-surface-variant"
        >
          Output — automatic packs
        </Link>
        <Link
          href="/architect/elevations"
          className="mt-4 ml-2 inline-block rounded-full border border-outline-variant/60 px-4 py-2 text-sm font-bold text-on-surface-variant"
        >
          Drawings — elevations and plans
        </Link>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 md:px-6">
        {/* Endpoint and secret, only when the build has not got them.
            They used to sit at the top of this page unconditionally:
            two boxes asking for a URL and a password before anything
            could be read, in front of someone who has been told
            neither. Now the deployment carries both, so the form is
            the fallback for a browser that has to be pointed
            somewhere else -- not the front door. */}
        {connectionSource() !== "build" && (
        <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5">
          <label className="font-label mb-2 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Apps Script endpoint
          </label>
          <input
            value={endpointInput}
            onChange={(e) => setEndpointInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/…/exec"
            className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-4 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
          />
          <label className="font-label mb-2 mt-4 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            Admin secret
          </label>
          <input
            type="password"
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder="Set in Apps Script → Project Settings → Script Properties"
            className="w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-4 py-2 text-sm outline-none ring-primary/40 focus:ring-2"
            autoComplete="off"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={saveEndpoint}
              className="rounded-full bg-primary px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-primary"
            >
              Save &amp; load
            </button>
            {endpoint && (
              <button
                type="button"
                onClick={forgetEndpoint}
                className="rounded-full border border-outline-variant/40 px-5 py-2 text-xs font-bold uppercase tracking-widest text-on-surface"
              >
                Forget on this device
              </button>
            )}
          </div>
          {endpoint && (
            <p className="mt-3 text-xs text-on-surface-variant">
              Stored locally. Only visible on this device. Use Forget when handing the laptop back.
            </p>
          )}
        </section>
        )}

        {/* Status + filters */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {(["all", "pending", "approved"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-full px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest transition ${
                  filter === k
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-high text-on-surface"
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => endpoint && void fetchList(endpoint, secret)}
            disabled={!endpoint || loading}
            className="rounded-full border border-primary px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </section>

        {error && (
          <p className="rounded-md bg-error/10 px-4 py-3 text-sm text-error">
            {error}
          </p>
        )}

        {/* List */}
        {!endpoint && !error && (
          <p className="rounded-md bg-surface-container-high px-4 py-6 text-center text-sm text-on-surface-variant">
            Paste the Apps Script `/exec` URL above to load submissions.
          </p>
        )}

        {endpoint && submissions && submissions.length === 0 && !error && (
          <p className="rounded-md bg-surface-container-high px-4 py-6 text-center text-sm text-on-surface-variant">
            No submissions yet.
          </p>
        )}

        <ul className="space-y-3">
          {filtered.map((s) => (
            <li key={s.id}>
              <Link
                href={`/architect/review?id=${encodeURIComponent(s.id)}`}
                className="block rounded-xl border border-outline-variant/20 bg-surface-container-low p-5 transition hover:border-primary hover:shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-headline text-lg text-on-surface">
                      {s.projectName || "(unnamed project)"}
                    </p>
                    <p className="mt-1 text-sm text-on-surface-variant">
                      {s.customerName || ""} · {s.email || ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      {s.submittedAt ? new Date(s.submittedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : ""}
                    </p>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {s.roomCount} room{s.roomCount === 1 ? "" : "s"} · ID {s.id}
                    </p>
                    {(() => {
                      const status = s.status ?? (s.approvedAt ? "approved" : "pending");
                      const tones: Record<string, string> = {
                        approved: "bg-primary/15 text-primary",
                        "in-review": "bg-amber-200/30 text-amber-700",
                        rejected: "bg-error/15 text-error",
                        pending: "bg-surface-container-high text-on-surface-variant",
                      };
                      return (
                        <span className={`mt-2 inline-block rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest ${tones[status] ?? tones.pending}`}>
                          {status.replace("-", " ")}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
