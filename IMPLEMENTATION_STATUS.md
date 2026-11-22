# Implementation status

Last verified: 22 Nov 2026. "Verified" means exercised in this repo with the result recorded here.

## Completed and verified
| Area | Result |
|---|---|
| RSS/Atom connector (30 vetted feeds; the only live news source) | **Verified live.** First real run: 551 articles from 30 real feeds (conditional GET, cursors, retry/backoff). `30 of 31 sources healthy` (the 31st is GDELT). |
| Normalisation | Canonical URL (tracking params stripped, original URL kept), content hash, language, author, snippet, location-with-basis, entities, topics, raw metadata. Publisher URL is never replaced by an aggregator URL. |
| Article dedupe | Real run removed 3 duplicates. Harness: syndicated copy with a different URL is removed; tracking-param variant maps to the same article. |
| Event clustering | Incremental average-link-style assignment; stable event ids; new coverage updates the existing event (harness checks 12–12d). Unrelated stories are not merged on one shared mention. |
| 10-minute scheduler | **Verified**: in-process scheduler fired unattended (`trigger: scheduled`) at a 20 s test interval and joined, not overlapped, a running job. Standalone `npm run worker` also provided. |
| Manual refresh | Async job, 202 + job id, live progress in the UI, summary (discovered / new events / updated / duplicates / failures). Verified in browser; three rapid clicks produced one job. A refresh is only reported complete after the backend marks it so. |
| Incremental + idempotent | Second real refresh: 0 new, 0 events created, 0 re-analysed. |
| Failure isolation | Harness: HTTP 500 and 429 on two feeds → recorded per connector, job `partial`, other feeds ingest, cursors kept, counters reset on recovery. Real: GDELT failing did not stop RSS. |
| Intelligence engine | Relevance gate → signal catalogue with per-assumption causal explanations → impact (materiality, independent of coverage) → direction → confidence (source-quality based) → recommendations with owner/timeframe/if-act/if-not/caveats. Real data produced: rupee strengthening → For You (low confidence); Anthropic IPO cluster of 10 articles → Explore as a dependency-vendor event; AWS changelog noise filtered. |
| Failed / insufficient analysis | Harness: corrupt event → `failed`, never exposed. Lone secondary source with unclear direction → `insufficient evidence`, no implications. (This test found and fixed a real batch-crash bug.) |
| Live vs demo separation | Top-bar switch; demo banner; `origin` on every event; demo stories carry a "Demo data" badge; demo clock vs real clock. |
| UI redesign | Minimal For You rows; staged story page (What happened / Why it matters / Evidence / What to do / limitations / follow-up); no sidebars on For You or story. Existing globe, company, actions, notifications, approval diff all preserved. Verified in browser at desktop width. |
| Human approval | Journey verified on fixture-fed live pipeline: story → evidence (exact Confluence passage + link) → proposed update diff → approve → audit entry stating nothing was written to Confluence. |
| Engine test harness | `npm run verify`: **27/27 engine checks pass** plus 21/21 clustering regression cases (fixture feeds served over real HTTP; fixtures are never shown as live news). |
| Build | `tsc`, ESLint and `next build` clean. |

## Feed coverage and clustering fix (22 Nov 2026)
**Diagnosis (real counts, before any change):** 553 articles → 550 unique (3 duplicates) → 481 events → 22 analysed (2 direct, 20 emerging) + 459 filtered; 0 unprocessed, 0 analysis failures. Nothing was lost in discovery, clustering or analysis. The "20 emerging" were never hidden by the pipeline: the For You header counted the *Explore* feed while the page only rendered For You. Of the 20, 5 were company-connected (vendor events) and 15 were topical discovery items with no NexusFlow link.
**Clustering bug:** the two rupee reports (14 minutes apart, same publisher, 93.15 vs "past 93") scored ~0.1 against a 0.2 threshold because the entity extractor emitted sentence fragments ("Friday. The") and the headlines shared one word.
**Fixes:** clean subject extraction with aliases; event-type, temporal, geographic and numeric-consistency signals; self-brand "hub" handling (AWS blog on AWS, OpenAI blog on OpenAI) so shared entity names alone never merge; place-conflict and disjoint-subject penalties. Existing data is re-clustered once when the algorithm version changes; event ids are preserved and every id that disappears is aliased to the event that absorbed it. Result on real data: Anthropic IPO is one event (13 articles, 5 publishers), the three rupee reports are one event, VMware vCenter (3 articles) and N-able (2) are single events, and the Portugal/Malta, OpenAI-blog, AWS-notice and Gemini false merges are gone.
**Feed model:** every event is exactly one tier: critical, important, emerging (company-connected; shown in For You), discovery (no company link; Explore only) or filtered. Counts in the UI are the lengths of the lists rendered beneath them. Relevance thresholds were not weakened: after correct clustering the real feed is 2 priority, 2 emerging, 12 discovery (508 events total = 2+2+12+492 filtered).
**Honest consequence:** correct clustering *reduced* the number of events, and a few single-source secondary stories that earlier cleared Explore's evidence bar only because they had been wrongly merged (JPMorgan/Visa email leak, Meta net-zero) now sit below it. That bar (a primary source or two independent publishers) was not changed.
**Also fixed:** a crashed process could leave a job marked running for 20 minutes and block every refresh; jobs now carry a heartbeat (stale after 3 minutes).
**Tests:** `npm run verify` = 21 clustering regression cases (12 must-merge incl. the exact rupee pair, 9 must-split) + 27 engine checks. All pass.

