"use client";

import { Badge, Drawer, timeAgo } from "./ui";
import { useNS, type SourceHealth } from "./Providers";

const HEALTH_TONE: Record<string, "green" | "amber" | "red" | "neutral" | "lavender"> = { healthy: "green", degraded: "amber", stale: "amber", failing: "red", "not-configured": "lavender", disabled: "neutral", "never-run": "neutral" };
const HEALTH_LABEL: Record<string, string> = { healthy: "Healthy", degraded: "Degraded", stale: "Stale", failing: "Failing", "not-configured": "Needs credentials", disabled: "Disabled", "never-run": "Not run yet" };

/** Content yield is a different question from health: a source can be perfectly healthy and still have nothing new to say. */
function yieldOf(s: SourceHealth): { label: string; tone: "green" | "neutral" | "amber" | "red" } {
  if (!s.enabled) return { label: "Disabled", tone: "neutral" };
  if (s.state === "not-configured") return { label: "No content: needs credentials", tone: "neutral" };
  if (s.state === "failing") return { label: "No content: source failing", tone: "red" };
  if (s.lastRun?.status === "not-modified") return { label: `Unchanged since last check · ${s.totalArticles ?? 0} stored`, tone: "neutral" };
  if (!s.lastRun) return { label: "Not run yet", tone: "neutral" };
  if ((s.totalArticles ?? 0) === 0) return { label: "Healthy but has never returned an article", tone: "amber" };
  if (s.lastRun.fetched === 0) return { label: `Healthy, 0 new this run · ${s.totalArticles} stored`, tone: "neutral" };
  return { label: `${s.lastRun.newArticles} new of ${s.lastRun.fetched} fetched · ${s.totalArticles} stored`, tone: "green" };
}

const Stat = ({ k, v, hint }: { k: string; v: number | string; hint?: string }) => (
  <div className="rounded-xl bg-[#f6f9ff] p-3"><div className="text-[11px] font-semibold text-muted">{k}</div><div className="mt-0.5 text-[22px] font-semibold leading-none tabular-nums">{v}</div>{hint && <div className="mt-1 text-[11px] text-muted">{hint}</div>}</div>
);

export default function PipelineHealth({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { refresh, state } = useNS();
  const last = refresh?.lastSuccess;
  const job = refresh?.history[0];
  const s = job?.stats;
  const f = refresh?.funnel;
  const enabled = refresh?.sources.filter((x) => x.enabled) ?? [];
  const healthy = enabled.filter((x) => x.state === "healthy").length;
  return (
    <Drawer open={open} onClose={onClose} title="Pipeline health" wide>
      {!refresh ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="space-y-6">
          {state.dataMode === "demo" && <p className="rounded-xl bg-lavender px-4 py-2.5 text-[13px] text-[#3d3790]">You are viewing demo data. This panel describes the live ingestion engine, which is not feeding the current view.</p>}
          <section>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-[13px]">
              <Badge tone="blue">{enabled.length} sources enabled</Badge><Badge tone="green">{healthy} healthy</Badge>
              {enabled.filter((x) => x.state === "failing").length > 0 && <Badge tone="red">{enabled.filter((x) => x.state === "failing").length} failing</Badge>}
              {enabled.filter((x) => x.state === "not-configured").length > 0 && <Badge tone="lavender">{enabled.filter((x) => x.state === "not-configured").length} needs credentials</Badge>}
              {enabled.filter((x) => x.state === "degraded" || x.state === "stale").length > 0 && <Badge tone="amber">{enabled.filter((x) => x.state === "degraded" || x.state === "stale").length} degraded or stale</Badge>}
              <span className="text-muted">Last successful refresh: <b className="text-ink">{last?.finished_at ? `${timeAgo(last.finished_at)} (${new Date(last.finished_at).toLocaleTimeString("en-GB")})` : "never"}</b></span>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[13px] font-bold uppercase tracking-[0.08em] text-muted">Latest refresh {job && <span className="font-medium normal-case tracking-normal">· {job.status} · {job.trigger}</span>}</h3>
            {!s ? <p className="text-sm text-muted">No refresh has run yet.</p> : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat k="Articles fetched" v={s.discovered} /><Stat k="New articles" v={s.added} /><Stat k="Updated articles" v={s.updated} /><Stat k="Duplicates removed" v={s.duplicates} />
                <Stat k="Events created" v={s.eventsCreated} /><Stat k="Events updated" v={s.eventsUpdated} /><Stat k="Analysed" v={s.analysed} /><Stat k="Analysis failures" v={s.analysisFailed} />
              </div>
            )}
            {s && s.discovered === 0 && s.failures.length === 0 && <p className="mt-2 text-[12.5px] text-muted">Nothing new was published since the last check, so no articles were fetched. That is a healthy result, not a fault.</p>}
          </section>

          {f && (
            <section>
              <h3 className="mb-1 text-[13px] font-bold uppercase tracking-[0.08em] text-muted">Everything stored (cumulative)</h3>
              <p className="mb-2 text-[12.5px] text-muted">{f.articles.total} articles stored · {f.articles.unique} unique · {f.articles.duplicates} duplicates · {f.events.total} events.</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat k="Directly relevant" v={f.events.priority} hint={`${f.events.critical} critical · ${f.events.important} important`} />
                <Stat k="Emerging (For You)" v={f.events.emerging} hint="company-connected" />
                <Stat k="Discovery (Explore)" v={f.events.discovery} hint="no company link" />
                <Stat k="Filtered as irrelevant" v={f.events.filtered} />
                <Stat k="Insufficient evidence" v={f.events.insufficient} />
                <Stat k="Analysis failures" v={f.events.failed} />
                <Stat k="Pending analysis" v={f.events.pending} />
                <Stat k="Events total" v={f.events.total} hint="direct + emerging + discovery + filtered + other" />
              </div>
            </section>
          )}

          <section>
            <h3 className="mb-1 text-[13px] font-bold uppercase tracking-[0.08em] text-muted">Connectors: health and content yield</h3>
            <p className="mb-2 text-[12.5px] text-muted">Health asks “is the source reachable?”. Yield asks “is it producing articles?”. They are different.</p>
            <div className="divide-y divide-line rounded-xl border border-line">
              {refresh.sources.map((x) => { const y = yieldOf(x); return (
                <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px]">
                  <div className="min-w-0"><div className="font-semibold">{x.name} <span className="font-normal text-muted">· {x.kind}</span></div>
                    {x.lastError && <div className="max-w-[420px] truncate text-xs text-[#9a6410]">{x.lastError}</div>}</div>
                  <div className="flex items-center gap-2"><Badge tone={HEALTH_TONE[x.state] ?? "neutral"}>{HEALTH_LABEL[x.state] ?? x.state}</Badge><Badge tone={y.tone}>{y.label}</Badge></div>
                </div>); })}
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}
