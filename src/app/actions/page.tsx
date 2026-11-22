"use client";

import Link from "next/link";
import { useState } from "react";
import { useNS } from "@/components/Providers";
import { Diff, GenerateUpdateButton, ProposalDrawer } from "@/components/story";
import { Badge, Button, Card, Empty, SectionTitle, cx, fmtDate, timeAgo } from "@/components/ui";
import type { RecType } from "@/lib/types";

const TABS = ["Proposed updates", "Recommendations", "Assigned & opportunities", "Corrections", "Audit log"] as const;
const REC_TONE: Record<RecType, "red" | "blue" | "amber" | "green"> = { reconsider: "red", improve: "blue", investigate: "amber", "explore-opportunity": "green", monitor: "blue" };

export default function Actions() {
  const { state, data, eventById } = useNS();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Proposed updates");
  const [open, setOpen] = useState<string | null>(null);
  const pending = state.proposals.filter((p) => p.status === "proposed");
  const recs = data.events.filter((e) => e.feed !== "filtered").flatMap((e) => e.analysis.recommendations.map((r) => ({ e, r })));
  const tasks = state.feedback.filter((f) => ["assign", "agenda", "investigate", "connect", "opportunity", "assess"].includes(f.kind));

  return (
    <div>
      <SectionTitle eyebrow="Actions & recommendations" title="Proposed, never imposed" sub="Northstar drafts changes and next steps. Nothing is written to your documents or sent to anyone until you approve it." />
      <div role="tablist" className="mb-6 flex flex-wrap gap-1 rounded-[20px] border border-line bg-white/80 p-1 sm:inline-flex sm:rounded-full">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx("rounded-full px-4 py-2 text-sm font-semibold", tab === t ? "bg-cobalt text-white shadow" : "text-muted hover:text-ink")}>{t}{t === "Proposed updates" && pending.length > 0 ? ` (${pending.length})` : ""}</button>)}
      </div>

      {tab === "Proposed updates" && (state.proposals.length === 0 ? (
        <Empty title="No proposed updates yet" sub="Open a story and choose “Generate proposed update”. Try the OpenAI price-cut story." />
      ) : (
        <div className="space-y-4">
          {state.proposals.map((p) => (
            <Card key={p.id} className="p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2"><Badge tone={p.status === "proposed" ? "amber" : p.status === "rejected" ? "red" : "green"}>{p.status === "proposed" ? "Awaiting decision" : p.status === "rejected" ? "Rejected" : p.status === "edited-approved" ? "Approved with edits" : "Approved"}</Badge><span className="text-sm font-semibold">{p.pageTitle}</span><span className="text-xs text-muted">· drafted {timeAgo(p.createdAt)}</span></div>
              <Diff before={p.before} after={p.after} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => setOpen(p.id)}>{p.status === "proposed" ? "Review & decide" : "View"}</Button>
                <Link href={`/story/${p.eventId}`} className="text-xs font-semibold text-cobalt hover:underline">Open source story</Link>
              </div>
            </Card>
          ))}
        </div>
      ))}

      {tab === "Recommendations" && (
        <div className="grid gap-4 md:grid-cols-2">
          {recs.map(({ e, r }) => (
            <Card key={e.id + r.title} className="flex flex-col p-5">
              <div className="mb-2 flex items-center gap-2"><Badge tone={REC_TONE[r.type]}>{r.type.replace("-", " ")}</Badge>{r.ownerHint && <span className="text-xs text-muted">{r.ownerHint}</span>}</div>
              <div className="text-[15.5px] font-semibold leading-snug">{r.title}</div>
              <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-muted">{r.detail}</p>
              <div className="mt-3 text-xs text-muted">From: <Link className="font-semibold text-cobalt hover:underline" href={`/story/${e.id}`}>{e.headline}</Link></div>
              <div className="mt-3 flex gap-2"><GenerateUpdateButton event={e} rec={r} onOpen={setOpen} size="sm" /><Link href={`/story/${e.id}`} className="rounded-[10px] border border-line px-3 py-1.5 text-xs font-semibold hover:border-cobalt">Open story</Link></div>
            </Card>
          ))}
        </div>
      )}

      {tab === "Assigned & opportunities" && (tasks.length === 0 ? <Empty title="Nothing assigned yet" sub="Assign actions, add stories to the leadership agenda, or create opportunities from Explore." /> : (
        <Card className="divide-y divide-line">
          {tasks.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <div className="min-w-0"><div className="flex items-center gap-2"><Badge tone="blue">{t.kind}</Badge><span className="text-sm font-semibold">{t.note ?? t.kind}</span></div><Link href={`/story/${t.eventId}`} className="mt-1 block truncate text-xs text-muted hover:text-cobalt">{eventById(t.eventId)?.headline}</Link></div>
              <span className="text-xs text-muted">{fmtDate(t.at)}</span>
            </div>
          ))}
        </Card>
      ))}

      {tab === "Corrections" && (state.corrections.length === 0 ? <Empty title="No corrections recorded" sub="Use “Correct” on any story to challenge relevance, interpretation, sources or company context." /> : (
        <Card className="divide-y divide-line">{state.corrections.map((c) => <div key={c.id} className="px-5 py-3.5"><div className="flex items-center gap-2"><Badge tone="lavender">{c.target}</Badge><Badge tone="green">Recorded</Badge></div><p className="mt-1 text-sm">{c.note}</p>{c.eventId && <Link href={`/story/${c.eventId}`} className="text-xs text-muted hover:text-cobalt">{eventById(c.eventId)?.headline}</Link>}</div>)}</Card>
      ))}

      {tab === "Audit log" && (state.audit.length === 0 ? <Empty title="No consequential actions yet" /> : (
        <Card className="divide-y divide-line">{state.audit.map((a) => <div key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm"><div><b>{a.actor}</b> · {a.action} · <span className="text-muted">{a.target}</span>{a.detail && <div className="text-xs text-muted">{a.detail}</div>}</div><span className="text-xs text-muted">{new Date(a.at).toLocaleString("en-GB")}</span></div>)}</Card>
      ))}
      <ProposalDrawer proposalId={open} onClose={() => setOpen(null)} />
    </div>
  );
}
