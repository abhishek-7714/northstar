import { db, nowIso } from "./db";
import type { RawArticle } from "./connectors/types";
import { articleId, canonicalUrl, cleanSummary, contentHash, extractEntities, headlineKey, locate, sha1, stripHtml, topicTags } from "./normalize";
import { jaccard, tokens } from "../pipeline/ingest";
import type { Article, GeoPoint } from "../types";
import { sourceLocation } from "./geo";

export interface IngestCounts { discovered: number; added: number; updated: number; duplicates: number; seen: number }

/**
 * Normalise + persist articles. Idempotent: re-ingesting the same article is a no-op ("seen").
 * Article deduplication (same story syndicated/re-fed) happens here; event clustering is separate (cluster.ts).
 */
export function storeArticles(raw: RawArticle[]): IngestCounts {
  const d = db();
  const c: IngestCounts = { discovered: raw.length, added: 0, updated: 0, duplicates: 0, seen: 0 };
  const getById = d.prepare("SELECT id, content_hash, summary, location_json, reliability, connector FROM articles WHERE id=?");
  const byHash = d.prepare("SELECT id FROM articles WHERE content_hash=? AND dup_of IS NULL LIMIT 1");
  const byKey = d.prepare("SELECT id, published_at FROM articles WHERE headline_key=? AND dup_of IS NULL LIMIT 1");
  const ins = d.prepare(`INSERT INTO articles (id, canonical_url, original_url, headline, publisher, author, published_at, first_seen_at, last_updated_at, language, summary, full_text, source_id, connector, source_type, reliability, location_json, tags_json, entities_json, raw_json, content_hash, headline_key, dup_of)
    VALUES (@id,@canonical,@original,@headline,@publisher,@author,@published,@now,@now,@language,@summary,NULL,@source_id,@connector,@source_type,@reliability,@location,@tags,@entities,@raw,@hash,@hkey,@dup)`);
  const upd = d.prepare("UPDATE articles SET headline=@headline, summary=@summary, content_hash=@hash, headline_key=@hkey, last_updated_at=@now, processed_at=NULL, location_json=COALESCE(@location, location_json) WHERE id=@id");
  const upgrade = d.prepare("UPDATE articles SET publisher=@publisher, source_type=@source_type, reliability=@reliability, connector=@connector, source_id=@source_id WHERE id=@id");
  const fill = d.prepare("UPDATE articles SET summary=@summary, location_json=COALESCE(location_json, @location), last_updated_at=@now WHERE id=@id");
  const now = nowIso();

  d.transaction(() => {
    for (const a of raw) {
      const canonical = canonicalUrl(a.url);
      const id = articleId(canonical);
      const headline = stripHtml(a.title);
      const summary = cleanSummary(a.summary);
      const text = `${headline}. ${summary}`;
      const location: GeoPoint = locate(headline, summary, a.location) ?? sourceLocation(a.url, a.publisher, a.connector);
      const hash = contentHash(headline, summary);
      const hkey = headlineKey(headline);
      const locJson = location ? JSON.stringify(location) : null;

      const existing = getById.get(id) as { id: string; content_hash: string; summary: string | null; location_json: string | null; reliability: number } | undefined;
      if (existing) {
        // The same URL seen through a more authoritative route (e.g. a Hacker News link to a story the vendor's own feed also carries)
        // upgrades the stored provenance, so the primary source is never recorded as a community post.
        if (a.reliability > existing.reliability + 0.1) upgrade.run({ id, publisher: a.publisher, source_type: a.sourceType, reliability: a.reliability, connector: a.connector, source_id: a.sourceId });
        if (existing.content_hash !== hash && summary.length > 0) { upd.run({ id, headline, summary, hash, hkey, now, location: locJson }); c.updated++; }
        else if (!existing.summary && summary) { fill.run({ id, summary, location: locJson, now }); c.seen++; }
        else c.seen++;
        continue;
      }
      // Syndicated / repeated copy under a different URL?
      let dup: string | null = null;
      const h = byHash.get(hash) as { id: string } | undefined;
      if (h) dup = h.id;
      else {
        const k = byKey.get(hkey) as { id: string; published_at: string } | undefined;
        if (k && Math.abs(+new Date(k.published_at) - +new Date(a.publishedAt)) < 72 * 3600_000) dup = k.id;
        else {
          // near-identical headline (title-case/punctuation differences) among recent articles
          const recent = d.prepare("SELECT id, headline FROM articles WHERE published_at > ? AND dup_of IS NULL ORDER BY published_at DESC LIMIT 400").all(new Date(+new Date(a.publishedAt) - 72 * 3600_000).toISOString()) as { id: string; headline: string }[];
          const tk = tokens(headline);
          const near = recent.find((r) => jaccard(tk, tokens(r.headline)) >= 0.85);
          if (near) dup = near.id;
        }
      }
      ins.run({
        id, canonical, original: a.url, headline, publisher: a.publisher, author: a.author ?? null, published: a.publishedAt, now, language: a.language ?? null,
        summary: summary || null, source_id: a.sourceId, connector: a.connector, source_type: a.sourceType, reliability: a.reliability, location: locJson,
        tags: JSON.stringify([...(a.tags ?? []), ...topicTags(text)]), entities: JSON.stringify(extractEntities(`${headline}. ${summary}`)),
        raw: JSON.stringify(a.raw ?? null), hash, hkey, dup,
      });
      if (dup) c.duplicates++; else c.added++;
    }
  })();
  return c;
}

