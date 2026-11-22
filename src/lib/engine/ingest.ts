import crypto from "crypto";
import { db, nowIso } from "./db";
import { buildConnectors, syncSourceRows, type SourceRow } from "./connectors";
import { ConnectorError, type SourceConnector } from "./connectors/types";
import { backfillLocations, clusterNewArticles, ensureClusterVersion, storeArticles } from "./store";
import { analyzePending } from "./intel/analyze";
import { syncNotifications } from "./read";

export interface ConnectorProgress { status: "pending" | "running" | "ok" | "not-modified" | "failed" | "skipped" | "not-configured" | "rate-limited"; fetched: number; added: number; duplicates: number; error?: string; warnings?: string[] }
export interface JobStats {
  phase: "queued" | "fetching" | "clustering" | "analysing" | "notifying" | "done";
  connectors: Record<string, ConnectorProgress>;
  discovered: number; added: number; updated: number; duplicates: number; seen: number;
  eventsCreated: number; eventsUpdated: number; analysed: number; analysisFailed: number; filtered: number; newNotifications: number;
  failures: { source: string; error: string }[];
}
export interface JobRow { id: string; trigger: string; status: "running" | "succeeded" | "partial" | "failed"; started_at: string; finished_at: string | null; stats: JobStats; error: string | null }

const g = globalThis as unknown as { __nsJobRunning?: string | null };
export const STALE_MS = 75_000; // a running job must show a heartbeat within this window (beats every 20s: ~3 missed beats = dead)
const HEARTBEAT_MS = 20_000;
/** Wall-clock cap per provider: a slow or throttled source can delay a job by at most this much. */
const budgetFor = (kind: string) => (kind === "rss" ? 40_000 : 70_000); // API providers query several endpoints in sequence
const emptyStats = (): JobStats => ({ phase: "queued", connectors: {}, discovered: 0, added: 0, updated: 0, duplicates: 0, seen: 0, eventsCreated: 0, eventsUpdated: 0, analysed: 0, analysisFailed: 0, filtered: 0, newNotifications: 0, failures: [] });

const rowToJob = (r: Record<string, string | null>): JobRow => ({ id: r.id!, trigger: r.trigger!, status: r.status as JobRow["status"], started_at: r.started_at!, finished_at: r.finished_at, stats: r.stats_json ? JSON.parse(r.stats_json) : emptyStats(), error: r.error });
export const getJob = (id: string) => { const r = db().prepare("SELECT * FROM jobs WHERE id=?").get(id) as Record<string, string | null> | undefined; return r ? rowToJob(r) : null; };
/** A job still marked running whose heartbeat is fresh enough that its process may be alive. */
export const liveRunningJob = () => (db().prepare("SELECT id FROM jobs WHERE status='running' AND COALESCE(heartbeat_at, started_at) >= ?").get(new Date(Date.now() - STALE_MS).toISOString()) as { id: string } | undefined) ?? null;
export const listJobs = (n = 20) => (db().prepare("SELECT * FROM jobs ORDER BY started_at DESC LIMIT ?").all(n) as Record<string, string | null>[]).map(rowToJob);
export const lastSuccessfulJob = () => { const r = db().prepare("SELECT * FROM jobs WHERE status IN ('succeeded','partial') ORDER BY started_at DESC LIMIT 1").get() as Record<string, string | null> | undefined; return r ? rowToJob(r) : null; };

function save(id: string, stats: JobStats, patch: { status?: string; finished?: boolean; error?: string } = {}) {
  db().prepare("UPDATE jobs SET stats_json=?, phase=?, status=COALESCE(?,status), finished_at=CASE WHEN ? THEN ? ELSE finished_at END, error=COALESCE(?,error), heartbeat_at=? WHERE id=?")
    .run(JSON.stringify(stats), stats.phase, patch.status ?? null, patch.finished ? 1 : 0, nowIso(), patch.error ?? null, nowIso(), id);
}

