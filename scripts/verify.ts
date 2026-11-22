/**
 * End-to-end engine verification against a LOCAL fixture server that serves real RSS over HTTP.
 * This is a test harness: its articles are fixtures and are never presented as live news. It exercises the real connectors,
 * normalisation, dedupe, clustering, analysis, jobs and notifications. Run: npm run verify
 */
import fs from "fs";
import http from "http";
import path from "path";

const DIR = path.join(process.cwd(), ".data");
fs.mkdirSync(DIR, { recursive: true });
const DB = path.join(DIR, "verify.db");
for (const f of [DB, DB + "-wal", DB + "-shm"]) fs.rmSync(f, { force: true });
process.env.NORTHSTAR_DB_PATH = DB;
process.env.NORTHSTAR_SCHEDULER = "off";

type Item = { title: string; link: string; desc: string; ageMin: number };
const feeds: Record<string, { items: Item[]; mode: "ok" | "500" | "429" }> = { a: { items: [], mode: "ok" }, b: { items: [], mode: "ok" }, c: { items: [], mode: "ok" } };
// Fixed reference time: a real feed's publish times do not drift forward between requests, so neither may the fixture's.
const T0 = Date.now();
const xml = (name: string, items: Item[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>${name}</title>${items.map((i) => `<item><title><![CDATA[${i.title}]]></title><link>${i.link}</link><description><![CDATA[${i.desc}]]></description><pubDate>${new Date(T0 - i.ageMin * 60000).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`;
const server = http.createServer((req, res) => {
  const f = feeds[(req.url ?? "").replace(/^\/feed-|\.xml.*$/g, "")];
  if (!f) { res.writeHead(404).end(); return; }
  if (f.mode === "500") { res.writeHead(500).end("boom"); return; }
  if (f.mode === "429") { res.writeHead(429, { "Retry-After": "1" }).end("slow down"); return; }
  res.writeHead(200, { "Content-Type": "application/rss+xml" }).end(xml(req.url!, f.items));
});

const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  const mk = (id: string, publisher: string, sourceType: string, reliability: number) => ({ id: `fx-${id}`, name: `Fixture ${publisher}`, url: `${base}/feed-${id}.xml`, category: "AI & models", publisher, sourceType, reliability, region: "North America" });
  const cfgPath = path.join(DIR, "verify-sources.json");
  fs.writeFileSync(cfgPath, JSON.stringify({ eventRegistry: { id: "eventregistry", name: "ER", enabled: false, requiresEnv: "X", keywords: [] }, rss: [mk("a", "Fixture Wire A", "news", 0.8), mk("b", "Fixture OpenAI News", "primary", 0.95), mk("c", "Fixture Wire C", "news", 0.7)] }));
  process.env.NORTHSTAR_SOURCES_FILE = cfgPath;

  const { db } = await import("../src/lib/engine/db");
  const { startRefresh, getJob } = await import("../src/lib/engine/ingest");
  const { loadLiveEvents, liveNotifications } = await import("../src/lib/engine/read");
  const { analyzePending } = await import("../src/lib/engine/intel/analyze");
  const wait = async (id: string) => { for (;;) { const j = getJob(id)!; if (j.status !== "running") return j; await new Promise((r) => setTimeout(r, 200)); } };
  const run = async () => wait(startRefresh("manual").jobId);

  // ---- Scenario 1: a source publishes new articles ----
  feeds.a.items = [
    { title: "OpenAI cuts flagship model API prices by 55%", link: `${base}/a/openai-cut?utm_source=feed`, desc: "OpenAI said API pricing for its flagship model falls to $1.10 per million tokens for input, effective 1 December.", ageMin: 20 },
    { title: "OpenAI cuts flagship model API prices by 55%", link: `${base}/a/openai-cut-syndicated`, desc: "OpenAI said API pricing for its flagship model falls to $1.10 per million tokens for input, effective 1 December.", ageMin: 18 },
    { title: "Texas heatwave strains grid as demand hits record", link: `${base}/a/texas`, desc: "Operators asked consumers to conserve power.", ageMin: 30 },
  ];
  feeds.b.items = [{ title: "OpenAI announces lower API pricing for its flagship model", link: `${base}/b/openai-pricing`, desc: "We are reducing API prices for our flagship model. Input tokens will cost 55% less starting 1 December.", ageMin: 25 }];
  feeds.c.items = [{ title: "Anthropic updates Claude API pricing", link: `${base}/c/anthropic`, desc: "Anthropic published a pricing update for the Claude API.", ageMin: 40 }];
  let j = await run();
  check("1. Articles discovered, normalised and stored", j.stats.discovered === 5 && j.stats.added >= 4, `discovered ${j.stats.discovered}, new ${j.stats.added}`);
  const arts = db().prepare("SELECT canonical_url, original_url, publisher, content_hash FROM articles").all() as { canonical_url: string; original_url: string; publisher: string; content_hash: string }[];
  check("1b. Canonical URL strips tracking params; original URL preserved", arts.some((a) => a.canonical_url.endsWith("/a/openai-cut") && a.original_url.includes("utm_source")), "");
  check("2. Syndicated duplicate removed (same headline, different URL)", j.stats.duplicates === 1, `duplicates ${j.stats.duplicates}`);
  let evs = loadLiveEvents();
  const openai = evs.find((e) => e.analysis.key === "llm-pricing");
  check("3. Related articles from different publishers clustered into ONE event", !!openai && openai.articleCount === 2 && openai.sourceCount === 2, `articles ${openai?.articleCount}, publishers ${openai?.sourceCount}`);
  check("4. Event analysed against NexusFlow: direct relevance → For You", openai?.feed === "for-you" && openai.relevance === "direct", `feed ${openai?.feed}`);
  const fx = openai?.analysis.effects.map((e) => `${e.assumptionId}:${e.effect}`) ?? [];
  check("5. Assumption connections cite internal evidence (A-04 challenges at 55%)", fx.includes("A-04:challenges") && fx.includes("A-02:pressures"), fx.join(", "));
  check("6. Impact is separate from coverage (2 articles, critical impact)", openai?.impact === "critical" && openai.articleCount === 2, `impact ${openai?.impact}, materiality ${openai?.materiality}`);
  check("7. Primary source lifts confidence; recommendation carries owner, timeframe, consequences", openai?.analysis.confidence === "high" && !!openai.analysis.recommendations[0]?.ifNot && !!openai.analysis.recommendations[0]?.ownerHint, `confidence ${openai?.analysis.confidence}`);
  check("8. Irrelevant event (Texas grid) is filtered from For You and Explore", !evs.some((e) => /Texas/.test(e.headline)), "");
  const anth = evs.find((e) => /Anthropic/.test(e.headline));
  check("9. Unclear direction from a lone secondary source → 'insufficient evidence', no implications drawn", anth?.analysisStatus === "insufficient" && anth.analysis.confidence === "low", `status ${anth?.analysisStatus}`);
  const n1 = liveNotifications();
  check("10. Notifications generated once per event/owner", n1.filter((n) => n.eventId === openai?.id && n.audience === "me").length === 1 && n1.some((n) => n.audience === "owner" && n.to === "Karthik Iyer"), `${n1.length} notifications`);

  // ---- Scenario 2: nothing new ----
  const evCount = (db().prepare("SELECT COUNT(*) c FROM events").get() as { c: number }).c;
  j = await run();
  check("11. No new articles: refresh completes with nothing re-processed (incremental, idempotent)", j.stats.added === 0 && j.stats.eventsCreated === 0 && j.stats.analysed === 0 && (db().prepare("SELECT COUNT(*) c FROM events").get() as { c: number }).c === evCount, `new ${j.stats.added}, analysed ${j.stats.analysed}`);
  check("11b. Feed conditional/cursor logic: unchanged items are not re-fetched as new", j.stats.discovered === 0, `discovered ${j.stats.discovered}`);
  check("11c. Notifications not duplicated on a no-change refresh", liveNotifications().length === n1.length, "");

  // ---- Scenario 3: new coverage arrives for an existing event ----
  feeds.c.items = [{ title: "OpenAI price cut: what a 55% API reduction means for startups", link: `${base}/c/openai-startups`, desc: "Analysts say OpenAI's lower API pricing per million tokens will reshape startup margins.", ageMin: 2 }, ...feeds.c.items];
  j = await run();
  evs = loadLiveEvents();
  const openai2 = evs.find((e) => e.analysis.key === "llm-pricing");
  check("12. New coverage UPDATES the existing event (same id), no duplicate event", j.stats.eventsUpdated === 1 && j.stats.eventsCreated === 0 && openai2?.id === openai?.id && openai2?.articleCount === 3, `updated ${j.stats.eventsUpdated}, created ${j.stats.eventsCreated}, articles ${openai2?.articleCount}`);
  check("12b. Publisher count grows (3) while impact is unchanged", openai2?.sourceCount === 3 && openai2.materiality === openai?.materiality, `publishers ${openai2?.sourceCount}, materiality ${openai2?.materiality}`);
  const hist = db().prepare("SELECT kind FROM event_history WHERE event_id=?").all(openai!.id) as { kind: string }[];
  check("12c. Event retains history/provenance", hist.some((h) => h.kind === "created") && hist.filter((h) => h.kind === "article_added").length >= 2, hist.map((h) => h.kind).join(","));
  const meNotes = liveNotifications().filter((n) => n.eventId === openai!.id && n.audience === "me");
  check("12d. New coverage does not issue a duplicate notification", meNotes.length === 1, `${meNotes.length} for this event`);

  // ---- Scenario 4: provider outage + rate limit ----
  feeds.b.mode = "500"; feeds.a.mode = "429";
  feeds.c.items = [{ title: "Fixture: extra unrelated AI agents story", link: `${base}/c/extra`, desc: "A new framework for AI agents was released.", ageMin: 1 }, ...feeds.c.items];
  j = await run();
  check("13. Provider outage (HTTP 500) and rate limit (429) are recorded per connector", j.stats.connectors["fx-b"].status === "failed" && j.stats.connectors["fx-a"].status === "rate-limited", `fx-b ${j.stats.connectors["fx-b"].status}, fx-a ${j.stats.connectors["fx-a"].status}`);
  check("13b. Other providers keep running; job is 'partial', not failed", j.status === "partial" && j.stats.connectors["fx-c"].status === "ok" && j.stats.added === 1, `status ${j.status}, fx-c new ${j.stats.connectors["fx-c"].added}`);
  const src = db().prepare("SELECT id, consecutive_failures, last_status, cursor FROM sources WHERE id IN ('fx-a','fx-b')").all() as { id: string; consecutive_failures: number; last_status: string; cursor: string }[];
  check("13c. Failed source keeps its cursor and records failure count", src.every((s) => s.consecutive_failures === 1 && s.cursor), JSON.stringify(src.map((s) => [s.id, s.last_status, s.consecutive_failures])));
  check("13d. Previously analysed events are untouched by the outage", loadLiveEvents().some((e) => e.id === openai!.id), "");
  feeds.b.mode = "ok"; feeds.a.mode = "ok";
  j = await run();
  const recovered = db().prepare("SELECT consecutive_failures FROM sources WHERE id='fx-a'").get() as { consecutive_failures: number };
  check("14. Sources recover: failure counter resets after a good run", recovered.consecutive_failures === 0 && j.status === "succeeded", `status ${j.status}`);

  // ---- Scenario 5: failed analysis is never shown as insight ----
  const victim = (db().prepare("SELECT e.id id FROM events e JOIN articles a ON a.event_id=e.id WHERE a.headline LIKE '%extra unrelated%' LIMIT 1").get() as { id: string } | undefined)?.id;
  if (victim) {
    db().prepare("UPDATE articles SET entities_json='{not json' WHERE event_id=?").run(victim);
    db().prepare("UPDATE events SET analysis_status='pending' WHERE id=?").run(victim);
    const r = await analyzePending();
    const st = db().prepare("SELECT analysis_status s FROM events WHERE id=?").get(victim) as { s: string };
    check("15. Failed analysis is recorded and the event is NOT exposed as an insight", r.failed >= 1 && st.s === "failed" && !loadLiveEvents().some((e) => e.id === victim), `status ${st.s}`);
  } else check("15. Failed analysis handling", false, "no victim event found");

  // ---- Scenario 6: refresh coalescing ----
  const first = startRefresh("manual"); const second = startRefresh("scheduled"); const third = startRefresh("manual");
  check("16. Concurrent refresh requests coalesce onto one job (manual during scheduled)", !first.coalesced && second.coalesced && third.coalesced && first.jobId === second.jobId && second.jobId === third.jobId, `${first.jobId}`);
  const jf = await wait(first.jobId);
  check("16b. A job is only 'succeeded' after the backend finishes all phases", jf.stats.phase === "done" && !!jf.finished_at, `phase ${jf.stats.phase}`);
  const jobs = db().prepare("SELECT COUNT(*) c FROM jobs").get() as { c: number };
  check("17. Job history is recorded", jobs.c === 6, `${jobs.c} jobs (5 runs + 1 coalesced burst)`);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  server.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
