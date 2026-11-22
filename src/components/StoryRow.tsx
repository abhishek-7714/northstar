"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { NewsEvent } from "@/lib/types";
import { Badge, ConfidenceMeter, DirectionChip, ImpactBadge, timeAgo } from "./ui";

/** The minimum surface: headline, one reason, three labelled signals, source count and recency. Everything else is one click deeper. */
export default function StoryRow({ event, lead }: { event: NewsEvent; lead?: boolean }) {
  const a = event.analysis;
  const oneLiner = a.oneLiner ?? a.whyItMatters.split(/(?<=[.!?])\s/)[0];
  return (
    <Link href={`/story/${event.id}`} className="ns-card ns-card-hover group relative block overflow-hidden px-6 py-5 focus-visible:outline-offset-4">
      {event.impact === "critical" && <span className="absolute inset-y-0 left-0 w-1 bg-critical" aria-hidden />}
      <h2 className={lead ? "text-[24px] font-semibold leading-snug tracking-[-0.02em] text-ink sm:text-[26px]" : "text-[19px] font-semibold leading-snug tracking-[-0.015em] text-ink"}>{event.headline}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-[#2b3a57]">{oneLiner}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {event.analysisStatus === "insufficient" ? <Badge tone="neutral">Insufficient evidence</Badge> : <><ImpactBadge impact={event.impact} /><DirectionChip direction={a.direction} /><ConfidenceMeter level={a.confidence} /></>}
        {event.origin === "demo" && <Badge tone="lavender">Demo data</Badge>}
      </div>
      <div className="mt-3 flex items-center justify-between text-[12.5px] font-medium text-muted">
        <span>{event.sourceCount} {event.sourceCount === 1 ? "source" : "sources"} · Updated {timeAgo(event.lastUpdated, event.origin)}</span>
        <span className="inline-flex items-center gap-1 font-semibold text-cobalt">Open story <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" /></span>
      </div>
    </Link>
  );
}
