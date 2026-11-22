"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ExternalLink, FileText, Send } from "lucide-react";
import { useNS } from "@/components/Providers";
import { DiscoveryActions, GenerateUpdateButton, ProposalDrawer, StoryActions } from "@/components/story";
import { Badge, Button, Card, ConfidenceMeter, Disclosure, DirectionChip, Empty, ImpactBadge, KindTag, Skeleton, cx, fmtDate, timeAgo } from "@/components/ui";
import { STATUS_LABEL } from "@/lib/pipeline/assumptions";
import { rank } from "@/lib/pipeline/events";
import { ROLE_BY_ID } from "@/lib/seed/company";
import type { EffectKind } from "@/lib/types";

const EFFECT: Record<EffectKind, { label: string; tone: "red" | "amber" | "green" | "blue" | "lavender"; order: number }> = {
  challenges: { label: "Challenges", tone: "red", order: 0 }, pressures: { label: "Puts under pressure", tone: "amber", order: 1 },
  supports: { label: "Supports", tone: "green", order: 2 }, review: { label: "Needs review", tone: "lavender", order: 3 }, informs: { label: "Informs", tone: "blue", order: 4 },
};
const confOrder = { high: 0, medium: 1, low: 2 } as const;

export default function Story() {
  const { id } = useParams<{ id: string }>();
  const { eventById, data, assumptions, state, dispatch, intelLoading } = useNS();
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [allSources, setAllSources] = useState(false);
  const [moreConn, setMoreConn] = useState(false);
  const [q, setQ] = useState("");
  const [thread, setThread] = useState<{ q: string; a: string; grounded: boolean }[]>([]);

  const e = eventById(decodeURIComponent(id));
  if (!e) return intelLoading ? <div className="mx-auto max-w-[820px] space-y-3"><Skeleton className="h-40" /><Skeleton className="h-32" /></div> : <Empty title="Story not found" sub={state.dataMode === "live" ? "It may have aged out of the live window, been filtered, or belongs to the demo data set." : "It isn't part of the demo data set."} />;

  const a = e.analysis;
  const arts = data.articles.filter((x) => e.articleIds.includes(x.id)).sort((x, y) => +new Date(y.publishedAt) - +new Date(x.publishedAt));
  const effects = a.effects.map((x) => ({ ...x, as: assumptions.find((s) => s.id === x.assumptionId)! })).filter((x) => x.as).sort((x, y) => EFFECT[x.effect].order - EFFECT[y.effect].order || confOrder[x.confidence] - confOrder[y.confidence]);
  const epics = data.atlassian.epics.filter((ep) => a.projects.includes(ep.key));
  const rec = a.recommendations[0];
  const lead = arts[0];
  const oneLiner = a.oneLiner ?? a.whyItMatters.split(/(?<=[.!?])\s/)[0];
  const hasValue = (value?: string | null) => !!value && !["none linked", "no linked decision"].includes(value.trim().toLowerCase());
  const horizon = hasValue(a.timeHorizon) ? a.timeHorizon : null;
  const decision = hasValue(a.decision) ? a.decision : null;
  const rk = rank(e, state.role);
  const shownSources = allSources ? arts : arts.slice(0, 3);
  const shownConn = moreConn ? effects : effects.slice(0, 2);
  const related = a.related.map((k) => data.events.find((x) => x.key === k)).filter(Boolean);

  const ask = (question: string) => {
    const text = question.trim();
    if (!text) return;
    const words = text.toLowerCase().split(/\W+/);
    const best = a.qa.map((x) => ({ x, s: x.keywords.filter((k) => words.some((w) => k.includes(w) && w.length > 2)).length + (x.q.toLowerCase() === text.toLowerCase() ? 5 : 0) })).sort((m, n) => n.s - m.s)[0];
    dispatch({ type: "feedback", eventId: e.id, kind: "useful", note: `Asked: ${text}` });
    setThread((t) => [...t, best && best.s > 0 ? { q: text, a: best.x.a, grounded: true } : { q: text, a: "Northstar can't answer that from the evidence attached to this story, and won't guess. Try a suggested question, or ask an owner to investigate.", grounded: false }]);
    setQ("");
  };

  return (
    <div className="mx-auto max-w-[820px]">
      <Link href={e.feed === "explore" ? "/explore" : "/"} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} />Back</Link>

      {/* Header: the answer in five seconds */}
      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          {e.analysisStatus === "insufficient" ? <Badge tone="neutral">Insufficient evidence</Badge> : <><ImpactBadge impact={e.impact} /><DirectionChip direction={a.direction} /><ConfidenceMeter level={a.confidence} /></>}
          {e.origin === "demo" && <Badge tone="lavender">Demo data</Badge>}
        </div>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[32px]">{e.headline}</h1>
        <p className="mt-2 text-[17px] leading-relaxed text-[#2b3a57]">{oneLiner}</p>
        <div className="mt-2 text-[13px] font-medium text-muted">{e.sourceCount} {e.sourceCount === 1 ? "source" : "sources"} · first reported {timeAgo(e.firstSeen, e.origin)} · updated {timeAgo(e.lastUpdated, e.origin)}</div>
      </header>
      {e.analysisStatus === "insufficient" && <p className="mb-4 rounded-xl bg-[#fff6e6] px-4 py-3 text-[13.5px] text-[#7a5410]">{a.interpretationCaveat} Northstar shows this for awareness only and does not draw implications.</p>}

      <div className="space-y-3">
        {/* A */}
        <Disclosure title="What happened" defaultOpen tag={<KindTag kind="fact" label={arts.some((x) => x.sourceType === "primary" || x.sourceType === "regulator") ? "Verified at source" : "Reported by press"} />} id="what">
          <p className="text-[15px] leading-relaxed">{a.whatHappened}</p>
          {lead && e.origin === "live" && <p className="mt-1 text-xs text-muted">Summary from {lead.publisher}{lead.fullTextAvailable ? "" : "; full article not retrieved"}.</p>}
          {(e.location || e.affectedMarkets.length > 0) && <dl className="mt-4 grid gap-3 text-[13px] sm:grid-cols-2">
            {e.location && <div><dt className="ns-eyebrow">Event location</dt><dd className="mt-0.5 font-semibold">{e.location.place}, {e.location.country}{e.location.basis && <span className="font-normal text-muted"> ({e.location.basis === "text" ? "named in coverage" : e.location.basis === "institution" ? "institution's location" : e.location.basis === "entity" ? "company headquarters" : e.location.basis === "source" ? "approximate: publisher's home country" : e.location.basis})</span>}</dd></div>}
            {e.affectedMarkets.length > 0 && <div><dt className="ns-eyebrow">Affected markets</dt><dd className="mt-0.5 font-semibold">{e.affectedMarkets.join(", ")}</dd></div>}
          </dl>}
          <div className="mt-5 text-[13px] font-medium text-muted">Coverage · {arts.length} articles{e.duplicatesRemoved ? ` · ${e.duplicatesRemoved} duplicate removed` : ""}</div>
          <ul className="mt-1 divide-y divide-line">
            {shownSources.map((x) => (
              <li key={x.id} className="flex items-start justify-between gap-4 py-2.5">
                <div className="min-w-0"><div className="text-[14px] font-semibold leading-snug">{x.headline}</div><div className="mt-0.5 text-xs text-muted">{x.publisher} · {x.sourceType} · {fmtDate(x.publishedAt)} · {timeAgo(x.publishedAt, e.origin)}{x.via && <span className="ml-1 rounded bg-[#f1f5fb] px-1.5 py-0.5 font-semibold" title="This link opens the story through Google News, which redirects to the publisher">via {x.via} (redirect link)</span>}</div></div>
                <a href={x.url} target="_blank" rel="noreferrer" aria-label={`Open original at ${x.publisher}`} className="shrink-0 rounded-full p-2 text-cobalt hover:bg-soft"><ExternalLink size={15} /></a>
              </li>
            ))}
          </ul>
          {arts.length > 3 && <button onClick={() => setAllSources((v) => !v)} className="mt-1 text-[13px] font-semibold text-cobalt hover:underline">{allSources ? "Show fewer" : `Show all ${arts.length} sources`}</button>}
          {e.origin === "demo" && <p className="mt-3 rounded-xl bg-[#f6f8fc] px-3 py-2 text-[11.5px] text-muted">Seeded illustrative articles written for the NexusFlow demo; their links open the publisher&apos;s homepage.</p>}
        </Disclosure>

        {/* B */}
        <Disclosure title="Why it matters" defaultOpen tag={<KindTag kind="interpretation" />} id="why">
          <p className="text-[15px] leading-relaxed">{a.whyItMatters}</p>
          {(horizon || decision) && <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
            {horizon && <div><dt className="ns-eyebrow">Time horizon</dt><dd className="mt-0.5 font-semibold">{horizon}</dd></div>}
            {decision && <div><dt className="ns-eyebrow">Decision</dt><dd className="mt-0.5 font-semibold">{decision}</dd></div>}
          </dl>}
          {epics.length > 0 && <p className="mt-3 text-[13px] text-muted">Projects: {epics.map((ep, i) => <span key={ep.key}>{i > 0 && ", "}<a href={ep.url} target="_blank" rel="noreferrer" className="font-semibold text-cobalt hover:underline">{ep.name}</a></span>)}</p>}

          <div className="ns-eyebrow mb-2 mt-5">Company connections</div>
          {effects.length === 0 ? <p className="rounded-xl bg-[#f6f8fc] px-4 py-3 text-[13.5px] text-muted">No direct connection to NexusFlow was found.</p> : (
            <ul className="space-y-2">
              {shownConn.map((x) => (
                <li key={x.assumptionId}>
                  <a href="#evidence" className="flex items-start gap-3 rounded-xl border border-line px-4 py-3 hover:border-cobalt">
                    <Badge tone={EFFECT[x.effect].tone} className="mt-0.5 shrink-0">{EFFECT[x.effect].label}</Badge>
                    <span className="min-w-0 text-[14px] font-medium leading-snug">{x.as.statement}<span className="mt-0.5 block text-xs font-normal text-muted">Owner {x.as.owner} · {STATUS_LABEL[x.as.effectiveStatus]}</span></span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {effects.length > 2 && <button onClick={() => setMoreConn((v) => !v)} className="mt-2 text-[13px] font-semibold text-cobalt hover:underline">{moreConn ? "Show fewer" : `Show ${effects.length - 2} more connection${effects.length - 2 > 1 ? "s" : ""}`}</button>}
          {(a.secondOrder?.length ?? 0) > 0 && (
            <div className="mt-5">
              <div className="ns-eyebrow mb-2 flex items-center gap-2">Possible knock-on effects <Badge tone="neutral">Inference</Badge></div>
              <ul className="space-y-2.5">
                {a.secondOrder!.map((c) => {
                  const start = assumptions.find((s) => s.id === c.assumptionId);
                  return (
                    <li key={c.assumptionId + c.headline} className="rounded-xl border border-line px-4 py-3">
                      <p className="text-[14px] font-semibold leading-snug">{c.headline}</p>
                      <ol className="mt-2 space-y-1.5 border-l-2 border-[#d9e7ff] pl-3.5 text-[13.5px]">
                        {start && <li className="text-muted">Starts from: {start.statement}</li>}
                        {c.hops.map((h, k) => {
                          const as = h.assumptionId ? assumptions.find((s) => s.id === h.assumptionId) : undefined;
                          const ep = h.projectKey ? data.atlassian.epics.find((x) => x.key === h.projectKey) : undefined;
                          return (
                            <li key={k}>
                              <span className="font-medium">{h.consequence}</span>
                              <span className="block text-xs text-muted">{h.mechanism}{(as || ep) && <> · Touches {as ? `${as.id}` : ""}{as && ep ? " and " : ""}{ep ? ep.name : ""}</>}</span>
                            </li>
                          );
                        })}
                      </ol>
                      <p className="mt-2 text-[11.5px] text-muted">AI inference, {c.confidence} confidence. Chained through NexusFlow&apos;s own assumptions and projects; not evidence from the sources.</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Disclosure>

        {/* C */}
        {effects.length > 0 && (
          <Disclosure title="Evidence" summary={`${effects.length} linked assumption${effects.length > 1 ? "s" : ""}`} id="evidence">
            <div className="space-y-5">
              {effects.map(({ as, effect, rationale, confidence }) => {
                const page = data.atlassian.pages.find((p) => p.id === as.pageId);
                return (
                  <div key={as.id} className="rounded-2xl border border-line p-4">
                    <div className="flex flex-wrap items-center gap-2"><Badge tone={EFFECT[effect].tone}>{EFFECT[effect].label}</Badge><span className="text-[14px] font-semibold leading-snug">{as.statement}</span></div>
                    <div className="mt-3"><KindTag kind="internal" />
                      <blockquote className="mt-2 rounded-xl border-l-[3px] border-cobalt bg-[#eef5ff] px-4 py-3 text-[13.5px] leading-relaxed text-[#2b3a57]">“{as.passage}”
                        <footer className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-muted"><FileText size={13} />{as.pageTitle}{page && <a href={page.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-cobalt hover:underline">Open in Confluence <ExternalLink size={11} /></a>}<span>· {as.passageVerified === "live-verified" ? "verified against live page" : as.passageVerified === "changed" ? "SOURCE CHANGED, re-check" : `synced snapshot ${fmtDate(data.atlassian.syncedAt)}`}</span></footer></blockquote></div>
                    <div className="mt-3"><KindTag kind="fact" />
                      <ul className="mt-2 space-y-1">{arts.slice(0, 2).map((x) => <li key={x.id} className="text-[13px]"><a href={x.url} target="_blank" rel="noreferrer" className="font-semibold text-cobalt hover:underline">{x.publisher}</a> <span className="text-muted">· “{x.headline}”</span></li>)}</ul></div>
                    <div className="mt-3"><KindTag kind="interpretation" /><p className="mt-2 text-[13.5px] leading-relaxed">{rationale}</p></div>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted"><ConfidenceMeter level={confidence} /><span>Evidence quality: <b className="text-ink">{a.evidenceQuality}</b></span><span>Owner: <b className="text-ink">{as.owner}</b></span></div>
                    {as.breakCondition && <p className="mt-1.5 text-xs text-muted"><b className="text-ink">Break condition:</b> {as.breakCondition}</p>}
                  </div>
                );
              })}
            </div>
          </Disclosure>
        )}

        {/* D */}
        <Disclosure title="Recommended action" defaultOpen={!!rec} summary={rec ? rec.title : "No recommendation"} tag={rec ? <KindTag kind="recommendation" /> : undefined} id="act">
          {rec ? (
            <div className="rounded-2xl bg-gradient-to-br from-[#fff9ec] to-[#fffdf8] p-5 ring-1 ring-[#f3e3bd]">
              <div className="flex flex-wrap items-center gap-2"><Badge tone="amber">{rec.type.replace("-", " ")}</Badge>{rec.timeframe && <span className="text-xs text-muted">{rec.timeframe}</span>}</div>
              <div className="mt-2 text-[17px] font-semibold leading-snug">{rec.title}</div>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#2b3a57]">{rec.detail}</p>
              <dl className="mt-3 grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
                {rec.ownerHint && <div><dt className="ns-eyebrow">Suggested owner</dt><dd className="font-semibold">{rec.ownerHint}</dd></div>}
                {rec.ifAct && <div><dt className="ns-eyebrow">If we act</dt><dd>{rec.ifAct}</dd></div>}
                {rec.ifNot && <div><dt className="ns-eyebrow">If we don&apos;t</dt><dd>{rec.ifNot}</dd></div>}
              </dl>
              {rec.steps.length > 0 && <ol className="mt-3 list-decimal space-y-1 pl-5 text-[13.5px] leading-relaxed">{rec.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
              {rec.caveats && rec.caveats.length > 0 && <p className="mt-3 text-xs leading-relaxed text-[#7a5410]"><b>Caveats:</b> {rec.caveats.join(" ")}</p>}
              <div className="mt-4"><GenerateUpdateButton event={e} rec={rec} onOpen={setProposalId} /></div>
            </div>
          ) : (
            <p className="rounded-xl bg-[#f6f8fc] px-4 py-3 text-[14px] text-muted">No action is recommended from the current evidence.</p>
          )}
          <p className="ns-eyebrow mb-2 mt-5">Actions</p>
          <StoryActions event={e} />
          {e.feed === "explore" && <><p className="ns-eyebrow mb-2 mt-5">Discovery actions</p><DiscoveryActions event={e} /></>}
          <p className="mt-4 text-xs text-muted">Documents change only after approval.</p>
        </Disclosure>

        <Disclosure title="Analysis limitations and method" summary={`${a.engine ?? "seeded"} · evidence ${a.evidenceQuality}`} id="method">
          <ul className="space-y-1.5 text-[13.5px] leading-relaxed">
            {(a.limitations ?? ["Seeded illustrative analysis authored for the demo; not produced from live reporting."]).map((l) => <li key={l} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7a6df0]" />{l}</li>)}
            <li className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7a6df0]" />{a.evidenceNote}</li>
            <li className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7a6df0]" />Impact is {e.materiality}/100 and does not depend on the {e.articleCount} articles or {e.sourceCount} publishers.</li>
          </ul>
          <details className="mt-4"><summary className="cursor-pointer text-[13px] font-semibold text-cobalt">How this ranked for {ROLE_BY_ID[state.role].short}</summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-5">{([["Relevance", rk.relevance], ["Materiality", rk.materiality], ["Urgency", rk.urgency], ["Role fit", rk.role], ["Strategic", rk.strategic]] as const).map(([l, v]) => <div key={l}><div className="text-[11px] font-semibold text-muted">{l}</div><div className="mt-1 h-1.5 rounded-full bg-[#eef3fb]"><div className="h-1.5 rounded-full bg-cobalt" style={{ width: `${Math.round(v * 100)}%` }} /></div></div>)}</div>
          </details>
        </Disclosure>

        <Disclosure title="Ask a follow-up" summary="Evidence-based answers" id="ask">
          <div className="flex flex-wrap gap-2">{a.qa.map((x) => <button key={x.q} onClick={() => ask(x.q)} className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-semibold text-deep hover:border-cobalt hover:bg-soft">{x.q}</button>)}</div>
          <div className="mt-4 space-y-3">{thread.map((t, i) => (
            <div key={i}><div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-cobalt px-4 py-2.5 text-sm text-white">{t.q}</div>
              <div className={cx("mt-2 max-w-[92%] rounded-2xl rounded-bl-md px-4 py-3 text-[14px] leading-relaxed", t.grounded ? "bg-[#f2f0ff]" : "bg-[#f6f8fc] text-muted")}>{t.a}<div className="mt-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">{t.grounded ? "From attached evidence" : "No grounded answer"}</div></div></div>
          ))}</div>
          <form className="mt-4 flex gap-2" onSubmit={(ev) => { ev.preventDefault(); ask(q); }}>
            <input value={q} onChange={(x) => setQ(x.target.value)} placeholder="Ask about this development…" className="min-w-0 flex-1 rounded-[10px] border border-line bg-white px-3.5 py-2.5 text-sm" aria-label="Ask a follow-up question" />
            <Button type="submit"><Send size={14} />Ask</Button>
          </form>
        </Disclosure>

        {related.length > 0 && (
          <Card className="px-6 py-4"><div className="ns-eyebrow mb-1">Related developments</div>
            <ul>{related.map((r) => r && <li key={r.id}><Link href={`/story/${r.id}`} className="block py-1 text-[14px] font-semibold text-deep hover:underline">{r.headline}</Link></li>)}</ul></Card>
        )}
      </div>
      <ProposalDrawer proposalId={proposalId} onClose={() => setProposalId(null)} />
    </div>
  );
}