// ---------------- incremental event clustering ----------------
import { CLUSTER_VERSION, fingerprint, shouldJoin, type Fingerprint } from "./cluster";

interface Row {
  id: string; headline: string; publisher: string; published_at: string; summary: string | null; source_type: string; reliability: number;
  location_json: string | null; entities_json: string; event_id: string | null;
}
const WINDOW = 96 * 3600_000;

export interface ClusterCounts { created: number; updated: number; touched: string[] }

/** Assign unprocessed (non-duplicate) articles to existing events or create new ones. `preferredIds` lets a re-cluster keep ids stable. */
export function clusterNewArticles(preferredIds?: Map<string, string>): ClusterCounts {
  const d = db();
  const todo = d.prepare("SELECT * FROM articles WHERE processed_at IS NULL AND dup_of IS NULL ORDER BY published_at ASC").all() as Row[];
  const out: ClusterCounts = { created: 0, updated: 0, touched: [] };
  if (!todo.length) return out;
  const cutoff = new Date(Date.now() - 8 * 86400_000).toISOString();
  const evCache = new Map<string, { latest: number; members: Fingerprint[] }>();
  const members = d.prepare("SELECT a.*, e.latest_at FROM articles a JOIN events e ON e.id=a.event_id WHERE a.dup_of IS NULL AND e.latest_at > ?").all(cutoff) as (Row & { latest_at: string })[];
  for (const m of members) {
    const cur = evCache.get(m.event_id!) ?? { latest: +new Date(m.latest_at), members: [] };
    cur.members.push(fingerprint(m));
    evCache.set(m.event_id!, cur);
  }
  const touched = new Set<string>();
  const createdIds = new Set<string>();
  const setEvent = d.prepare("UPDATE articles SET event_id=?, processed_at=? WHERE id=?");
  const now = nowIso();

  for (const r of todo) {
    const f = fingerprint(r);
    let best: { id: string; score: number } | null = null;
    for (const [eid, ev] of evCache) {
      if (Math.abs(f.t - ev.latest) > WINDOW + 86400_000) continue;
      const res = shouldJoin(f, ev.members);
      if (res.join && (!best || res.score > best.score)) best = { id: eid, score: res.score };
    }
    let eid: string;
    if (best) {
      eid = best.id;
      if (!createdIds.has(eid)) touched.add(eid);
      d.prepare("INSERT INTO event_history (event_id, at, kind, detail) VALUES (?,?,?,?)").run(eid, now, "article_added", `${r.publisher}: ${r.headline}`.slice(0, 240));
    } else {
      eid = preferredIds?.get(r.id) && !evCache.has(preferredIds.get(r.id)!) ? preferredIds.get(r.id)! : `ev-${sha1(r.id).slice(0, 12)}`;
      d.prepare(`INSERT INTO events (id, headline, description, category, first_reported_at, latest_at, created_at, updated_at, article_count, publisher_count, analysis_status)
        VALUES (?,?,?,?,?,?,?,?,0,0,'pending')`).run(eid, r.headline, r.summary, null, r.published_at, r.published_at, now, now);
      d.prepare("INSERT INTO event_history (event_id, at, kind, detail) VALUES (?,?,?,?)").run(eid, now, "created", `First report: ${r.publisher}`);
      createdIds.add(eid);
      out.created++;
    }
    setEvent.run(eid, now, r.id);
    const ev = evCache.get(eid) ?? { latest: f.t, members: [] };
    ev.members.push(f);
    ev.latest = Math.max(ev.latest, f.t);
    evCache.set(eid, ev);
  }
  for (const eid of new Set([...touched, ...createdIds])) refreshEventAggregates(eid, createdIds.has(eid));
  out.updated = [...touched].filter((x) => !createdIds.has(x)).length;
  out.touched = [...new Set([...touched, ...createdIds])];
  return out;
}

