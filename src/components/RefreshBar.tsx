"use client";

import { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, X } from "lucide-react";
import PipelineHealth from "./PipelineHealth";
import { useNS } from "./Providers";
import { Button, cx, timeAgo } from "./ui";

const PHASES = [["fetching", "Fetching sources"], ["clustering", "Clustering events"], ["analysing", "Analysing against NexusFlow"], ["notifying", "Updating notifications"]] as const;

export default function RefreshBar() {
  const { state, refresh, refreshJob, refreshSummary, refreshNow, dismissRefreshSummary } = useNS();
  const [healthOpen, setHealthOpen] = useState(false);
  const live = state.dataMode === "live";
  const busy = !!refreshJob || !!refresh?.running;
  const job = refreshJob ?? refresh?.running ?? null;
  const last = refresh?.lastSuccess;
  const enabled = refresh?.sources.filter((s) => s.enabled && s.state !== "not-configured") ?? [];
  const healthy = enabled.filter((s) => s.state === "healthy").length;
  const phaseIdx = job ? PHASES.findIndex(([k]) => k === job.stats.phase) : -1;
  const conns = job ? Object.values(job.stats.connectors) : [];
  const done = conns.filter((c) => !["pending", "running"].includes(c.status)).length;

  return (
    <div data-tour="refresh">
      <PipelineHealth open={healthOpen} onClose={() => setHealthOpen(false)} />
      <div className="flex flex-wrap items-center gap-3">
        <div className="text-right text-[12.5px] leading-snug text-muted">
          {!live ? <span>Demo data</span> : busy ? <span className="font-semibold text-deep">Refreshing…</span> : last?.finished_at ? <span>Updated <b className="text-ink">{timeAgo(last.finished_at)}</b></span> : <span>Not refreshed yet</span>}
          <div>{live ? <>{enabled.length ? `${healthy}/${enabled.length} sources healthy` : "No source health yet"}{refresh?.scheduler.running ? " · every 10 min" : " · scheduler off"} · </> : null}<button onClick={() => setHealthOpen(true)} aria-label="Open source health" title="Source pipeline health" className="inline-flex items-center gap-1 font-semibold text-cobalt hover:underline"><Activity size={12} />Sources</button></div>
        </div>
        <Button variant="secondary" onClick={() => void refreshNow()} disabled={!live || busy} aria-label="Refresh intelligence now"><RefreshCw size={15} className={cx(busy && "animate-spin")} />{busy ? "Refreshing" : "Refresh"}</Button>
      </div>

      {live && busy && job && (
        <div className="ns-card mt-3 p-4 text-[13px]" role="status" aria-live="polite">
          <ol className="flex flex-wrap gap-x-5 gap-y-1">
            {PHASES.map(([k, label], i) => <li key={k} className={cx("font-semibold", i < phaseIdx ? "text-positive" : i === phaseIdx ? "text-deep" : "text-muted/60")}>{i < phaseIdx ? "✓ " : i === phaseIdx ? "● " : "○ "}{label}{k === "fetching" && i === phaseIdx ? ` (${done}/${conns.length || "…"})` : ""}</li>)}
          </ol>
          <div className="mt-2 text-muted">Discovered {job.stats.discovered} · new articles {job.stats.added} · duplicates removed {job.stats.duplicates}{job.stats.failures.length ? ` · ${job.stats.failures.length} source failure${job.stats.failures.length > 1 ? "s" : ""}` : ""}</div>
        </div>
      )}

      {live && !busy && refreshSummary && (
        <div className="ns-card mt-3 p-4 text-[13px]" role="status">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              {refreshSummary.job.status === "failed" ? <AlertTriangle size={16} className="text-critical" /> : refreshSummary.job.status === "partial" ? <AlertTriangle size={16} className="text-caution" /> : <CheckCircle2 size={16} className="text-positive" />}
              {refreshSummary.job.status === "failed" ? "Refresh failed" : refreshSummary.job.status === "partial" ? "Refresh completed with source failures" : refreshSummary.job.stats.added === 0 && refreshSummary.job.stats.eventsUpdated === 0 ? "Refresh completed. No new developments." : "Refresh completed"}
            </div>
            <button onClick={dismissRefreshSummary} aria-label="Dismiss" className="text-muted hover:text-ink"><X size={15} /></button>
          </div>
          <div className="mt-1.5 text-muted">Discovered <b className="text-ink">{refreshSummary.job.stats.discovered}</b> articles · <b className="text-ink">{refreshSummary.job.stats.eventsCreated}</b> new events · <b className="text-ink">{refreshSummary.job.stats.eventsUpdated}</b> events updated · <b className="text-ink">{refreshSummary.job.stats.duplicates}</b> duplicates removed</div>
          {refreshSummary.job.stats.failures.length > 0 && <ul className="mt-2 space-y-0.5 text-[12px] text-[#9a6410]">{refreshSummary.job.stats.failures.map((f) => <li key={f.source}><b>{f.source}</b>: {f.error}</li>)}</ul>}
          {refreshSummary.job.error && <p className="mt-1 text-[12px] text-critical">{refreshSummary.job.error}</p>}
        </div>
      )}
    </div>
  );
}
