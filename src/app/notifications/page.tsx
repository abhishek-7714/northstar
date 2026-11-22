"use client";

import Link from "next/link";
import { useState } from "react";
import { Hash as SlackIcon, Mail } from "lucide-react";
import { useNS } from "@/components/Providers";
import { Badge, Button, Card, Empty, SectionTitle, cx, timeAgo } from "@/components/ui";
import { ROLE_BY_ID } from "@/lib/seed/company";
import type { OwnerResponse } from "@/lib/types";

const TABS = ["For you", "Owner requests", "Briefing preview"] as const;
const TIER_TONE = { critical: "red", important: "amber", emerging: "blue" } as const;
const RESPONSES: [OwnerResponse, string][] = [["holds", "Still holds"], ["under-review", "Under review"], ["needs-revision", "Needs revision"], ["incorrect", "Incorrect connection"], ["escalate", "Escalate"]];

export default function Notifications() {
  const { data, state, dispatch, toast, assumptions, feedFor } = useNS();
  const [tab, setTab] = useState<(typeof TABS)[number]>("For you");
  const mine = data.notifications.filter((n) => n.audience === "me");
  const owners = data.notifications.filter((n) => n.audience === "owner");
  const unread = mine.filter((n) => n.tier !== "emerging" && !state.readNotifications.includes(n.id)).length;

  return (
    <div>
      <SectionTitle eyebrow="Notifications" title="Proactive, not noisy" sub="Critical developments interrupt. Important ones wait for your briefing. Emerging ones never interrupt. Owners are pinged only when their assumption comes under pressure." right={unread > 0 ? <Button variant="secondary" size="sm" onClick={() => dispatch({ type: "read", ids: mine.map((n) => n.id) })}>Mark all read</Button> : undefined} />
      <div role="tablist" className="mb-6 inline-flex rounded-full border border-line bg-white/80 p-1">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx("rounded-full px-4 py-2 text-sm font-semibold", tab === t ? "bg-cobalt text-white shadow" : "text-muted hover:text-ink")}>{t}</button>)}
      </div>

      {tab === "For you" && (
        <div className="space-y-6">
          {(["critical", "important", "emerging"] as const).map((tier) => {
            const items = mine.filter((n) => n.tier === tier);
            if (!items.length) return null;
            return (
              <section key={tier}>
                <div className="mb-2 flex items-center gap-2"><Badge tone={TIER_TONE[tier]}>{tier}</Badge><span className="text-xs text-muted">{tier === "critical" ? "Immediate" : tier === "important" ? "Next briefing or in-app" : "Digest only"}</span></div>
                <Card className="divide-y divide-line">
                  {items.map((n) => {
                    const read = state.readNotifications.includes(n.id) || tier === "emerging";
                    return (
                      <Link key={n.id} href={`/story/${n.eventId}`} onClick={() => dispatch({ type: "read", ids: [n.id] })} className="flex items-start gap-3 px-5 py-4 hover:bg-soft">
                        <span className={cx("mt-2 h-2 w-2 shrink-0 rounded-full", read ? "bg-transparent" : "bg-cobalt")} />
                        <div className="min-w-0"><div className="text-[14.5px] font-semibold leading-snug">{n.title}</div><p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.body}</p><div className="mt-1 text-xs text-muted">{timeAgo(n.at, state.dataMode)}</div></div>
                      </Link>
                    );
                  })}
                </Card>
              </section>
            );
          })}
        </div>
      )}

      {tab === "Owner requests" && (
        <div>
          <p className="mb-4 rounded-xl bg-[#f2f0ff] px-4 py-3 text-[13px] text-[#3d3790]"><b>Preview of what owners receive.</b> In production these go privately to each owner via Slack or email. Here you can respond on their behalf to see how assumption status and the audit trail update. Demo only: nothing is sent.</p>
          {owners.length === 0 ? <Empty title="No owner requests" /> : (
            <div className="space-y-4">
              {owners.map((n) => {
                const a = assumptions.find((x) => x.id === n.assumptionId);
                const resp = state.ownerResponses.find((r) => r.notificationId === n.id);
                return (
                  <Card key={n.id} className="p-5">
                    <div className="flex flex-wrap items-center gap-2"><Badge tone={TIER_TONE[n.tier]}>{n.tier}</Badge><span className="text-sm font-semibold">To {n.to}</span>{n.toRole && <span className="text-xs text-muted">({ROLE_BY_ID[n.toRole].short})</span>}</div>
                    <p className="mt-2 text-[15px] font-semibold leading-snug">{n.title}</p>
                    <p className="mt-1 text-[13.5px] text-muted">{n.body}</p>
                    <div className="mt-2 text-xs text-muted">Event: <Link className="font-semibold text-cobalt" href={`/story/${n.eventId}`}>{data.events.find((e) => e.id === n.eventId)?.headline}</Link></div>
                    {a && <blockquote className="mt-2 rounded-xl border-l-[3px] border-cobalt bg-[#eef5ff] px-3.5 py-2 text-xs text-[#2b3a57]">“{a.passage}”</blockquote>}
                    <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Owner response">
                      {RESPONSES.map(([k, l]) => <button key={k} onClick={() => { dispatch({ type: "ownerRespond", notificationId: n.id, assumptionId: n.assumptionId!, response: k }); toast(`${n.to}: ${l}`); }} aria-pressed={resp?.response === k} className={cx("rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors", resp?.response === k ? "border-cobalt bg-cobalt text-white" : "border-line bg-white text-muted hover:border-cobalt hover:text-ink")}>{l}</button>)}
                    </div>
                    {resp && <p className="mt-2 text-xs text-muted">Recorded. Assumption status is now <b>{assumptions.find((x) => x.id === n.assumptionId)?.effectiveStatus.replace("-", " ")}</b> (Northstar&apos;s own assessment is kept alongside).</p>}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "Briefing preview" && <Briefing items={feedFor("for-you").slice(0, 6)} />}
    </div>
  );
}

function Briefing({ items }: { items: ReturnType<ReturnType<typeof useNS>["feedFor"]> }) {
  const { state, data, toast, assumptions } = useNS();
  const [ch, setCh] = useState<"email" | "slack">("email");
  const connected = state.integrations[ch === "email" ? "email" : "slack"].state !== "disconnected";
  const pressured = assumptions.filter((a) => a.effectiveStatus === "under-pressure" || a.effectiveStatus === "broken").length;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line bg-[#f6f9ff] px-5 py-3"><div className="flex gap-1">{(["email", "slack"] as const).map((c) => <button key={c} onClick={() => setCh(c)} aria-pressed={ch === c} className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold", ch === c ? "bg-white shadow text-ink" : "text-muted")}>{c === "email" ? <Mail size={13} /> : <SlackIcon size={13} />}{c === "email" ? "Email" : "Slack"}</button>)}</div><Badge tone="lavender">Preview · not sent</Badge></div>
        <div className="p-6 sm:p-8">
          <div className="text-xs text-muted">{ch === "email" ? "Subject: Northstar morning briefing · 22 Nov 2026" : "Northstar · private DM"}</div>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">Your morning briefing</h2>
          <p className="mt-1 text-sm text-muted">{items.length} developments · {pressured} assumptions under pressure · {data.events.filter((e) => e.feed === "explore").length} emerging items in Explore</p>
          <ol className="mt-5 space-y-4">
            {items.map((e, i) => <li key={e.id} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-soft text-xs font-bold text-deep">{i + 1}</span><div><div className="text-[14.5px] font-semibold leading-snug">{e.headline}</div><p className="text-[13px] leading-relaxed text-muted">{e.analysis.whyItMatters.split(". ")[0]}.</p><Link href={`/story/${e.id}`} className="text-xs font-semibold text-cobalt">Open in Northstar →</Link></div></li>)}
          </ol>
          <div className="mt-6 rounded-xl bg-[#fff6e6] px-4 py-3 text-[13px] text-[#7a5410]"><b>Upcoming decisions that may be affected:</b> CostDown build gate (15 Jan), FY2027 pricing (15 Dec), FY2027 budget and hedge programme (10 Dec).</div>
        </div>
      </Card>
      <Card className="h-fit p-5">
        <div className="ns-eyebrow mb-2">Delivery</div>
        <p className="text-[13px] leading-relaxed text-muted">{connected ? `${ch === "email" ? "Email" : "Slack"} has a demo connection, so this is a simulated send.` : `${ch === "email" ? "Email" : "Slack"} isn't connected. Connect it in Settings to enable delivery.`}</p>
        <Button className="mt-3 w-full" disabled={!connected} onClick={() => toast(`Demo: briefing would be sent via ${ch} (nothing was actually sent)`)}>Send test briefing (demo)</Button>
        {!connected && <Link href="/settings" className="mt-2 block text-center text-xs font-semibold text-cobalt">Go to Settings</Link>}
        <p className="mt-3 text-[11px] text-muted">Daily and weekly cadences are configured in Settings.</p>
      </Card>
    </div>
  );
}