/**
 * Rebuild all events with the current clustering algorithm. Event ids a person may have acted on are preserved where possible,
 * and every id that disappears is recorded as an alias of the event that absorbed its articles.
 */
export function reclusterAll(): { eventsBefore: number; eventsAfter: number; merged: number } {
  const d = db();
  const before = (d.prepare("SELECT COUNT(*) c FROM events").get() as { c: number }).c;
  const oldMap = new Map((d.prepare("SELECT id, event_id FROM articles WHERE event_id IS NOT NULL AND dup_of IS NULL").all() as { id: string; event_id: string }[]).map((r) => [r.id, r.event_id]));
  const oldEvents = [...new Set(oldMap.values())];
  d.transaction(() => {
    d.prepare("UPDATE articles SET event_id=NULL, processed_at=NULL WHERE dup_of IS NULL").run();
    d.prepare("DELETE FROM events").run();
    d.prepare("DELETE FROM event_history").run();
  })();
  clusterNewArticles(oldMap);
  const nowMap = new Map((d.prepare("SELECT id, event_id FROM articles WHERE event_id IS NOT NULL").all() as { id: string; event_id: string }[]).map((r) => [r.id, r.event_id]));
  const alias = d.prepare("INSERT OR REPLACE INTO event_aliases (old_id, new_id) VALUES (?,?)");
  let merged = 0;
  d.transaction(() => {
    for (const oldId of oldEvents) {
      const art = [...oldMap.entries()].find(([, e]) => e === oldId)?.[0];
      const newId = art ? nowMap.get(art) : undefined;
      if (newId && newId !== oldId) { alias.run(oldId, newId); merged++; }
    }
    d.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('cluster_version', ?)").run(CLUSTER_VERSION);
  })();
  return { eventsBefore: before, eventsAfter: (d.prepare("SELECT COUNT(*) c FROM events").get() as { c: number }).c, merged };
}

