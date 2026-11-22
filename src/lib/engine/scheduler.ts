import { lastSuccessfulJob, liveRunningJob, startRefresh, STALE_MS } from "./ingest";

/**
 * Server-side scheduler (never a browser timer). Runs inside the long-lived Node server via instrumentation.ts, or as a
 * standalone process via `npm run worker`. Overlap is impossible: startRefresh() coalesces onto any running job (DB-backed lock).
 */
export const INTERVAL_MS = Number(process.env.NORTHSTAR_REFRESH_INTERVAL_MS ?? 10 * 60_000);
const g = globalThis as unknown as { __nsSched?: { timer: NodeJS.Timeout; nextAt: number; startedAt: string } };

export const schedulerState = () => (g.__nsSched ? { running: true, nextAt: new Date(g.__nsSched.nextAt).toISOString(), startedAt: g.__nsSched.startedAt, intervalMs: INTERVAL_MS } : { running: false, nextAt: null, startedAt: null, intervalMs: INTERVAL_MS });

export function startScheduler(log: (m: string) => void = console.log) {
  if (g.__nsSched || process.env.NORTHSTAR_SCHEDULER === "off") return;
  const tick = () => {
    const r = startRefresh("scheduled");
    log(`[northstar] scheduled refresh ${r.coalesced ? "joined running job" : "started"}: ${r.jobId}`);
    if (g.__nsSched) g.__nsSched.nextAt = Date.now() + INTERVAL_MS;
  };
  const timer = setInterval(tick, INTERVAL_MS);
  timer.unref?.();
  g.__nsSched = { timer, nextAt: Date.now() + INTERVAL_MS, startedAt: new Date().toISOString() };
  // Catch up on boot if the last successful run is older than one interval. If a job from a previous (now dead) process is still
  // marked running, wait until its heartbeat has gone stale so we replace it instead of joining a job nobody is running.
  const last = lastSuccessfulJob();
  if (!last || Date.now() - +new Date(last.started_at) > INTERVAL_MS) setTimeout(tick, liveRunningJob() ? STALE_MS + 10_000 : 5_000).unref?.();
  log(`[northstar] scheduler started: every ${(INTERVAL_MS / 60000).toFixed(INTERVAL_MS % 60000 ? 1 : 0)} min`);
}
