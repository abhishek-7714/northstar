import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

/**
 * SQLite persistence for the live engine (local-first, zero infrastructure).
 * Human decisions (feedback, approvals, owner responses) stay in the app-state store and reference event ids,
 * so re-analysis never overwrites them. Swap for Postgres by reimplementing this module's callers.
 */
const DB_PATH = process.env.NORTHSTAR_DB_PATH ?? path.join(process.cwd(), ".data", "northstar.db");

type Db = Database.Database;
const g = globalThis as unknown as { __nsDb?: Db };

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE sources (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, url TEXT, category TEXT,
    enabled INTEGER NOT NULL DEFAULT 1, cursor TEXT,
    last_attempt_at TEXT, last_success_at TEXT, last_status TEXT, last_error TEXT,
    consecutive_failures INTEGER NOT NULL DEFAULT 0, config_json TEXT
  );
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY, trigger TEXT NOT NULL, status TEXT NOT NULL,
    started_at TEXT NOT NULL, finished_at TEXT, phase TEXT, stats_json TEXT, error TEXT
  );
  CREATE TABLE sync_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT NOT NULL, source_id TEXT NOT NULL,
    started_at TEXT NOT NULL, finished_at TEXT, status TEXT NOT NULL, fetched INTEGER DEFAULT 0,
    new_articles INTEGER DEFAULT 0, updated_articles INTEGER DEFAULT 0, duplicates INTEGER DEFAULT 0,
    http_status INTEGER, error TEXT
  );
  CREATE INDEX sync_runs_job ON sync_runs(job_id);
  CREATE TABLE articles (
    id TEXT PRIMARY KEY, canonical_url TEXT NOT NULL UNIQUE, original_url TEXT NOT NULL,
    headline TEXT NOT NULL, publisher TEXT NOT NULL, author TEXT,
    published_at TEXT NOT NULL, first_seen_at TEXT NOT NULL, last_updated_at TEXT NOT NULL,
    language TEXT, summary TEXT, full_text TEXT, source_id TEXT NOT NULL, connector TEXT NOT NULL,
    source_type TEXT NOT NULL, reliability REAL NOT NULL, location_json TEXT, tags_json TEXT, entities_json TEXT,
    raw_json TEXT, content_hash TEXT NOT NULL, headline_key TEXT NOT NULL,
    dup_of TEXT, event_id TEXT, processed_at TEXT
  );
  CREATE INDEX articles_hash ON articles(content_hash);
  CREATE INDEX articles_hkey ON articles(headline_key);
  CREATE INDEX articles_event ON articles(event_id);
  CREATE INDEX articles_pub ON articles(published_at);
  CREATE TABLE events (
    id TEXT PRIMARY KEY, headline TEXT NOT NULL, description TEXT, category TEXT,
    first_reported_at TEXT NOT NULL, latest_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    location_json TEXT, markets_json TEXT, article_count INTEGER NOT NULL DEFAULT 0, publisher_count INTEGER NOT NULL DEFAULT 0,
    event_confidence TEXT, analysis_status TEXT NOT NULL DEFAULT 'pending', analysis_hash TEXT, analysis_json TEXT, analysed_at TEXT
  );
  CREATE INDEX events_latest ON events(latest_at);
  CREATE TABLE event_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL, at TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT
  );
  CREATE INDEX event_history_event ON event_history(event_id);
  CREATE TABLE notifications (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL, tier TEXT NOT NULL, audience TEXT NOT NULL, to_name TEXT NOT NULL,
    assumption_id TEXT, title TEXT NOT NULL, body TEXT NOT NULL, requested_response INTEGER DEFAULT 0,
    analysis_hash TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, reissued INTEGER DEFAULT 0
  );
  `,
  // v2: cluster versioning + aliases so re-clustering never orphans an event id a human has acted on
  `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE event_aliases (old_id TEXT PRIMARY KEY, new_id TEXT NOT NULL);
  `,
  // v3: job heartbeat, so a job whose process died is detected within minutes, not treated as running for 20
  `ALTER TABLE jobs ADD COLUMN heartbeat_at TEXT;`,
];

export function db(): Db {
  if (g.__nsDb) return g.__nsDb;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const d = new Database(DB_PATH);
  d.pragma("journal_mode = WAL");
  d.pragma("busy_timeout = 5000");
  const v = d.pragma("user_version", { simple: true }) as number;
  for (let i = v; i < MIGRATIONS.length; i++) {
    d.transaction(() => { d.exec(MIGRATIONS[i]); d.pragma(`user_version = ${i + 1}`); })();
  }
  g.__nsDb = d;
  return d;
}

export const nowIso = () => new Date().toISOString();