## Confluence write-back, permissions and hosting (22 Nov 2026)
- **Write-back (comment only):** after approving a proposal you can review the exact text and post it as a labelled footer comment. It never edits a page body. Gated three ways (server flag `ATLASSIAN_ALLOW_WRITE`, per-integration permission in Settings, explicit confirmation). The result is recorded only by the server; a browser cannot forge "posted".
  Verified: `npm run verify:writeback` (20/20, against a local **mock** of the Confluence v2 API) and a full API integration run of the real route against the mock (gating, approval, one POST, double-post refused, audit entry). **Not verified against the real Atlassian site** (no token).
- **Live claim hardened:** Atlassian is only labelled live if pages and epics actually came back; an empty response is a failed sync.
- **Hosting:** standalone build, Dockerfile, compose file, optional Basic-auth login (`NORTHSTAR_ACCESS_PASSWORD`), `/api/health`. Verified by building the image and running it: login enforced (401 without, 200 with), health open, native SQLite works, scheduler starts on boot, data survives restarts via the volume. See `HOSTING.md`.
- **Bug found by that test:** after a restart the new process joined the dead process's job and nothing ran for up to ~13 minutes. Stale detection is now ~75 s and boot catch-up waits for it; verified by redeploying onto a volume holding a stuck job (recovered and ran, 508 events).
- Data is fictional, so the login is optional; the one hard guard is write-back on a public instance with no login (it would let anyone use your Atlassian token).

## GDELT removed (22 Nov 2026)
GDELT was dropped: from this network and from Railway it was throttled (HTTP 429), reset TLS, or returned "Invalid query", never delivered an article, and made every refresh take ~3.5 minutes. Removing it plus the earlier circuit-breaker/time-budget work (a provider can now delay a job by at most 40 s; RSS 40 s, API providers 70 s) leaves refreshes at ~20 s locally. Source registration also deletes stale rows so a removed provider can't linger in Pipeline health.
Candidate replacements tested for reachability from this network (no key unless stated): Hacker News Algolia API works; Federal Register API works (US regulation, 1,635 AI-related documents); arXiv API works over HTTPS; Google News RSS works but its links are news.google.com redirects, not publisher URLs (provenance rule), so not recommended; Guardian and NewsAPI.org need a free key; SEC EDGAR returned 403 (needs a registered User-Agent). None of these is implemented yet.