/** Start (or join) a refresh. Returns immediately; the job runs in the background of this process. */
export function startRefresh(trigger: "scheduled" | "manual" | "worker"): { jobId: string; coalesced: boolean } {
  const d = db();
  syncSourceRows();
  backfillLocations(); // give previously unmapped stories their closest defensible country (no-op once done)
  ensureClusterVersion(); // re-cluster existing data once if the clustering algorithm changed
  // Abandon stale jobs left behind by a crashed process.
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  d.prepare("UPDATE jobs SET status='failed', finished_at=?, error='abandoned (no heartbeat: the process running it stopped)' WHERE status='running' AND COALESCE(heartbeat_at, started_at) < ?").run(nowIso(), staleBefore);
  const running = d.prepare("SELECT id FROM jobs WHERE status='running' ORDER BY started_at DESC LIMIT 1").get() as { id: string } | undefined;
  if (running) return { jobId: running.id, coalesced: true };
  const id = `job-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  d.prepare("INSERT INTO jobs (id, trigger, status, started_at, phase, stats_json, heartbeat_at) VALUES (?,?, 'running', ?, 'queued', ?, ?)").run(id, trigger, nowIso(), JSON.stringify(emptyStats()), nowIso());
  g.__nsJobRunning = id;
  const beat = setInterval(() => { try { db().prepare("UPDATE jobs SET heartbeat_at=? WHERE id=? AND status='running'").run(nowIso(), id); } catch { /* ignore */ } }, HEARTBEAT_MS);
  void execute(id, trigger).catch((e) => {
    const j = getJob(id);
    save(id, j?.stats ?? emptyStats(), { status: "failed", finished: true, error: String(e).slice(0, 300) });
  }).finally(() => { clearInterval(beat); g.__nsJobRunning = null; });
  return { jobId: id, coalesced: false };
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const q = [...items];
  await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { for (let x = q.shift(); x !== undefined; x = q.shift()) await fn(x); }));
}

const backoffMs = (failures: number) => Math.min(30 * 60_000, 60_000 * 2 ** Math.max(0, failures - 1));

async function execute(jobId: string, trigger: string) {
  const d = db();
  const stats = emptyStats();
  const connectors = buildConnectors();
  const rows = new Map((d.prepare("SELECT * FROM sources").all() as SourceRow[]).map((r) => [r.id, r]));
  stats.phase = "fetching";
  const active: SourceConnector[] = [];
  for (const c of connectors) {
    const row = rows.get(c.id)!;
    const reason = c.unavailable?.();
    if (!row.enabled) { stats.connectors[c.id] = { status: "skipped", fetched: 0, added: 0, duplicates: 0, error: "disabled" }; continue; }
    if (reason) { stats.connectors[c.id] = { status: "not-configured", fetched: 0, added: 0, duplicates: 0, error: reason }; // Not an attempt: recording one would start the quota-guard window and delay the first real fetch after a key is added.
      d.prepare("UPDATE sources SET last_status='not-configured', last_error=?, last_attempt_at=NULL WHERE id=?").run(reason, c.id); continue; }
    if (trigger !== "manual" && row.consecutive_failures >= 3 && row.last_attempt_at && Date.now() - +new Date(row.last_attempt_at) < backoffMs(row.consecutive_failures)) { stats.connectors[c.id] = { status: "skipped", fetched: 0, added: 0, duplicates: 0, error: `backing off after ${row.consecutive_failures} failures` }; continue; }
    // Quota guard: free API tiers have small daily quotas, so each provider has a minimum gap between runs (applies to manual refreshes too).
    if (c.minIntervalMs && row.last_attempt_at && row.last_status !== "not-configured" && Date.now() - +new Date(row.last_attempt_at) < c.minIntervalMs) {
      const mins = Math.ceil((c.minIntervalMs - (Date.now() - +new Date(row.last_attempt_at))) / 60_000);
      stats.connectors[c.id] = { status: "skipped", fetched: 0, added: 0, duplicates: 0, error: `quota guard: next run in ~${mins} min` };
      continue;
    }
    stats.connectors[c.id] = { status: "pending", fetched: 0, added: 0, duplicates: 0 };
    active.push(c);
  }
  save(jobId, stats);

  const runOne = async (c: SourceConnector) => {
    const row = rows.get(c.id)!;
    const cp = stats.connectors[c.id];
    cp.status = "running"; save(jobId, stats);
    const runStart = nowIso();
    let http: number | undefined;
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), budgetFor(c.kind));
      const res = await Promise.race([
        c.fetch({ cursor: row.cursor, signal: ac.signal, log: () => undefined }),
        new Promise<never>((_, rej) => ac.signal.addEventListener("abort", () => rej(new ConnectorError("network", `timed out after ${budgetFor(c.kind) / 1000}s (provider too slow)`)))),
      ]).finally(() => clearTimeout(timer));
      http = res.httpStatus;
      const counts = storeArticles(res.articles);
      cp.fetched = res.articles.length; cp.added = counts.added; cp.duplicates = counts.duplicates; cp.warnings = res.warnings;
      cp.status = res.notModified ? "not-modified" : "ok";
      stats.discovered += counts.discovered; stats.added += counts.added; stats.updated += counts.updated; stats.duplicates += counts.duplicates; stats.seen += counts.seen;
      d.prepare("UPDATE sources SET cursor=?, last_attempt_at=?, last_success_at=?, last_status=?, last_error=?, consecutive_failures=0 WHERE id=?")
        .run(res.nextCursor, runStart, nowIso(), res.notModified ? "not-modified" : "ok", res.warnings?.length ? res.warnings.join(" | ").slice(0, 400) : null, c.id);
      d.prepare("INSERT INTO sync_runs (job_id, source_id, started_at, finished_at, status, fetched, new_articles, updated_articles, duplicates, http_status, error) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
        .run(jobId, c.id, runStart, nowIso(), cp.status, cp.fetched, counts.added, counts.updated, counts.duplicates, http ?? null, res.warnings?.join(" | ").slice(0, 400) ?? null);
    } catch (e) {
      const err = e instanceof ConnectorError ? e : new ConnectorError("network", e instanceof Error ? e.message : String(e));
      cp.status = err.kind === "rate-limit" ? "rate-limited" : "failed"; cp.error = `${err.kind}: ${err.message}`.slice(0, 300);
      stats.failures.push({ source: c.id, error: cp.error });
      d.prepare("UPDATE sources SET last_attempt_at=?, last_status=?, last_error=?, consecutive_failures=consecutive_failures+1 WHERE id=?").run(runStart, cp.status, cp.error, c.id);
      d.prepare("INSERT INTO sync_runs (job_id, source_id, started_at, finished_at, status, http_status, error) VALUES (?,?,?,?,?,?,?)").run(jobId, c.id, runStart, nowIso(), cp.status, err.httpStatus ?? null, cp.error);
    }
    save(jobId, stats);
  };

  // API providers run alongside the RSS pool so one provider never blocks the others.
  const slow = active.filter((c) => c.kind !== "rss");
  const fast = active.filter((c) => !slow.includes(c));
  await Promise.all([pool(fast, 6, runOne), ...slow.map(runOne)]);

  stats.phase = "clustering"; save(jobId, stats);
  const cl = clusterNewArticles();
  stats.eventsCreated = cl.created; stats.eventsUpdated = cl.updated; save(jobId, stats);

  stats.phase = "analysing"; save(jobId, stats);
  const an = await analyzePending();
  stats.analysed = an.analysed; stats.analysisFailed = an.failed; stats.filtered = an.filtered; save(jobId, stats);

  stats.phase = "notifying"; save(jobId, stats);
  stats.newNotifications = syncNotifications();

  const attempted = active.length;
  const failed = Object.values(stats.connectors).filter((c) => c.status === "failed" || c.status === "rate-limited").length;
  const status = attempted === 0 ? "failed" : failed === 0 ? "succeeded" : failed === attempted ? "failed" : "partial";
  stats.phase = "done";
  save(jobId, stats, { status, finished: true, error: attempted === 0 ? "No source was available to run" : undefined });
}

export function sourceHealth() {
  const rows = db().prepare("SELECT * FROM sources ORDER BY kind, name").all() as SourceRow[];
  const now = Date.now();
  return rows.map((r) => {
    const age = r.last_success_at ? now - +new Date(r.last_success_at) : null;
    const state = !r.enabled ? "disabled" : r.last_status === "not-configured" ? "not-configured" : r.last_success_at == null ? (r.last_attempt_at ? "failing" : "never-run") : r.consecutive_failures > 0 ? "degraded" : age! > 40 * 60_000 ? "stale" : "healthy";
    const lr = db().prepare("SELECT status, fetched, new_articles, updated_articles, duplicates FROM sync_runs WHERE source_id=? ORDER BY id DESC LIMIT 1").get(r.id) as { status: string; fetched: number; new_articles: number; updated_articles: number; duplicates: number } | undefined;
    const total = (db().prepare("SELECT COUNT(*) c FROM articles WHERE source_id=?").get(r.id) as { c: number }).c;
    return { lastRun: lr ? { fetched: lr.fetched ?? 0, newArticles: lr.new_articles ?? 0, updated: lr.updated_articles ?? 0, duplicates: lr.duplicates ?? 0, status: lr.status } : null, totalArticles: total, id: r.id, kind: r.kind, name: r.name, category: r.category, url: r.url, enabled: !!r.enabled, state, lastAttemptAt: r.last_attempt_at, lastSuccessAt: r.last_success_at, lastStatus: r.last_status, lastError: r.last_error, consecutiveFailures: r.consecutive_failures };
  });
}
