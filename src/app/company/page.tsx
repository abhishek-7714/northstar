"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, Pencil, RotateCcw, ShieldCheck, Plus, X } from "lucide-react";
import { useNS } from "@/components/Providers";
import { Badge, Button, Card, SectionTitle, cx, fmtDate, statusTone } from "@/components/ui";
import { COMPANY } from "@/lib/seed/company";
import { STATUS_LABEL } from "@/lib/pipeline/assumptions";
import type { AssumptionStatus } from "@/lib/types";

const TABS = ["Profile", "Assumptions", "Projects", "Documents"] as const;

function ListEditor({ field, base, label }: { field: string; base: string[]; label: string }) {
  const { state, dispatch, toast } = useNS();
  const edited = state.profileEdits[field] as string[] | undefined;
  const items = edited ?? base;
  const [v, setV] = useState("");
  return (
    <div>
      <div className="mb-2 flex items-center justify-between"><div className="ns-eyebrow">{label}</div>{edited && <button onClick={() => { dispatch({ type: "profileReset", field }); toast("Reverted to Northstar's research"); }} className="inline-flex items-center gap-1 text-[11px] font-semibold text-cobalt"><RotateCcw size={11} />Revert</button>}</div>
      <div className="flex flex-wrap gap-2">
        {items.map((x) => (
          <span key={x} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-medium">
            {x}<button aria-label={`Remove ${x}`} onClick={() => dispatch({ type: "profileEdit", field, value: items.filter((i) => i !== x) })} className="text-muted hover:text-critical"><X size={12} /></button>
          </span>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { dispatch({ type: "profileEdit", field, value: [...items, v.trim()] }); setV(""); toast(`Added “${v.trim()}”`); } }} className="inline-flex items-center gap-1">
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Add…" aria-label={`Add to ${label}`} className="w-28 rounded-full border border-dashed border-[#c3d3ee] bg-transparent px-3 py-1.5 text-[13px]" />
          <button type="submit" aria-label="Add" className="grid h-7 w-7 place-items-center rounded-full bg-soft text-cobalt"><Plus size={14} /></button>
        </form>
      </div>
    </div>
  );
}

function Profile() {
  const { state, dispatch, toast } = useNS();
  const desc = (state.profileEdits.description as string) ?? COMPANY.description;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(desc);
  useEffect(() => setDraft(desc), [desc]);
  const f = COMPANY.financials;
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-5">
        <Card className="p-6">
          <div className="mb-3 flex items-start justify-between gap-3"><div><div className="ns-eyebrow mb-1">Northstar&apos;s current understanding</div><h2 className="text-xl font-semibold">NexusFlow</h2></div>
            <div className="flex gap-2"><Badge tone="lavender">Fictional demo company</Badge>{!editing && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil size={13} />Edit</Button>}</div></div>
          {editing ? (
            <div><textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} className="w-full rounded-xl border border-cobalt p-3 text-[15px]" />
              <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => { dispatch({ type: "profileEdit", field: "description", value: draft }); setEditing(false); toast("Company description updated"); }}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>{state.profileEdits.description !== undefined && <Button size="sm" variant="ghost" onClick={() => { dispatch({ type: "profileReset", field: "description" }); setEditing(false); }}>Revert</Button>}</div></div>
          ) : <p className="text-[15.5px] leading-relaxed text-[#2b3a57]">{desc}</p>}
          <p className="mt-3 text-xs text-muted">Generated from public research and connected sources. Your edits are kept separately and never overwritten. Northstar may suggest updates but won&apos;t change verified facts silently.</p>
        </Card>
        <Card className="space-y-6 p-6">
          <ListEditor field="products" label="Products and services" base={COMPANY.products.map((p) => p.name)} />
          <ListEditor field="industries" label="Customer segments" base={COMPANY.industries} />
          <ListEditor field="markets" label="Markets and geographies" base={COMPANY.markets} />
          <ListEditor field="competitors" label="Competitors" base={COMPANY.competitors.map((c) => c.name)} />
          <ListEditor field="vendors" label="Vendors and dependencies" base={COMPANY.vendors.map((c) => `${c.name} · ${c.role}`)} />
          <ListEditor field="tech" label="Technology" base={COMPANY.technology} />
        </Card>
      </div>
      <div className="space-y-5">
        <Card className="p-6">
          <div className="ns-eyebrow mb-3">Strategic priorities, FY2027</div>
          <ol className="space-y-3">{COMPANY.priorities.map((p) => <li key={p.rank} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-soft text-sm font-bold text-deep">{p.rank}</span><div><div className="text-[14.5px] font-semibold">{p.name}</div><div className="text-xs text-muted">{p.project ? `Project ${p.project}` : "No single project"}{p.details ? ` · ${p.details.join(", ")}` : ""}</div></div></li>)}</ol>
          <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-muted"><ShieldCheck size={13} />Priorities are changed only by you.</p>
        </Card>
        <Card className="p-6">
          <div className="ns-eyebrow mb-3">Illustrative planning figures</div>
          <dl className="grid grid-cols-2 gap-3 text-[13px]">
            {[["ARR FY2026", `$${f.arr_fy2026_usd_m}M`], ["ARR target FY2027", `$${f.arr_fy2027_target_usd_m}M`], ["Gross margin plan", `${f.gross_margin_fy2027_pct}%`], ["Cash / runway", `$${f.cash_usd_m}M · ~${f.runway_months_approx} mo`], ["People", `${f.people} → ${f.people_fy2027_target}`], ["Series C target", `$${f.series_c_target_usd_m}M · 15 Feb 2027`], ["Revenue mix", "91% USD · 9% EUR"], ["Eng/support cost", `~INR ${f.engineering_support_cost_inr_crore_annual_approx} crore/yr`]].map(([k, v]) => <div key={k} className="rounded-xl bg-[#f6f9ff] p-3"><dt className="text-[11px] font-semibold text-muted">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>)}
          </dl>
          <p className="mt-3 text-[11px] text-muted">Seeded, fictional, illustrative. Used for context, never to fabricate impact figures.</p>
        </Card>
        <Card className="p-6"><div className="ns-eyebrow mb-3">Leadership</div><ul className="space-y-1.5 text-[13.5px]">{COMPANY.leadership.map((l) => <li key={l.name} className="flex justify-between"><b>{l.name}</b><span className="text-muted">{l.role}</span></li>)}</ul></Card>
      </div>
    </div>
  );
}

function Assumptions() {
  const { assumptions, data, dispatch, toast, state } = useNS();
  const [filter, setFilter] = useState<AssumptionStatus | "all">("all");
  const list = assumptions.filter((a) => filter === "all" || a.effectiveStatus === filter);
  const order: AssumptionStatus[] = ["broken", "under-pressure", "review-needed", "holding"];
  list.sort((a, b) => order.indexOf(a.effectiveStatus) - order.indexOf(b.effectiveStatus));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(["all", ...order] as const).map((s) => <button key={s} onClick={() => setFilter(s)} aria-pressed={filter === s} className={cx("rounded-full border px-3.5 py-1.5 text-xs font-semibold", filter === s ? "border-cobalt bg-cobalt text-white" : "border-line bg-white text-muted hover:border-cobalt")}>{s === "all" ? `All (${assumptions.length})` : `${STATUS_LABEL[s]} (${assumptions.filter((a) => a.effectiveStatus === s).length})`}</button>)}
      </div>
      <div className="space-y-4">
        {list.map((a) => {
          const page = data.atlassian.pages.find((p) => p.id === a.pageId);
          const epic = data.atlassian.epics.find((e) => e.key === a.project);
          return (
            <div key={a.id} id={a.id} className="scroll-mt-28"><Card className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(a.effectiveStatus)}>{STATUS_LABEL[a.effectiveStatus]}</Badge>
                {a.assessedStatus !== a.effectiveStatus && <Badge tone="neutral">Northstar assessed: {STATUS_LABEL[a.assessedStatus]}</Badge>}
                {a.kind === "implicit" ? <Badge tone="lavender">Inferred by Northstar</Badge> : <Badge tone="blue">Stated in source</Badge>}
                <span className="text-xs text-muted">{a.id} · Owner <b className="text-ink">{a.owner}</b> · {a.project}{epic ? ` ${epic.name}` : ""}</span>
              </div>
              <p className="mt-2.5 text-[15.5px] font-semibold leading-snug">{a.statement}</p>
              <blockquote className="mt-3 rounded-xl border-l-[3px] border-cobalt bg-[#eef5ff] px-4 py-3 text-[13px] leading-relaxed text-[#2b3a57]">“{a.passage}”
                <footer className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">{a.pageTitle}{page && <a className="inline-flex items-center gap-1 font-semibold text-cobalt" href={page.url} target="_blank" rel="noreferrer">Confluence <ExternalLink size={11} /></a>}· last reviewed {fmtDate(a.lastReviewed)} · {a.passageVerified === "live-verified" ? "verified live" : "from synced snapshot"}</footer></blockquote>
              <div className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-2">
                {a.dependency && <div><b className="text-ink">Dependency:</b> {a.dependency}</div>}
                {a.breakCondition && <div><b className="text-ink">Break condition:</b> {a.breakCondition}</div>}
              </div>
              {a.evidence.length > 0 && <div className="mt-3 space-y-2">{a.evidence.map((ev) => <Link key={ev.eventId} href={`/story/${ev.eventId}`} className="block rounded-xl bg-[#f2f0ff] px-4 py-2.5 text-[13px] leading-snug hover:ring-1 hover:ring-[#8d83f5]"><b className="capitalize">{ev.effect}</b> · {ev.headline}<span className="mt-0.5 block text-xs text-muted">{ev.rationale}</span></Link>)}</div>}
              {a.humanDecision && <p className="mt-3 rounded-xl bg-[#fff6e6] px-4 py-2 text-xs text-[#7a5410]"><b>Human decision:</b> {a.humanDecision}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => { dispatch({ type: "ownerRespond", notificationId: `manual-${a.id}`, assumptionId: a.id, response: "holds", note: "Confirmed from Company view" }); toast("Marked as still holding (recorded as a human decision)"); }}>Still holds</Button>
                <Button size="sm" variant="secondary" onClick={() => { dispatch({ type: "ownerRespond", notificationId: `manual-${a.id}`, assumptionId: a.id, response: "under-review", note: "Opened for review from Company view" }); toast("Marked under review"); }}>Needs review</Button>
                {state.assumptionOverrides[a.id] && <span className="self-center text-xs text-muted">Override set by a person; Northstar keeps its own assessment separate.</span>}
              </div>
            </Card></div>
          );
        })}
      </div>
    </div>
  );
}

