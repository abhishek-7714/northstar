"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useNS } from "@/components/Providers";
import RefreshBar from "@/components/RefreshBar";
import StoryRow from "@/components/StoryRow";
import EmergingRow from "@/components/EmergingRow";
import { Skeleton, Empty, Badge, cx } from "@/components/ui";
import { ROLE_BY_ID } from "@/lib/seed/company";

type Filter = "all" | "critical" | "important" | "emerging";

export default function ForYou() {
  const { state, tierFeed, data, intelLoading, intelError, dispatch } = useNS();
  const role = ROLE_BY_ID[state.role];
  const [filter, setFilter] = useState<Filter>("all");
  const [emergingOpen, setEmergingOpen] = useState(false);

  // One source of truth: every count below is the length of the list that is rendered under it.
  const critical = tierFeed("critical");
  const important = tierFeed("important");
  const emerging = tierFeed("emerging");
  const discovery = tierFeed("discovery");
  const live = state.dataMode === "live";
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const priority = filter === "critical" ? critical : filter === "important" ? important : filter === "emerging" ? [] : [...critical, ...important];
  const showEmerging = filter === "all" || filter === "emerging";
  const emergingExpanded = filter === "emerging" || emergingOpen;
  const nothing = critical.length + important.length + emerging.length === 0;

  const chips: [Filter, string, number][] = [["all", "All relevant", critical.length + important.length + emerging.length], ["critical", "Critical", critical.length], ["important", "Important", important.length], ["emerging", "Emerging", emerging.length]];

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="ns-eyebrow mb-1.5">{live ? today : "22 November 2026 · demo data"} · {role.short}</div>
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em] sm:text-[32px]">Good morning, {role.person.split(" ")[0]}.</h1>
          <p className="mt-2 text-[16px] text-muted" aria-live="polite">
            {intelLoading ? "Reading the overnight news…" : nothing ? "Nothing needs your attention right now." : <><b className="font-semibold text-ink">{critical.length} critical</b> · <b className="font-semibold text-ink">{important.length} important</b> · <b className="font-semibold text-ink">{emerging.length} emerging</b></>}
          </p>
        </div>
        <RefreshBar />
      </div>

      {!intelLoading && !intelError && (
        <div role="group" aria-label="Filter developments" className="mb-4 flex flex-wrap gap-1.5">
          {chips.map(([k, label, n]) => (
            <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={cx("rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors", filter === k ? "border-cobalt bg-cobalt text-white" : "border-line bg-white text-muted hover:border-cobalt hover:text-ink")}>
              {label} <span className={cx("ml-1 tabular-nums", filter === k ? "text-white/80" : "text-muted/70")}>{n}</span>
            </button>
          ))}
        </div>
      )}

      {intelLoading ? (
        <div className="space-y-3"><Skeleton className="h-32" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
      ) : intelError ? (
        <Empty title="Couldn't load intelligence" sub={`${intelError}. Nothing is shown rather than showing stale or unverified stories.`} />
      ) : nothing ? (
        <div className="ns-card px-6 py-12 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-soft text-cobalt">★</div>
          <div className="text-base font-semibold">{live ? "No development is relevant to NexusFlow right now" : "You're all caught up"}</div>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">{live ? `Northstar checks live sources every 10 minutes and only shows what connects to NexusFlow. ${discovery.length} broader discoveries are in Explore.` : "Nothing new clears Northstar's relevance gate for your role."}</p>
          <div className="mt-4 flex justify-center gap-2 text-sm">
            <Link href="/explore" className="rounded-[10px] bg-cobalt px-4 py-2 font-semibold text-white">Open Explore</Link>
            {live && <button onClick={() => dispatch({ type: "setMode", mode: "demo" })} className="rounded-[10px] border border-line bg-white px-4 py-2 font-semibold text-ink hover:border-cobalt">View demo data</button>}
          </div>
        </div>
      ) : (
        <>
          {filter !== "emerging" && (
            <section aria-label="Priority developments">
              <div className="mb-2 flex items-baseline justify-between"><h2 className="text-[17px] font-semibold tracking-[-0.01em]">Priority developments <span className="ml-1 text-[14px] font-medium text-muted">{priority.length}</span></h2></div>
              {priority.length === 0 ? (
                <p className="ns-card px-5 py-4 text-[14px] text-muted">{filter === "all" ? "No priority developments. Nothing directly material to NexusFlow has been reported." : `No ${filter} developments.`}</p>
              ) : (
                <div className="space-y-3">{priority.map((e, i) => <StoryRow key={e.id} event={e} lead={i === 0 && filter === "all"} />)}</div>
              )}
            </section>
          )}

          {showEmerging && (
            <section aria-label="Emerging developments" className={filter === "emerging" ? "" : "mt-7"}>
              <button type="button" onClick={() => setEmergingOpen((o) => !o)} aria-expanded={emergingExpanded} disabled={filter === "emerging"} className="mb-2 flex w-full items-center justify-between text-left disabled:cursor-default">
                <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Emerging developments <span className="ml-1 text-[14px] font-medium text-muted">{emerging.length}</span></h2>
                {filter !== "emerging" && emerging.length > 0 && <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-cobalt">{emergingOpen ? "Hide" : `Show all ${emerging.length}`}<ChevronDown size={15} className={cx("transition-transform", emergingOpen && "rotate-180")} /></span>}
              </button>
              {emerging.length === 0 ? <p className="ns-card px-5 py-4 text-[14px] text-muted">No emerging developments right now.</p> : emergingExpanded ? (
                <div className="ns-card divide-y divide-line overflow-hidden">{emerging.map((e) => <EmergingRow key={e.id} event={e} />)}</div>
              ) : (
                <div className="ns-card overflow-hidden"><EmergingRow event={emerging[0]} />{emerging.length > 1 && <button onClick={() => setEmergingOpen(true)} className="w-full border-t border-line px-5 py-2.5 text-left text-[13px] font-semibold text-cobalt hover:bg-soft">+ {emerging.length - 1} more emerging</button>}</div>
              )}
            </section>
          )}

          <p className="mt-6 text-center text-xs text-muted">
            {discovery.length > 0 && <Link href="/explore" className="font-semibold text-cobalt hover:underline">{discovery.length} broader discoveries in Explore</Link>}{!live && <Badge tone="lavender" className="ml-2">Seeded illustrative stories</Badge>}
          </p>
        </>
      )}
    </div>
  );
}
