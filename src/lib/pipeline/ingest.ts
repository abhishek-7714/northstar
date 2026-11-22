import type { Article, SourceType } from "../types";

/** Pipeline stages 1-3: normalise, deduplicate. Cluster lives in cluster.ts. */

const STOP = new Set(["the", "a", "an", "of", "to", "for", "and", "in", "on", "as", "at", "by", "with", "is", "are", "its", "it", "what", "how", "why", "from", "after", "amid", "over", "new"]);

export function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9$%\s.-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOP.has(t)),
  );
}

export function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (!a.size || !b.size) return 0;
  let i = 0;
  for (const x of a) if (b.has(x)) i++;
  return i / (a.size + b.size - i);
}

const TYPE_RANK: Record<SourceType, number> = {
  primary: 6, regulator: 6, research: 4, analyst: 4, news: 3, community: 2, aggregator: 1,
};
export const typeRank = (t: SourceType) => TYPE_RANK[t];

export function normalise(articles: Article[]): Article[] {
  return articles
    .map((a) => ({ ...a, headline: a.headline.trim().replace(/\s+/g, " ") }))
    .sort((x, y) => +new Date(x.publishedAt) - +new Date(y.publishedAt));
}

export interface DedupeResult {
  kept: Article[];
  dropped: { article: Article; duplicateOf: string; similarity: number }[];
}

/** Near-duplicate removal: syndicated/re-published copies with near-identical headlines. Prefers the more authoritative source type. */
export function dedupe(articles: Article[], threshold = 0.85): DedupeResult {
  const kept: Article[] = [];
  const dropped: DedupeResult["dropped"] = [];
  for (const a of articles) {
    const ta = tokens(a.headline);
    let dupIdx = -1;
    let sim = 0;
    for (let i = 0; i < kept.length; i++) {
      const s = jaccard(ta, tokens(kept[i].headline));
      if (s >= threshold) { dupIdx = i; sim = s; break; }
    }
    if (dupIdx < 0) { kept.push(a); continue; }
    const other = kept[dupIdx];
    if (typeRank(a.sourceType) > typeRank(other.sourceType)) {
      dropped.push({ article: other, duplicateOf: a.id, similarity: sim });
      kept[dupIdx] = a;
    } else {
      dropped.push({ article: a, duplicateOf: other.id, similarity: sim });
    }
  }
  return { kept, dropped };
}
