/**
 * Standalone ingestion worker (deployment): `npm run worker` loops every 10 minutes, `npm run ingest` runs once.
 * Uses the same engine and the same SQLite file as the web app, so it is safe to run alongside it (DB-backed job lock).
 */
import { getJob, startRefresh } from "../src/lib/engine/ingest";
import { INTERVAL_MS } from "../src/lib/engine/scheduler";

const once = process.argv.includes("--once");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function cycle() {
  const { jobId, coalesced } = startRefresh(once ? "manual" : "worker");
  console.log(`[worker] job ${jobId}${coalesced ? " (joined existing)" : ""}`);
  for (;;) {
    await sleep(2000);
    const j = getJob(jobId);
    if (!j) return;
    if (j.status !== "running") {
      const s = j.stats;
      console.log(`[worker] ${j.status}: discovered ${s.discovered}, new ${s.added}, dupes ${s.duplicates}, events +${s.eventsCreated}/~${s.eventsUpdated}, analysed ${s.analysed}, failures ${s.failures.length}`);
      for (const f of s.failures) console.log(`[worker]   ! ${f.source}: ${f.error}`);
      return;
    }
    if (process.stdout.isTTY) process.stdout.write(`\r[worker] ${j.stats.phase}...   `);
  }
}

(async () => {
  do {
    await cycle();
    if (once) break;
    await sleep(INTERVAL_MS);
  } while (true);
  process.exit(0);
})();
