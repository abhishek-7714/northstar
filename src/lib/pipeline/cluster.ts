import type { Article } from "../types";
import { jaccard, tokens } from "./ingest";

/**
 * Stage 4: event clustering. Average-link agglomerative clustering on entity overlap (weighted) and headline tokens,
 * constrained to a 96-hour window. An event is a cluster of articles, not an article.
 */
const WINDOW_MS = 96 * 3600_000;
const THRESHOLD = 0.2;

function entitySet(a: Article) {
  return new Set(a.entities.map((e) => e.toLowerCase()));
}

export function similarity(a: Article, b: Article): number {
  if (Math.abs(+new Date(a.publishedAt) - +new Date(b.publishedAt)) > WINDOW_MS) return 0;
  const e = jaccard(entitySet(a), entitySet(b));
  const t = jaccard(tokens(a.headline), tokens(b.headline));
  return 0.65 * e + 0.35 * t;
}

export function clusterArticles(articles: Article[]): Article[][] {
  // Average-link agglomerative clustering: merge the closest pair of clusters until no pair exceeds the threshold.
  // Average-link resists the "chaining" failure of single-link, where one bridging article merges two distinct events.
  let clusters: Article[][] = articles.map((a) => [a]);
  const avg = (x: Article[], y: Article[]) => {
    let sum = 0;
    for (const a of x) for (const b of y) sum += similarity(a, b);
    return sum / (x.length * y.length);
  };
  for (;;) {
    let best = THRESHOLD, bi = -1, bj = -1;
    for (let i = 0; i < clusters.length; i++)
      for (let j = i + 1; j < clusters.length; j++) {
        const s = avg(clusters[i], clusters[j]);
        if (s >= best) { best = s; bi = i; bj = j; }
      }
    if (bi < 0) break;
    clusters = [...clusters.filter((_, k) => k !== bi && k !== bj), [...clusters[bi], ...clusters[bj]]];
  }
  return clusters;
}

/** Event signature = dominant topic tag of the cluster (stand-in for LLM event typing). */
export function signature(cluster: Article[]): string {
  const counts = new Map<string, number>();
  for (const a of cluster) for (const t of a.topics) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "unknown";
}

/** Clustering quality against the seeded ground-truth topic labels (purity). */
export function clusterPurity(clusters: Article[][]): { purity: number; mixed: string[][] } {
  let correct = 0;
  let total = 0;
  const mixed: string[][] = [];
  for (const c of clusters) {
    const sig = signature(c);
    const hit = c.filter((a) => a.topics.includes(sig)).length;
    correct += hit;
    total += c.length;
    if (hit !== c.length) mixed.push(c.map((a) => a.id));
  }
  return { purity: total ? correct / total : 0, mixed };
}
