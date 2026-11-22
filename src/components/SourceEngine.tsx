"use client";

import { useState } from "react";
import { Badge, Button, Card, cx, timeAgo } from "./ui";
import { useNS } from "./Providers";

const STATE_TONE: Record<string, "green" | "amber" | "red" | "neutral" | "lavender"> = { healthy: "green", degraded: "amber", stale: "amber", failing: "red", "not-configured": "lavender", disabled: "neutral", "never-run": "neutral" };
const STATE_LABEL: Record<string, string> = { healthy: "Healthy", degraded: "Degraded", stale: "Stale", failing: "Failing", "not-configured": "Needs credentials", disabled: "Disabled", "never-run": "Not run yet" };

/** Source health, enable/disable controls and job history: the engine is inspectable, not a black box. */
export default function SourceEngine() {
  const { refresh, reloadIntel, toast, refreshNow, state } = useNS();
  const [showAll, setShowAll] = useState(false);
  if (!refresh) return <Card className="p-6 text-sm text-muted">Loading engine status…</Card>;
  const toggle = async (id: string, enabled: boolean) => {
    await fetch("/api/sources", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, enabled }) });
    toast(`${id} ${enabled ? "enabled" : "disabled"}`);
    await reloadIntel();
  };
  const src = showAll ? refresh.sources : refresh.sources.slice(0, 8);
  const counts = refresh.sources.reduce<Record<string, number>>((m, s) => ({ ...m, [s.state]: (m[s.state] ?? 0) + 1 }), {});
  return (
    <Card className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold">Source engine</h2>
          <p className="text-[13px] text-muted">{refresh.scheduler.running ? `Scheduler running · next automatic refresh ${refresh.scheduler.nextAt ? new Date(refresh.scheduler.nextAt).toLocaleTimeString("en-GB") : "soon"}` : "Scheduler not running in this process (run `npm run worker`)"}</p></div>
        <Button size="sm" onClick={() => void refreshNow()} disabled={state.dataMode !== "live" || !!refresh.running}>Refresh now</Button>
      </div>
      <div className="mb-4 flex flex-wrap gap-2 text-xs">{Object.entries(counts).map(([k, n]) => <Badge key={k} tone={STATE_TONE[k] ?? "neutral"}>{n} {STATE_LABEL[k] ?? k}</Badge>)}</div>
      <div className="divide-y divide-line rounded-xl border border-line">
        {src.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
            <div className="min-w-0"><div className="font-semibold">{s.name} <span className="font-normal text-muted">· {s.kind}</span></div>
              <div className="text-xs text-muted">{s.lastSuccessAt ? `Last success ${timeAgo(s.lastSuccessAt)}` : s.lastAttemptAt ? `Last attempt ${timeAgo(s.lastAttemptAt)}` : "Never run"}{s.lastError ? ` · ${s.lastError.slice(0, 110)}` : ""}</div></div>
            <div className="flex items-center gap-3"><Badge tone={STATE_TONE[s.state] ?? "neutral"}>{STATE_LABEL[s.state] ?? s.state}</Badge>
              <button role="switch" aria-checked={s.enabled} aria-label={`${s.enabled ? "Disable" : "Enable"} ${s.name}`} onClick={() => void toggle(s.id, !s.enabled)} className={cx("relative h-6 w-11 rounded-full transition-colors", s.enabled ? "bg-cobalt" : "bg-[#cfd9ea]")}><span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", s.enabled ? "left-[22px]" : "left-0.5")} /></button></div>
          </div>
        ))}
      </div>
      {refresh.sources.length > 8 && <button onClick={() => setShowAll((v) => !v)} className="mt-2 text-[13px] font-semibold text-cobalt hover:underline">{showAll ? "Show fewer sources" : `Show all ${refresh.sources.length} sources`}</button>}

      <h3 className="mb-2 mt-6 text-[15px] font-semibold">Job history</h3>
      {refresh.history.length === 0 ? <p className="text-sm text-muted">No refresh has run yet.</p> : (
        <div className="divide-y divide-line rounded-xl border border-line text-[13px]">
          {refresh.history.slice(0, 8).map((j) => (
            <div key={j.id} className="px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{new Date(j.started_at).toLocaleString("en-GB")} <span className="font-normal text-muted">· {j.trigger}</span></span>
                <Badge tone={j.status === "succeeded" ? "green" : j.status === "partial" ? "amber" : j.status === "running" ? "blue" : "red"}>{j.status}</Badge></div>
              <div className="mt-0.5 text-xs text-muted">Discovered {j.stats.discovered} · new {j.stats.added} · duplicates {j.stats.duplicates} · events +{j.stats.eventsCreated}/~{j.stats.eventsUpdated} · analysed {j.stats.analysed} · failures {j.stats.failures.length}</div>
              {j.stats.failures.map((f) => <div key={f.source} className="mt-0.5 text-xs text-[#9a6410]"><b>{f.source}</b>: {f.error}</div>)}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
