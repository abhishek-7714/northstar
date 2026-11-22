"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import PipelineHealth from "./PipelineHealth";
import { useNS } from "./Providers";
import { cx, timeAgo } from "./ui";

/**
 * One quiet row: when it was last updated, a Refresh button, and a health icon.
 * While refreshing, progress is a thin line inside the button; the result arrives as a short toast.
 * The full breakdown (counts, failures, per-source health) lives in Pipeline health.
 */
export default function RefreshBar() {
  const { state, refresh, refreshJob, refreshSummary, refreshNow, dismissRefreshSummary, toast } = useNS();
  const [healthOpen, setHealthOpen] = useState(false);
  const live = state.dataMode === "live";
  const busy = !!refreshJob || !!refresh?.running;
  const job = refreshJob ?? refresh?.running ?? null;
  const last = refresh?.lastSuccess;

  const conns = job ? Object.values(job.stats.connectors) : [];
  const done = conns.filter((c) => !["pending", "running"].includes(c.status)).length;
  const phase = job?.stats.phase;
  // Fetching is most of the work; later phases fill the rest of the line.
  const raw = !job ? 0 : phase === "fetching" ? 6 + (conns.length ? (done / conns.length) * 64 : 0) : phase === "clustering" ? 78 : phase === "analysing" ? 90 : 97;
  // Never moves backwards while a refresh is running, and resets when it ends.
  // Slow API providers can keep fetching after most sources are done, so the bar also creeps forward with elapsed time,
  // capped well below completion: it can never claim "done" before the backend does.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!busy) return; const t = setInterval(() => setNow(Date.now()), 400); return () => clearInterval(t); }, [busy]);
  const creep = job && phase === "fetching" ? 6 + 70 * (1 - Math.exp(-Math.max(0, now - +new Date(job.started_at)) / 1000 / 4)) : 0;
  const peak = useRef(0);
  if (!busy) peak.current = 0; else peak.current = Math.max(peak.current, raw, creep);
  const progress = peak.current;

  const enabled = refresh?.sources.filter((s) => s.enabled && s.state !== "not-configured") ?? [];
  const unhealthy = enabled.filter((s) => s.state === "failing" || s.state === "degraded" || s.state === "stale").length;

  // The outcome is reported once, as a toast, and only after the backend has finished the job.
  const doneAt = refreshSummary?.at;
  useEffect(() => {
    if (!refreshSummary) return;
    const { job: j } = refreshSummary;
    const s = j.stats;
    const fails = s.failures.length;
    const msg = j.status === "failed" ? `Refresh failed${j.error ? `: ${j.error}` : ""}`
      : s.added === 0 && s.eventsUpdated === 0 && s.eventsCreated === 0 ? `Refreshed: nothing new${fails ? `, ${fails} source${fails > 1 ? "s" : ""} failed` : ""}`
      : `Refreshed: ${s.added} new article${s.added === 1 ? "" : "s"}, ${s.eventsUpdated + s.eventsCreated} event${s.eventsUpdated + s.eventsCreated === 1 ? "" : "s"} changed${fails ? `, ${fails} source${fails > 1 ? "s" : ""} failed` : ""}`;
    toast(msg);
    dismissRefreshSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneAt]);

  // The button itself shows progress, so this line stays calm and stable while a refresh runs.
  const status = !live ? "Demo data" : last?.finished_at ? `Updated ${timeAgo(last.finished_at)}` : "Not updated yet";
  const title = live && enabled.length ? `${enabled.length - unhealthy} of ${enabled.length} sources healthy · refreshes automatically every 10 minutes` : undefined;

  return (
    <div data-tour="refresh" className="flex items-center gap-2.5">
      <PipelineHealth open={healthOpen} onClose={() => setHealthOpen(false)} />
      <span className="text-[13px] font-medium leading-none text-muted" title={title}>{status}</span>
      <button
        type="button" onClick={() => void refreshNow()} disabled={!live || busy} aria-label={busy ? `Refreshing, ${Math.round(progress)} percent` : "Refresh intelligence now"}
        className={cx("relative inline-flex h-10 items-center justify-center gap-2 overflow-hidden rounded-[10px] border px-4 text-sm font-semibold transition-colors", busy ? "min-w-[148px] border-[#bcd3ff] bg-white text-deep" : "border-line bg-white text-ink hover:border-[#c9d8f1] hover:bg-soft", !live && "pointer-events-none opacity-60")}
      >
        {/* The button is the progress bar: the fill sweeps left to right behind the label. */}
        {busy && <span aria-hidden className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#d9e7ff] to-[#b9d0ff] transition-[width] duration-500 ease-out" style={{ width: `${progress}%` }} />}
        <span className="relative z-10 inline-flex items-center gap-2">
          <RefreshCw size={15} className={cx(busy && "animate-spin")} />
          {busy ? <>Refreshing <span className="tabular-nums">{Math.round(progress)}%</span></> : "Refresh"}
        </span>
      </button>
      <button
        type="button" onClick={() => setHealthOpen(true)} aria-label="Open pipeline health" title={title ?? "Pipeline health"}
        className="relative grid h-10 w-10 place-items-center rounded-[10px] border border-line bg-white text-muted transition-colors hover:border-[#c9d8f1] hover:bg-soft hover:text-ink"
      >
        <Activity size={16} />
        {live && unhealthy > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-caution ring-2 ring-white" />}
      </button>
    </div>
  );
}
