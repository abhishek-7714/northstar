import { ARTICLES } from "../seed/news";
import { ASSUMPTIONS } from "../seed/company";
import { normalise, dedupe } from "./ingest";
import { clusterArticles, clusterPurity, signature } from "./cluster";
import { buildEvent } from "./events";
import { generateNotifications } from "./notifications";
import type { NewsEvent } from "../types";

export interface PipelineResult {
  ingested: number;
  duplicatesRemoved: { articleId: string; duplicateOf: string; similarity: number }[];
  events: NewsEvent[];
  purity: number;
  mixedClusters: string[][];
  notifications: ReturnType<typeof generateNotifications>;
  stats: { forYou: number; explore: number; filtered: number };
  articles: typeof ARTICLES;
}

let cache: PipelineResult | null = null;

/** Deterministic end-to-end run: ingest -> dedupe -> cluster -> event build -> relevance -> notifications. */
export function runPipeline(): PipelineResult {
  if (cache) return cache;
  const normalised = normalise(ARTICLES);
  const { kept, dropped } = dedupe(normalised);
  const clusters = clusterArticles(kept);
  const dupCountByKey = new Map<string, number>();
  for (const d of dropped) for (const t of d.article.topics) dupCountByKey.set(t, (dupCountByKey.get(t) ?? 0) + 1);

  const events = clusters
    .map((c) => buildEvent(c, dupCountByKey.get(signature(c)) ?? 0))
    .filter((e): e is NewsEvent => !!e);

  const { purity, mixed } = clusterPurity(clusters);
  cache = {
    ingested: ARTICLES.length,
    duplicatesRemoved: dropped.map((d) => ({ articleId: d.article.id, duplicateOf: d.duplicateOf, similarity: d.similarity })),
    events,
    purity,
    mixedClusters: mixed,
    notifications: generateNotifications(events),
    stats: {
      forYou: events.filter((e) => e.feed === "for-you").length,
      explore: events.filter((e) => e.feed === "explore").length,
      filtered: events.filter((e) => e.feed === "filtered").length,
    },
    articles: ARTICLES,
  };
  return cache;
}

export const ASSUMPTION_SEEDS = ASSUMPTIONS;
