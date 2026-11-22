import { runPipeline } from "../pipeline";
import { listJobs, lastSuccessfulJob, sourceHealth } from "./ingest";
import { liveArticles, liveNotifications, loadLiveEvents } from "./read";
import { db } from "./db";
import { tierOf } from "../pipeline/events";
import { schedulerState } from "./scheduler";
import { syncSourceRows } from "./connectors";
import type { Article, DataOrigin, NewsEvent } from "../types";
import type { NotificationItem } from "../pipeline/notifications";

export interface RefreshStatus {
  running: ReturnType<typeof listJobs>[number] | null;
  last: ReturnType<typeof listJobs>[number] | null;
  lastSuccess: ReturnType<typeof listJobs>[number] | null;
  history: ReturnType<typeof listJobs>;
  sources: ReturnType<typeof sourceHealth>;
  scheduler: ReturnType<typeof schedulerState>;
  funnel: ReturnType<typeof funnel>;
}
export interface IntelPayload {
  mode: DataOrigin;
  aliases: Record<string, string>;
  events: NewsEvent[];
  articles: Article[];
  notifications: NotificationItem[];
  pipeline: { ingested: number; duplicates: number; purity: number | null; stats: { forYou: number; explore: number; filtered: number } };
  refresh: RefreshStatus;
}

/** Counts straight from the database, so the health panel can never disagree with what was actually stored. */
export function funnel() {
  const d = db();
  const n = (sql: string) => (d.prepare(sql).get() as { c: number }).c;
  const live = loadLiveEvents(14);
  const tiers = { critical: 0, important: 0, emerging: 0, discovery: 0 };
  for (const e of live) { const t = tierOf(e); if (t in tiers) tiers[t as keyof typeof tiers]++; }
  return {
    articles: { total: n("SELECT COUNT(*) c FROM articles"), unique: n("SELECT COUNT(*) c FROM articles WHERE dup_of IS NULL"), duplicates: n("SELECT COUNT(*) c FROM articles WHERE dup_of IS NOT NULL") },
    events: {
      total: n("SELECT COUNT(*) c FROM events"), priority: tiers.critical + tiers.important, ...tiers,
      filtered: n("SELECT COUNT(*) c FROM events WHERE analysis_status='filtered'"), insufficient: live.filter((e) => e.analysisStatus === "insufficient").length,
      failed: n("SELECT COUNT(*) c FROM events WHERE analysis_status='failed'"), pending: n("SELECT COUNT(*) c FROM events WHERE analysis_status='pending'"),
    },
  };
}

export function refreshStatus(): RefreshStatus {
  syncSourceRows();
  const history = listJobs(15);
  return { running: history.find((j) => j.status === "running") ?? null, last: history[0] ?? null, lastSuccess: lastSuccessfulJob(), history, sources: sourceHealth(), scheduler: schedulerState(), funnel: funnel() };
}

export function getIntel(mode: DataOrigin): IntelPayload {
  const refresh = refreshStatus();
  if (mode === "demo") {
    const p = runPipeline();
    return { mode, aliases: {}, events: p.events, articles: p.articles, notifications: p.notifications, pipeline: { ingested: p.ingested, duplicates: p.duplicatesRemoved.length, purity: p.purity, stats: p.stats }, refresh };
  }
  const events = loadLiveEvents();
  const all = events.filter((e) => e.feed !== "filtered");
  // Every analysed, non-filtered event is exposed: nothing relevant is silently capped.
  const live = all;
  const articlesAll = liveArticles(live);
  return {
    mode, aliases: Object.fromEntries((db().prepare("SELECT old_id, new_id FROM event_aliases").all() as { old_id: string; new_id: string }[]).map((r) => [r.old_id, r.new_id])), events: live, articles: articlesAll, notifications: liveNotifications(),
    pipeline: { ingested: articlesAll.length, duplicates: live.reduce((n, e) => n + e.duplicatesRemoved, 0), purity: null, stats: { forYou: live.filter((e) => e.feed === "for-you").length, explore: live.filter((e) => e.feed === "explore").length, filtered: 0 } },
    refresh,
  };
}