function Projects() {
  const { data } = useNS();
  return (
    <div>
      <p className="mb-4 flex items-center gap-2 text-sm text-muted"><Badge tone={data.atlassian.mode === "live" ? "green" : "blue"}>{data.atlassian.mode === "live" ? "Live from Jira" : "Synced snapshot of real Jira site"}</Badge>{data.atlassian.site} · KAN project · {fmtDate(data.atlassian.syncedAt)}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {data.atlassian.epics.map((e) => {
          const prd = data.atlassian.pages.find((p) => p.id === e.prdPageId);
          return (
            <Card key={e.key} hover className={cx("p-5", e.shelved && "opacity-70")}>
              <div className="flex items-center justify-between"><div className="flex items-center gap-2"><Badge tone="blue">{e.key}</Badge><span className="font-semibold">{e.name}</span></div>{e.shelved ? <Badge tone="neutral">Shelved</Badge> : <Badge tone="green">Active</Badge>}</div>
              <p className="mt-2 text-sm text-muted">{e.summary}</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><dt className="text-muted">Owner</dt><dd className="font-semibold">{e.owner}</dd></div><div><dt className="text-muted">Milestone</dt><dd className="font-semibold">{e.milestone}{e.milestoneDate ? ` · ${fmtDate(e.milestoneDate)}` : ""}</dd></div></dl>
              <div className="mt-3 flex gap-3 text-xs font-semibold"><a href={e.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cobalt">Jira <ExternalLink size={11} /></a>{prd && <a href={prd.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cobalt">PRD <ExternalLink size={11} /></a>}</div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function Documents() {
  const { data, assumptions } = useNS();
  const [q, setQ] = useState("");
  const pages = data.atlassian.pages.filter((p) => p.title.toLowerCase().includes(q.toLowerCase()) || p.space.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search documents…" aria-label="Search documents" className="w-full max-w-sm rounded-[10px] border border-line bg-white px-3.5 py-2.5 text-sm" />
        <span className="text-xs text-muted">{pages.length} of {data.atlassian.pages.length} pages · {data.atlassian.spaces.length} spaces · {data.atlassian.mode === "live" ? "live" : "synced snapshot"}</span>
      </div>
      <Card className="divide-y divide-line">
        {pages.map((p) => {
          const n = assumptions.filter((a) => a.pageId === p.id).length;
          return <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-soft"><div className="min-w-0"><div className="truncate text-sm font-semibold">{p.title}</div><div className="text-xs text-muted">{p.space}{p.owner ? ` · ${p.owner}` : ""} · updated {fmtDate(p.updated)}</div></div><div className="flex items-center gap-2">{n > 0 && <Badge tone="lavender">{n} assumption{n > 1 ? "s" : ""}</Badge>}<ExternalLink size={14} className="text-muted" /></div></a>;
        })}
      </Card>
    </div>
  );
}

export default function Company() {
  const { data } = useNS();
  const base = `https://${data.atlassian.site}`;
  const [tab, setTab] = useState<(typeof TABS)[number]>("Profile");
  useEffect(() => { if (location.hash.startsWith("#A-")) { setTab("Assumptions"); setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" }), 300); } }, []);
  return (
    <div>
      <SectionTitle eyebrow="Company intelligence" title="What Northstar knows about NexusFlow" sub="An editable model built from public research and your connected Confluence and Jira. Source facts, AI assessments and human decisions are kept separate." right={
        <div className="text-right">
          <div className="flex items-center justify-end gap-2">
            <a href={`${base}/wiki/home`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-line bg-white px-3.5 text-sm font-semibold text-ink hover:border-[#c9d8f1] hover:bg-soft">Open Confluence <ExternalLink size={13} /></a>
            <a href={`${base}/browse/KAN`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-line bg-white px-3.5 text-sm font-semibold text-ink hover:border-[#c9d8f1] hover:bg-soft">Open Jira <ExternalLink size={13} /></a>
          </div>
          <p className="mt-1.5 text-[11.5px] text-muted">The real NexusFlow workspace. Sign-in and access required.</p>
        </div>
      } />
      <div role="tablist" className="mb-6 inline-flex rounded-full border border-line bg-white/80 p-1">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx("rounded-full px-4 py-2 text-sm font-semibold transition-colors", tab === t ? "bg-cobalt text-white shadow" : "text-muted hover:text-ink")}>{t}</button>)}
      </div>
      {tab === "Profile" && <Profile />}
      {tab === "Assumptions" && <Assumptions />}
      {tab === "Projects" && <Projects />}
      {tab === "Documents" && <Documents />}
    </div>
  );
}