/** Runs a re-cluster once when the algorithm version changes (so existing data benefits from fixes). */
export function ensureClusterVersion(): boolean {
  const d = db();
  const v = (d.prepare("SELECT value FROM meta WHERE key='cluster_version'").get() as { value: string } | undefined)?.value;
  const has = (d.prepare("SELECT COUNT(*) c FROM articles").get() as { c: number }).c > 0;
  if (v === CLUSTER_VERSION) return false;
  if (!has) { d.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('cluster_version', ?)").run(CLUSTER_VERSION); return false; }
  reclusterAll();
  return true;
}

const TYPE_RANK: Record<string, number> = { primary: 6, regulator: 6, research: 4, analyst: 4, news: 3, community: 2, aggregator: 1 };

export function refreshEventAggregates(eventId: string, _isNew = false) {
  void _isNew;
  const d = db();
  const rows = d.prepare("SELECT * FROM articles WHERE event_id=? AND dup_of IS NULL").all(eventId) as (Row & { source_type: string })[];
  if (!rows.length) return;
  const lead = [...rows].sort((a, b) => (TYPE_RANK[b.source_type] ?? 0) * 10 + b.reliability - ((TYPE_RANK[a.source_type] ?? 0) * 10 + a.reliability) || +new Date(a.published_at) - +new Date(b.published_at))[0];
  const times = rows.map((r) => +new Date(r.published_at));
  const pubs = new Set(rows.map((r) => r.publisher));
  // Location: a place named in text, else an institution's own location, else the publisher's home country (approximate).
  const loc = pickEventLocation(rows.map((r) => (r.location_json ? (JSON.parse(r.location_json) as GeoPoint) : null)).filter(Boolean) as GeoPoint[]);
  d.prepare("UPDATE events SET headline=?, description=?, first_reported_at=?, latest_at=?, updated_at=?, article_count=?, publisher_count=?, location_json=?, analysis_status=CASE WHEN analysis_status='filtered' THEN 'pending' ELSE analysis_status END WHERE id=?")
    .run(lead.headline, lead.summary ?? lead.headline, new Date(Math.min(...times)).toISOString(), new Date(Math.max(...times)).toISOString(), nowIso(), rows.length, pubs.size, loc ? JSON.stringify(loc) : null, eventId);
}

const LOC_RANK: Record<string, number> = { text: 4, entity: 3, institution: 2, source: 1 };

/** An event sits where most of its coverage says it is: votes by country (approximate publisher locations count little), ties go to the stronger evidence. */
export function pickEventLocation(locs: GeoPoint[]): GeoPoint | null {
  const score = new Map<string, number>();
  for (const l of locs) score.set(l.country, (score.get(l.country) ?? 0) + (l.basis === "source" ? 0.4 : 1));
  const ranked = [...locs].sort((x, y) => (score.get(y.country) ?? 0) - (score.get(x.country) ?? 0) || (LOC_RANK[y.basis ?? ""] ?? 0) - (LOC_RANK[x.basis ?? ""] ?? 0));
  return ranked[0] ?? null;
}

const LOC_VERSION = "3";

/** Once per location-logic version: re-derive article and event locations (feeds' own "institution" locations are kept). */
export function backfillLocations(): { articles: number; events: number } {
  const d = db();
  const v = (d.prepare("SELECT value FROM meta WHERE key='loc_version'").get() as { value: string } | undefined)?.value;
  if (v === LOC_VERSION) return { articles: 0, events: 0 };
  const arts = d.prepare("SELECT id, headline, summary, canonical_url, original_url, publisher, connector, location_json FROM articles").all() as { id: string; headline: string; summary: string | null; canonical_url: string; original_url: string | null; publisher: string; connector: string; location_json: string | null }[];
  const setA = d.prepare("UPDATE articles SET location_json=? WHERE id=?");
  const evs = d.prepare("SELECT id, location_json FROM events").all() as { id: string; location_json: string | null }[];
  const members = d.prepare("SELECT location_json FROM articles WHERE event_id=? AND dup_of IS NULL AND location_json IS NOT NULL");
  const setE = d.prepare("UPDATE events SET location_json=? WHERE id=?");
  let articles = 0, events = 0;
  d.transaction(() => {
    for (const a of arts) {
      const cur = a.location_json ? (JSON.parse(a.location_json) as GeoPoint) : null;
      if (cur?.basis === "institution") continue;
      const loc = locate(a.headline, a.summary ?? "", null) ?? sourceLocation(a.original_url ?? a.canonical_url, a.publisher, a.connector);
      const j = JSON.stringify(loc);
      if (j !== a.location_json) { setA.run(j, a.id); articles++; }
    }
    for (const e of evs) {
      const best = pickEventLocation((members.all(e.id) as { location_json: string }[]).map((r) => JSON.parse(r.location_json) as GeoPoint));
      const j = best ? JSON.stringify(best) : null;
      if (j !== e.location_json) { setE.run(j, e.id); events++; }
    }
    d.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('loc_version', ?)").run(LOC_VERSION);
  })();
  return { articles, events };
}

export function articlesForEvent(eventId: string): Article[] {
  const rows = db().prepare("SELECT * FROM articles WHERE event_id=? ORDER BY published_at DESC").all(eventId) as Record<string, string | number | null>[];
  return rows.map((r) => ({
    id: String(r.id), headline: String(r.headline), summary: String(r.summary ?? ""), publisher: String(r.publisher), sourceId: String(r.source_id),
    sourceType: r.source_type as Article["sourceType"], publishedAt: String(r.published_at), url: String(r.original_url), canonicalUrl: String(r.canonical_url),
    illustrative: false, location: r.location_json ? (JSON.parse(String(r.location_json)) as GeoPoint) : (null as unknown as GeoPoint),
    entities: JSON.parse(String(r.entities_json ?? "[]")), topics: JSON.parse(String(r.tags_json ?? "[]")), author: r.author ? String(r.author) : undefined,
    language: r.language ? String(r.language) : undefined, via: (() => { try { return (JSON.parse(String(r.raw_json ?? "null")) as { via?: string } | null)?.via; } catch { return undefined; } })(), firstDiscoveredAt: String(r.first_seen_at), fullTextAvailable: false, connector: String(r.connector),
  }));
}
