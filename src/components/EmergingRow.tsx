"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { NewsEvent } from "@/lib/types";
import { Badge, ConfidenceMeter, DirectionChip, ImpactBadge, timeAgo } from "./ui";

/** Compact single-block row for emerging developments: relevant to NexusFlow, lower immediate urgency or materiality. */
export default function EmergingRow({ event }: { event: NewsEvent }) {
  const a = event.analysis;
  const oneLiner = a.oneLiner ?? a.whyItMatters.split(/(?<=[.!?])\s/)[0];
  return (
    <Link href={`/story/${event.id}`} className="group flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-soft focus-visible:outline-offset-[-2px]">
      <div className="min-w-0">
        <div className="truncate text-[15px] font-semibold leading-snug text-ink">{event.headline}</div>
        <div className="mt-0.5 truncate text-[13px] text-muted">{oneLiner}</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {event.analysisStatus === "insufficient" ? <Badge tone="neutral">Insufficient evidence</Badge> : <><ImpactBadge impact={event.impact} /><DirectionChip direction={a.direction} /><ConfidenceMeter level={a.confidence} /></>}
          {event.origin === "demo" && <Badge tone="lavender">Demo data</Badge>}
          <span className="text-[12px] font-medium text-muted">{event.sourceCount} {event.sourceCount === 1 ? "source" : "sources"} · {timeAgo(event.lastUpdated, event.origin)}</span>
        </div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-cobalt">Open <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" /></span>
    </Link>
  );
}
