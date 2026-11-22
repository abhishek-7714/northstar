"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Suspense, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, RotateCcw, X, ExternalLink, Globe2, List, CircleHelp } from "lucide-react";
import { useNS } from "@/components/Providers";
import type { GlobeHandle } from "@/components/Globe";
import { CoverageTag } from "@/components/EventCard";
import RefreshBar from "@/components/RefreshBar";
import StoryRow from "@/components/StoryRow";
import { ActionBar } from "@/components/story";
import { Badge, Button, Card, ConfidenceBadge, Empty, ImpactBadge, Skeleton, cx, timeAgo } from "@/components/ui";
import { regionOf } from "@/lib/geo";
import { ROLE_BY_ID } from "@/lib/seed/company";
import { NOW_ISO, type Category, type Impact, type NewsEvent } from "@/lib/types";

const Globe = dynamic(() => import("@/components/Globe"), { ssr: false, loading: () => <div className="grid h-full place-items-center"><Skeleton className="h-[70%] w-[70%] rounded-full" /></div> });

const WINDOWS = [{ k: 24, l: "24h" }, { k: 48, l: "48h" }, { k: 168, l: "7 days" }, { k: 9999, l: "All" }];
const IMPACTS: Impact[] = ["critical", "high", "medium", "low"];

function ExploreInner() {
  const { data, state, tierFeed, intelLoading } = useNS();
  const params = useSearchParams();
  const globeRef = useRef<GlobeHandle>(null);
  const [webgl, setWebgl] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [cats, setCats] = useState<Category[]>([]);
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const [win, setWin] = useState(9999);
  const [showFiltered, setShowFiltered] = useState(params.get("filtered") === "1");
  const role = ROLE_BY_ID[state.role];

  const hiddenByUser = useMemo(() => new Set(state.feedback.filter((f) => f.kind === "dismiss" || f.kind === "irrelevant").map((f) => f.eventId)), [state.feedback]);
  const allVisible = useMemo(
    () => data.events.filter((e) => (e.feed !== "filtered" || showFiltered) && !hiddenByUser.has(e.id)),
    [data.events, showFiltered, hiddenByUser],
  );
  const filtered = useMemo(
    () =>
      allVisible.filter((e) => {
        if (cats.length && !cats.includes(e.category)) return false;
        if (impacts.length && !impacts.includes(e.impact)) return false;
        if (win < 9999 && (+new Date(NOW_ISO) - +new Date(e.lastUpdated)) / 3600_000 > win) return false;
        if (country && !(e.location?.country === country || e.affectedMarkets.includes(regionOf(country)))) return false;
        return true;
      }),
    [allVisible, cats, impacts, win, country],
  );
  const sel = filtered.find((e) => e.id === selected) ?? null;
  const discoveries = tierFeed("discovery");
  const categories = [...new Set(data.events.filter((e) => e.feed !== "filtered").map((e) => e.category))];

  const pick = (id: string | null) => {
    setSelected(id);
    const e = data.events.find((x) => x.id === id);
    if (e) if (e.location) globeRef.current?.flyTo(e.location.lat, e.location.lng, 2.7);
  };
  const toggle = <T,>(arr: T[], v: T, set: (x: T[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const reset = () => { setSelected(null); setCountry(null); globeRef.current?.reset(); };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="ns-eyebrow mb-1.5">Explore · {role.short} lens</div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[32px]">What else is happening?</h1>
        </div>
        <div className="flex flex-col items-end gap-3 text-xs">
          <RefreshBar />
          {state.dataMode === "demo" && <button onClick={() => setShowFiltered((v) => !v)} aria-pressed={showFiltered} className={cx("rounded-full border px-3 py-1.5 font-semibold", showFiltered ? "border-cobalt bg-soft text-deep" : "border-line bg-white text-muted")}>
            {showFiltered ? "Showing" : "Show"} filtered-out events ({data.pipeline.stats.filtered})
          </button>}
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Topic filter">
          <span className="ns-eyebrow mr-1">Topic</span>
          {categories.map((c) => <button key={c} onClick={() => toggle(cats, c, setCats)} aria-pressed={cats.includes(c)} className={cx("rounded-full border px-3 py-1 text-xs font-semibold transition-colors", cats.includes(c) ? "border-cobalt bg-cobalt text-white" : "border-line bg-white text-muted hover:border-cobalt hover:text-ink")}>{c}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Impact filter">
          <span className="ns-eyebrow mr-1">Impact</span>
          {IMPACTS.map((i) => <button key={i} onClick={() => toggle(impacts, i, setImpacts)} aria-pressed={impacts.includes(i)} className={cx("rounded-full border px-3 py-1 text-xs font-semibold capitalize", impacts.includes(i) ? "border-cobalt bg-cobalt text-white" : "border-line bg-white text-muted hover:border-cobalt")}>{i}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Date filter">
          <span className="ns-eyebrow mr-1">Date</span>
          {WINDOWS.map((w) => <button key={w.k} onClick={() => setWin(w.k)} aria-pressed={win === w.k} className={cx("rounded-full border px-3 py-1 text-xs font-semibold", win === w.k ? "border-cobalt bg-cobalt text-white" : "border-line bg-white text-muted hover:border-cobalt")}>{w.l}</button>)}
        </div>
        {country && <span className="inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 text-xs font-semibold text-deep">Region: {country} ({regionOf(country)})<button onClick={() => setCountry(null)} aria-label="Clear region"><X size={12} /></button></span>}
      </div>

      {/* Globe + panel */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="relative h-[560px] overflow-hidden rounded-[28px] border border-white/80 bg-[radial-gradient(ellipse_at_50%_45%,#ffffff_0%,#eaf2ff_55%,#dbe8ff_100%)] shadow-[0_20px_60px_rgba(34,66,120,0.12)] sm:h-[clamp(580px,calc(100vh-200px),820px)]">
          {webgl ? (
            <Globe ref={globeRef} events={filtered.filter((e) => !!e.location)} selectedId={selected} selectedCountry={country} now={NOW_ISO} onSelectEvent={pick} onSelectCountry={(c) => { setCountry(c); setSelected(null); }} onUnsupported={() => setWebgl(false)} />
          ) : (
            <div className="grid h-full place-items-center p-8 text-center">
              <div><Globe2 className="mx-auto mb-3 text-cobalt" size={36} /><div className="font-semibold">3D globe unavailable on this device</div><p className="mt-1 max-w-sm text-sm text-muted">WebGL isn&apos;t available, so Northstar shows the same events as a list. All filtering and event panels still work.</p></div>
            </div>
          )}

          {/* Controls */}
          {webgl && (
            <div className="absolute right-4 top-4 flex flex-col gap-1.5">
              <Button variant="secondary" size="sm" aria-label="Zoom in" onClick={() => globeRef.current?.zoom(0.8)}><Plus size={15} /></Button>
              <Button variant="secondary" size="sm" aria-label="Zoom out" onClick={() => globeRef.current?.zoom(1.25)}><Minus size={15} /></Button>
              <Button variant="secondary" size="sm" aria-label="Return to global view" onClick={reset}><RotateCcw size={14} /></Button>
            </div>
          )}
          {/* Compact map key; the globe remains unobstructed until someone asks for it. */}
          <div className="absolute bottom-4 left-4 z-10">
            <button type="button" aria-expanded={legendOpen} aria-controls="globe-map-key" onClick={() => setLegendOpen((open) => !open)} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-muted hover:text-ink">
              <CircleHelp size={14} />Map key
            </button>
            {legendOpen && <div id="globe-map-key" className="absolute bottom-11 left-0 w-[230px] rounded-2xl border border-line bg-white p-3.5 text-[12px] leading-snug">
              <div className="mb-2 font-semibold text-ink">Map key</div>
              <div className="mb-1.5 flex items-center gap-2"><span className="flex gap-1">{(["critical", "high", "medium", "low"] as Impact[]).map((i) => <span key={i} className="h-2.5 w-2.5 rounded-full" style={{ background: { critical: "#d95766", high: "#e5a23b", medium: "#3567f6", low: "#8aa0c8" }[i] }} />)}</span><span>Colour shows impact</span></div>
              <div className="mb-1.5">Ring shows article volume</div>
              <div className="mb-1.5">Brightness shows recency</div>
              <div className="text-muted">Pulse marks critical events · drag to rotate · scroll to zoom</div>
            </div>}
          </div>
          <div className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-muted">{filtered.filter((e) => e.location).length} mapped · {filtered.filter((e) => !e.location).length} unlocated</div>
        </div>

        <div className="lg:max-h-[600px] lg:overflow-y-auto ns-scroll">
          <AnimatePresence mode="wait">
            {sel ? (
              <motion.div key={sel.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.28 }}>
                <EventPanel e={sel} onClose={() => setSelected(null)} />
              </motion.div>
            ) : (
              <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Card className="p-4">
                  <div className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold"><List size={15} className="text-cobalt" />{country ? `Events for ${country}` : "Events on the globe"}</div>
                  {filtered.length === 0 ? <p className="p-3 text-sm text-muted">No events match these filters.</p> : (
                    <ul className="space-y-1">
                      {filtered.sort((a, b) => b.materiality - a.materiality).map((e) => (
                        <li key={e.id}>
                          <button onClick={() => pick(e.id)} className="w-full rounded-xl p-3 text-left transition-colors hover:bg-soft">
                            <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: e.feed === "filtered" ? "#c3cddd" : { critical: "#d95766", high: "#e5a23b", medium: "#3567f6", low: "#8aa0c8" }[e.impact] }} /><span className="text-[11px] font-bold uppercase tracking-wide text-muted">{e.location?.place ?? "Location not determined"} · {e.feed === "filtered" ? "Filtered out" : e.feed === "for-you" ? "For You" : "Explore"}</span></div>
                            <div className="mt-0.5 text-[13.5px] font-semibold leading-snug">{e.headline}</div>
                            <div className="mt-1 text-[11px] text-muted">{e.articleCount} articles · {e.sourceCount} sources · {e.impact} impact</div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Curated discovery feed */}
      <section className="mt-12" aria-label="Curated discoveries">
          <div className="mb-5">
          <h2 className="text-[24px] font-semibold tracking-[-0.02em]">Discoveries for {role.short} <span className="text-[16px] font-semibold text-muted">· {discoveries.length}</span></h2>
        </div>
        {intelLoading ? <Skeleton className="h-32" /> : discoveries.length === 0 ? <Empty title="Nothing to discover right now" sub={state.dataMode === "live" ? "No emerging development currently meets Explore's evidence bar (a primary source or two independent publishers)." : undefined} /> : (
          <div className="space-y-3">
            {discoveries.map((e) => <StoryRow key={e.id} event={e} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function EventPanel({ e, onClose }: { e: NewsEvent; onClose: () => void }) {
  const { data } = useNS();
  const a = e.analysis;
  const arts = data.articles.filter((x) => e.articleIds.includes(x.id));
  const related = a.related.map((k) => data.events.find((x) => x.key === k)).filter(Boolean) as NewsEvent[];
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap gap-1.5"><Badge tone="lavender">{a.category}</Badge><ImpactBadge impact={e.impact} />{e.feed === "filtered" && <Badge tone="neutral">Filtered out: no relevance</Badge>}</div>
        <button onClick={onClose} aria-label="Close event panel" className="rounded-full p-1.5 text-muted hover:bg-soft"><X size={16} /></button>
      </div>
      <h3 className="mt-3 text-[19px] font-semibold leading-snug tracking-[-0.01em]">{e.headline}</h3>
      <p className="mt-2 text-[14px] leading-relaxed text-[#2b3a57]">{e.summary}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-[12.5px]">
        <div className="rounded-xl bg-[#f6f9ff] p-3"><dt className="ns-eyebrow">Event location</dt><dd className="mt-1 font-semibold">{e.location ? `${e.location.place}, ${e.location.country}${e.location.basis === "source" ? " (approx.)" : e.location.basis === "entity" ? " (company HQ)" : ""}` : "Not determined"}</dd></div>
        <div className="rounded-xl bg-[#f6f9ff] p-3"><dt className="ns-eyebrow">Affected markets</dt><dd className="mt-1 font-semibold">{e.affectedMarkets.length ? e.affectedMarkets.join(", ") : "Not determined"}</dd></div>
        <div className="rounded-xl bg-[#f6f9ff] p-3"><dt className="ns-eyebrow">Coverage</dt><dd className="mt-1 font-semibold">{e.articleCount} {e.articleCount === 1 ? "article" : "articles"} · {e.sourceCount} independent {e.sourceCount === 1 ? "source" : "sources"}</dd></div>
        <div className="rounded-xl bg-[#f6f9ff] p-3"><dt className="ns-eyebrow">Impact</dt><dd className="mt-1 font-semibold capitalize">{e.impact} ({e.materiality}/100)</dd></div>
      </dl>
      <div className="mt-4"><div className="ns-eyebrow mb-1.5">Publishers · {timeAgo(e.lastUpdated)}</div>
        <ul className="space-y-1">{arts.slice(0, 6).map((x) => <li key={x.id} className="flex items-center justify-between gap-2 text-[12.5px]"><span className="min-w-0 truncate"><b>{x.publisher}</b> <span className="text-muted">· {x.sourceType}</span></span><a href={x.url} target="_blank" rel="noreferrer" aria-label={`Open ${x.publisher}`} className="text-cobalt"><ExternalLink size={13} /></a></li>)}</ul>
        {arts.length > 6 && <div className="mt-1 text-xs text-muted">+{arts.length - 6} more in the full story</div>}
      </div>
      {a.implications.length > 0 && <div className="mt-4"><div className="ns-eyebrow mb-1.5">Potential implications <span className="normal-case text-[#4a43b8]">(AI interpretation)</span></div><ul className="space-y-1.5">{a.implications.slice(0, 3).map((x) => <li key={x} className="text-[13px] leading-snug text-[#2b3a57]">• {x}</li>)}</ul></div>}
      {related.length > 0 && <div className="mt-4"><div className="ns-eyebrow mb-1.5">Related developments</div><ul>{related.map((r) => <li key={r.id}><Link href={`/story/${r.id}`} className="block rounded-lg py-1 text-[13px] font-semibold text-deep hover:underline">{r.headline}</Link></li>)}</ul></div>}
      <div className="mt-4 flex items-center justify-between"><ConfidenceBadge level={a.confidence} /><CoverageTag e={e} /></div>
      <div className="mt-4 flex gap-2"><Link href={`/story/${e.id}`} className="flex-1 rounded-[10px] bg-cobalt px-4 py-2.5 text-center text-sm font-semibold text-white shadow-[0_6px_16px_rgba(53,103,246,0.28)] hover:bg-deep">Open full story</Link></div>
      <div className="mt-3 border-t border-line pt-3"><ActionBar event={e} compact /></div>
    </Card>
  );
}

export default function Explore() {
  return <Suspense fallback={<Skeleton className="h-[600px]" />}><ExploreInner /></Suspense>;
}