## News providers added (22 Nov 2026)
| Provider | Key | Status |
|---|---|---|
| RSS/Atom (30 feeds) | none | **Verified live** |
| US Federal Register (agency-filtered: OCC/Treasury, Fed, FDIC, CFPB, SEC, FTC, NIST) | none | **Verified live** (23 documents / 14 days from real API; regulator = primary source) |
| Hacker News (Algolia, min 15 points) | none | **Verified live** (community: low reliability, needs corroboration) |
| arXiv | none | **Verified live** (research: needs corroboration) |
| Guardian, NewsAPI.org, GNews, NewsData.io | free key | Implemented; **parsing verified against documented response shapes (stubbed fetch), live acceptance unverified without a key** |
| SEC EDGAR filings | `SEC_USER_AGENT` | Implemented; unverified (403 from this network without a registered User-Agent) |
| Event Registry | paid key | Implemented; unverified |
| Google News RSS search (6 queries, ~158 articles/run) | none | **Verified live.** Unofficial feed (can change or throttle without notice). Google no longer exposes publisher URLs (0/12 links decodable), so each article keeps an opaque news.google.com redirect link, takes the publisher name/homepage from the item's own `<source>`, and is flagged `via Google News (redirect link)` in the data and the story sources list. Unwrapping the links needs an undocumented endpoint, which is deliberately not used. Brought corroboration the direct feeds lacked (rupee story: 1 → 14 publishers; OCC AI examiner framework; EU AI Act after the Digital Omnibus). |
Safeguards: per-provider minimum interval (quota guard, also on manual refresh), fail-fast on the first auth/rate-limit/network failure, 70 s time budget per API provider, and a rule that routes weak-connection + weak-evidence items (no primary source, one publisher, only "informs/review" effects) to Explore instead of For You's Emerging list. A URL first seen via a weaker route (Hacker News) is upgraded to the stronger provenance when the authoritative source (e.g. the vendor's feed) later reports it.
Real-run yield: the three new live providers fetched 45 articles and none of the Federal Register or Hacker News items passed the relevance gate that day: the gate working, not a fault.

## Guided tour for reviewers (22 Nov 2026)
A 22-step walkthrough that spotlights the real UI, navigates between pages and explains what each part does and what to check: navigation, Live vs Demo, role personalisation, refresh and pipeline health, For You tiers, the five layers of a story, the globe, Company, Actions, Alerts, Settings and the source engine, ending with a reviewer quick-check list and the honesty labels to look for.
Starts automatically on a first visit (once data has loaded); replay from the **Tour** button; `?tour=1` forces it, `?tour=0` suppresses it. Keyboard: ← → Enter, Esc. A "Steps" menu jumps to any step. Respects reduced motion. "Seen" is remembered per browser (localStorage), not shared between viewers.
Verified in a real browser: all 22 steps find their target, navigate across pages, keep the card on-screen, and finishing returns to For You. Found and fixed during testing: cards were never truly centred (the entrance animation overrode the CSS transform) and the last step overflowed the viewport. Known limits: story steps use the first available story, so Live data with no stories skips them; desktop layout only.

## Not verified / incomplete (be sceptical of these)
- **LLM verification layer: implemented, UNVERIFIED** (needs `ANTHROPIC_API_KEY`). Without it the rule catalogue does the analysis and every story says so under "Analysis limitations".
- **Atlassian live REST mode: UNVERIFIED** (no API token). Internal passages come from the synced snapshot of the real site, labelled as such.
- **Live news currently yields few For You items** (2 rupee stories at the time of verification). That is the honest output: nothing else in the real feeds connected to NexusFlow's assumptions. The engine only knows the signals in `intel/signals.ts`; developments outside that catalogue reach Explore at best.
- Clustering is a deterministic fingerprint method (subjects, event type, time, place, figures, headline overlap), not embeddings. Known limits: very different wording of one event can still split (e.g. the analyst report "rupee appreciation may cut IT earnings" is kept apart from the market-move reports, which is defensible but a judgement call); recurring notices of the same kind (two RBI repo auctions) can merge. Events are only re-merged on an algorithm-version re-cluster.
- Location is only set when a place or institution is named in coverage; otherwise the event has none and is excluded from the globe (listed as "without a determined location"). GDELT's source country is not used as event location.
- Only headlines and publisher snippets are analysed; no full-text extraction, no paywall access, no page scraping (so robots.txt is not in play: only publisher-offered feeds/APIs are read).
- SQLite on local disk; not suitable for serverless. A Postgres adapter is the next step. No retention/pruning job yet.
- Notifications are persisted and de-duplicated (one record per event/owner; only a tier escalation re-issues). Slack/email delivery remains a labelled demo preview.
- Desktop only, as requested; no mobile/tablet testing was done.

## Required credentials (all optional)
`ATLASSIAN_*` (live Confluence/Jira), `EVENT_REGISTRY_API_KEY`, `ANTHROPIC_API_KEY`. RSS needs none.

## How to verify live ingestion yourself
1. `npm run ingest` → expect "discovered ~500+, new …", failures listing only providers that are down.
2. `sqlite3 .data/northstar.db "select source_id,count(*) from articles group by 1 order by 2 desc limit 5"` → real publishers.
3. Open an article's link from any story: it goes to the original publisher.
4. `npm run ingest` again immediately → 0 new (incremental).
5. `npm run verify` → 27/27.
