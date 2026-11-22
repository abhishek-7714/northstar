"use client";

import { Newspaper } from "lucide-react";
import type { NewsEvent } from "@/lib/types";

/** Coverage volume is always shown separately from business impact. */
export function CoverageTag({ e }: { e: NewsEvent }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted" title="Coverage volume is shown separately from business impact">
      <Newspaper size={13} /> {e.articleCount} {e.articleCount === 1 ? "article" : "articles"} · {e.sourceCount} {e.sourceCount === 1 ? "source" : "sources"}
    </span>
  );
}
