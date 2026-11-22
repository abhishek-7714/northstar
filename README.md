# Northstar

Executive intelligence: Discover → Connect → Recommend → Act. Demo company: NexusFlow (fictional).
See `IMPLEMENTATION_STATUS.md` for exactly what is verified, unverified and incomplete.

## Run

    npm install
    cp .env.example .env.local        # everything is optional
    npm run dev -- -p 3100            # web app + in-process 10-minute scheduler
    npm run worker                    # (alternative) standalone worker loop, every 10 min
    npm run ingest                    # one refresh from the terminal
    npm run verify                    # 21 clustering regression cases + 27 end-to-end engine checks (local fixture feeds)
    npm run verify:clustering         # just the clustering regression suite
    npm run verify:providers          # provider mapping/error tests (stubbed fetch)
    npm run verify:writeback          # Confluence write-back guard rails (local mock)

Hosting (Docker, optional login, Confluence permissions): see `HOSTING.md`.

**First visit:** a short 7-step guided tour starts automatically and shows the main features (replay with the **Tour** button; `?tour=1` forces it, `?tour=0` hides it).

The top-bar switch chooses **Live** (ingested news) or **Demo data** (seeded illustrative stories). They are never mixed and demo stories are never labelled live.

## Architecture (src/lib/engine)
    sources.config.json  → connectors/{rss,openapis,newsapis,eventregistry}.ts → normalize.ts → store.ts (SQLite)
    store.ts: article dedupe (canonical URL, content hash, headline similarity) → incremental event clustering
    intel/signals.ts + analyze.ts: relevance gate → assumption matching → impact/direction/confidence → recommendations
    ingest.ts: async jobs, per-connector isolation, retry/backoff, DB-backed lock (refresh requests coalesce)
    scheduler.ts / instrumentation.ts / scripts/worker.ts: the 10-minute cadence
    read.ts, payload.ts, /api/{intel,refresh,sources}: what the UI reads
Human decisions (feedback, approvals, owner responses) live in `.data/state.json`, keyed by stable event id, so re-analysis never overwrites them.

## Operate
- **Providers**: no key needed for RSS/Atom (30 feeds), the US Federal Register, Hacker News and arXiv. Free-key providers (Guardian, NewsAPI.org, GNews, NewsData.io), SEC EDGAR (needs `SEC_USER_AGENT`) and Event Registry show "Needs credentials" until configured. Each provider has a minimum interval between runs to protect free-tier quotas. An LLM verification layer needs `ANTHROPIC_API_KEY`.
- **Manual refresh**: the Refresh button (For You / Explore / Settings) or `curl -X POST localhost:3100/api/refresh` (returns 202 + job id; poll `GET /api/refresh?job=<id>`).
- **Job history & source health**: Settings → Source engine, or `GET /api/refresh`, or `sqlite3 .data/northstar.db "select * from jobs order by started_at desc limit 5"`.
- **Add an RSS feed**: append an object to `rss` in `src/lib/engine/sources.config.json` (id, name, url, category, publisher, sourceType, reliability). Fetch the URL first and confirm it parses; never guess a feed URL.
- **Add a connector**: implement `SourceConnector` (`connectors/types.ts`: `fetch(ctx) → {articles, nextCursor}`), register it in `connectors/index.ts → buildConnectors()`. The pipeline needs no change.
- **Demo ↔ live**: top-bar switch (stored per user in app state).
- **Troubleshoot**: Settings → Source engine shows each source's last error. `rate-limited` = provider throttled us (we back off up to 30 min); `Needs credentials` = a key is missing; `Failing` = no successful run yet.
- **Deploy**: run one web process (scheduler on) or run web with `NORTHSTAR_SCHEDULER=off` plus one `npm run worker`. The engine uses SQLite on local disk, so use a persistent volume; serverless platforms need Postgres (see status file).
