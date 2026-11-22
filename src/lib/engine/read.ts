import { db, nowIso } from "./db";
import { articlesForEvent } from "./store";
import { classifyRelevance, feedFor, impactFromMateriality } from "../pipeline/events";
import { generateNotifications, type NotificationItem } from "../pipeline/notifications";
import type { Article, EventAnalysis, GeoPoint, NewsEvent } from "../types";

interface EventRow {
  id: string; headline: string; first_reported_at: string; latest_at: string; location_json: string | null; markets_json: string | null;
  article_count: number; publisher_count: number; analysis_status: string; analysis_json: string | null; category: string | null;
}

/** Live events as the UI understands them. Only analysed (or explicitly insufficient) events are exposed; failed/unanalysed ones never appear as insight. */
export function loadLiveEvents(maxAgeDays = 14): NewsEvent[] {
  const d = db();
  const rows = d.prepare("SELECT * FROM events WHERE analysis_status IN ('analysed','insufficient') AND analysis_json IS NOT NULL AND latest_at > ? ORDER BY latest_at DESC LIMIT 300")
    .all(new Date(Date.now() - maxAgeDays * 86400_000).toISOString()) as EventRow[];
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => "?").join(",");
  const pubRows = d.prepare(`SELECT event_id, publisher, id FROM articles WHERE event_id IN (${ph}) AND dup_of IS NULL`).all(...ids) as { event_id: string; publisher: string; id: string }[];
  const dupRows = d.prepare(`SELECT o.event_id AS event_id, COUNT(*) AS n FROM articles a JOIN articles o ON a.dup_of=o.id WHERE o.event_id IN (${ph}) GROUP BY o.event_id`).all(...ids) as { event_id: string; n: number }[];
  const pubs = new Map<string, { names: Set<string>; ids: string[] }>();
  for (const p of pubRows) { const c = pubs.get(p.event_id) ?? { names: new Set(), ids: [] }; c.names.add(p.publisher); c.ids.push(p.id); pubs.set(p.event_id, c); }
  const dups = new Map(dupRows.map((x) => [x.event_id, x.n]));

  return rows.map((r): NewsEvent => {
    const a = JSON.parse(r.analysis_json!) as EventAnalysis;
    const relevance = r.analysis_status === "insufficient" ? "emerging" : classifyRelevance(a);
    const p = pubs.get(r.id);
    const loc = r.location_json ? (JSON.parse(r.location_json) as GeoPoint) : null;
    return {
      origin: "live", analysisStatus: r.analysis_status as NewsEvent["analysisStatus"], id: r.id, key: a.key, headline: a.headline, summary: a.whatHappened, category: a.category,
      location: loc, affectedMarkets: a.affectedMarkets, articleIds: p?.ids ?? [], articleCount: r.article_count, sourceCount: r.publisher_count, publishers: [...(p?.names ?? [])],
      firstSeen: r.first_reported_at, lastUpdated: r.latest_at, impact: impactFromMateriality(a.materiality), materiality: a.materiality, relevance, feed: feedFor(relevance),
      analysis: a, duplicatesRemoved: dups.get(r.id) ?? 0, tags: [a.key],
    };
  });
}

export function liveArticles(events: NewsEvent[]): Article[] {
  return events.filter((e) => e.feed !== "filtered").flatMap((e) => articlesForEvent(e.id));
}

const TIER_RANK = { emerging: 0, important: 1, critical: 2 } as const;

/** Persist notification records. One record per (event, audience, owner): new coverage updates it; only a tier escalation re-issues it. */
export function syncNotifications(): number {
  const d = db();
  const events = loadLiveEvents(3).filter((e) => e.feed !== "filtered" && e.analysisStatus === "analysed");
  const items = generateNotifications(events);
  const get = d.prepare("SELECT tier, body FROM notifications WHERE id=?");
  const ins = d.prepare("INSERT INTO notifications (id, event_id, tier, audience, to_name, assumption_id, title, body, requested_response, analysis_hash, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
  const upd = d.prepare("UPDATE notifications SET tier=?, body=?, title=?, updated_at=?, reissued=reissued+? WHERE id=?");
  let created = 0;
  d.transaction(() => {
    for (const n of items) {
      const ex = get.get(n.id) as { tier: keyof typeof TIER_RANK; body: string } | undefined;
      if (!ex) { ins.run(n.id, n.eventId, n.tier, n.audience, n.to, n.assumptionId ?? null, n.title, n.body, n.requestedResponse ? 1 : 0, null, nowIso(), nowIso()); created++; }
      else if (TIER_RANK[n.tier] > TIER_RANK[ex.tier]) { upd.run(n.tier, n.body, n.title, nowIso(), 1, n.id); created++; }
      else if (ex.body !== n.body) upd.run(ex.tier, n.body, n.title, nowIso(), 0, n.id);
    }
  })();
  return created;
}

export function liveNotifications(): NotificationItem[] {
  const ids = new Set(loadLiveEvents(14).filter((e) => e.feed !== "filtered").map((e) => e.id));
  const rows = db().prepare("SELECT * FROM notifications ORDER BY updated_at DESC LIMIT 200").all() as Record<string, string | number | null>[];
  const events = new Map(loadLiveEvents(14).map((e) => [e.id, e]));
  return rows.filter((r) => ids.has(String(r.event_id))).map((r) => ({
    id: String(r.id), tier: r.tier as NotificationItem["tier"], audience: r.audience as "me" | "owner", to: String(r.to_name), eventId: String(r.event_id),
    assumptionId: r.assumption_id ? String(r.assumption_id) : undefined, title: String(r.title), body: String(r.body), requestedResponse: !!r.requested_response,
    at: events.get(String(r.event_id))?.lastUpdated ?? String(r.updated_at),
  }));
}
