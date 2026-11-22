/**
 * Provider mapping tests. The keyed providers cannot be called live without credentials, so this stubs `fetch` with responses in each
 * provider's DOCUMENTED shape and checks the mapping, error taxonomy and fail-fast behaviour. These prove our parsing, NOT that the live
 * services accept our requests (that stays "unverified" until a key is supplied).
 */
import { guardianConnector, gnewsConnector, newsApiConnector, newsDataConnector } from "../src/lib/engine/connectors/newsapis";
import { arxivConnector, federalRegisterConnector, hackerNewsConnector, secConnector } from "../src/lib/engine/connectors/openapis";
import { ConnectorError } from "../src/lib/engine/connectors/types";
import { googleNewsConnector } from "../src/lib/engine/connectors/googlenews";

const results: [boolean, string, string][] = [];
const check = (ok: boolean, name: string, detail = "") => { results.push([ok, name, detail]); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const hits: string[] = [];
let handler: (url: string, init?: RequestInit) => { status: number; body: unknown; text?: boolean } = () => ({ status: 200, body: {} });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); hits.push(url);
  const r = handler(url, init);
  return new Response(r.text ? String(r.body) : JSON.stringify(r.body), { status: r.status, headers: { "content-type": r.text ? "application/atom+xml" : "application/json" } });
}) as typeof fetch;

const recent = new Date(Date.now() - 3600_000).toISOString();
const ctx = (cursor: string | null = new Date(Date.now() - 48 * 3600_000).toISOString()) => ({ cursor, log: () => undefined });
const q = [{ id: "a", q: "openai" }, { id: "b", q: "pricing" }];

(async () => {
  // ---- Guardian ----
  process.env.G_KEY = "k";
  handler = () => ({ status: 200, body: { response: { results: [{ webTitle: "OpenAI cuts prices", webUrl: "https://www.theguardian.com/technology/2026/nov/22/openai-prices", webPublicationDate: recent, fields: { trailText: "<p>Prices fall.</p>", byline: "A Writer" } }] } } });
  let r = await guardianConnector({ queries: [q[0]], requiresEnv: "G_KEY" }).fetch(ctx());
  check(r.articles.length === 1 && r.articles[0].publisher === "The Guardian" && r.articles[0].url.startsWith("https://www.theguardian.com/") && r.articles[0].sourceType === "news", "Guardian: maps title, publisher URL, type", r.articles[0]?.title);
  check(hits.at(-1)!.includes("api-key=k") && hits.at(-1)!.includes("order-by=newest"), "Guardian: sends key and asks newest-first");

  // ---- NewsAPI.org ----
  process.env.N_KEY = "k";
  handler = () => ({ status: 200, body: { status: "ok", articles: [{ source: { name: "Reuters" }, author: "x", title: "Anthropic pricing update", description: "d", url: "https://www.reuters.com/a", publishedAt: recent }, { source: { name: "X" }, title: "[Removed]", url: "https://removed.com", publishedAt: recent }] } });
  r = await newsApiConnector({ queries: [q[0]], requiresEnv: "N_KEY" }).fetch(ctx());
  check(r.articles.length === 1 && r.articles[0].publisher === "Reuters" && r.articles[0].url === "https://www.reuters.com/a", "NewsAPI: keeps the publisher's own URL, drops [Removed] items");
  check((hits.at(-1) ?? "") .includes("newsapi.org") , "NewsAPI: calls the documented endpoint");

  // ---- GNews ----
  process.env.GN_KEY = "k";
  handler = () => ({ status: 200, body: { articles: [{ title: "EU AI Act guidance", description: "d", url: "https://www.politico.eu/x", publishedAt: recent, source: { name: "Politico Europe" } }] } });
  r = await gnewsConnector({ queries: [q[0]], requiresEnv: "GN_KEY" }).fetch(ctx());
  check(r.articles[0]?.publisher === "Politico Europe" && r.articles[0].url === "https://www.politico.eu/x", "GNews: maps publisher and original URL");

  // ---- NewsData.io ----
  process.env.ND_KEY = "k";
  handler = () => ({ status: 200, body: { status: "success", results: [{ title: "Rupee gains", link: "https://www.livemint.com/r", description: "d", pubDate: "2026-11-22 03:15:00", source_name: "Mint", creator: ["Writer"] }] } });
  r = await newsDataConnector({ queries: [q[0]], requiresEnv: "ND_KEY" }).fetch(ctx(new Date("2026-11-20").toISOString()));
  check(r.articles[0]?.publishedAt === "2026-11-22T03:15:00.000Z" && r.articles[0].publisher === "Mint", "NewsData: parses its UTC 'YYYY-MM-DD HH:mm:ss' timestamps", r.articles[0]?.publishedAt);

  // ---- Federal Register ----
  handler = () => ({ status: 200, body: { results: [{ title: "Guidance on Third-Party Risk Management", html_url: "https://www.federalregister.gov/documents/2026/11/21/2026-1/x", publication_date: "2026-11-21", abstract: "The agencies issue guidance.", agency_names: ["Comptroller of the Currency"], type: "Notice" }] } });
  r = await federalRegisterConnector({ queries: [q[0]] }).fetch(ctx());
  check(r.articles[0]?.sourceType === "regulator" && r.articles[0].title === "Comptroller of the Currency: Guidance on Third-Party Risk Management", "Federal Register: regulator source; issuing agency kept in the headline", r.articles[0]?.title);

  // ---- Hacker News ----
  handler = () => ({ status: 200, body: { hits: [{ objectID: "1", title: "OpenAI cuts API prices", url: "https://openai.com/index/x", created_at: recent, points: 120, num_comments: 40 }, { objectID: "2", title: "Ask HN: pricing?", created_at: recent, points: 30 }] } });
  r = await hackerNewsConnector({ queries: [q[0]] }).fetch(ctx());
  check(r.articles.length === 2 && r.articles[0].publisher === "openai.com" && r.articles[0].sourceType === "community" && r.articles[1].url === "https://news.ycombinator.com/item?id=2", "Hacker News: publisher = linked domain, type community, Ask HN keeps the HN link");
  check(hits.at(-1)!.includes("points%3E%3D15") || decodeURIComponent(hits.at(-1)!).includes("points>=15"), "Hacker News: applies the minimum-points curation filter");

  // ---- arXiv ----
  const atom = (d: string) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/2611.1v1</id><published>${d}</published><title>Calibrated abstention for agents</title><summary> We study hallucination. </summary><author><name>A. Researcher</name></author><link rel="alternate" href="https://arxiv.org/abs/2611.1v1"/></entry></feed>`;
  handler = () => ({ status: 200, text: true, body: atom(recent) });
  r = await arxivConnector({ queries: [q[0]] }).fetch(ctx());
  check(r.articles[0]?.sourceType === "research" && r.articles[0].url === "https://arxiv.org/abs/2611.1v1" && r.articles[0].publisher === "arXiv", "arXiv: Atom parsed; preprints typed 'research' (needs corroboration)");
  handler = () => ({ status: 200, text: true, body: atom("2020-01-01T00:00:00Z") });
  r = await arxivConnector({ queries: [q[0]] }).fetch(ctx());
  check(r.articles.length === 0, "arXiv: items older than the cursor are skipped (incremental)");

  // ---- SEC ----
  process.env.SEC_USER_AGENT = "Northstar test test@example.com";
  handler = () => ({ status: 200, body: { filings: { recent: { accessionNumber: ["0001108524-26-000100", "0001108524-26-000099"], filingDate: [new Date(Date.now() - 3600_000).toISOString().slice(0, 10), "2020-01-01"], form: ["8-K", "10-Q"], primaryDocument: ["crm-8k.htm", "crm-10q.htm"], primaryDocDescription: ["8-K", "10-Q"], items: ["2.02,9.01", ""] } } } });
  r = await secConnector({ companies: [{ name: "Salesforce", cik: "1108524" }] }).fetch(ctx());
  check(r.articles.length === 1 && r.articles[0].url === "https://www.sec.gov/Archives/edgar/data/1108524/000110852426000100/crm-8k.htm" && r.articles[0].title.startsWith("Salesforce files Form 8-K (items 2.02,9.01)"), "SEC: builds the filing URL and a factual headline; skips old filings", r.articles[0]?.title);
  delete process.env.SEC_USER_AGENT;
  check(!!secConnector({ companies: [] }).unavailable?.(), "SEC: reports 'needs credentials' without SEC_USER_AGENT");

  // ---- Google News RSS ----
  const rfc = new Date(Date.now() - 3600_000).toUTCString();
  const gx = `<?xml version="1.0"?><rss version="2.0"><channel><item><title>OpenAI cuts API prices by 55% - TechCrunch</title><link>https://news.google.com/rss/articles/CBMiOPAQUE?oc=5</link><pubDate>${rfc}</pubDate><source url="https://techcrunch.com">TechCrunch</source></item><item><title>Unrelated story - Some Blog</title><link>https://example.com/not-google</link><pubDate>${rfc}</pubDate><source url="https://someblog.example">Some Blog</source></item></channel></rss>`;
  handler = () => ({ status: 200, text: true, body: gx });
  const trusted = new Map([["techcrunch.com", { publisher: "TechCrunch", sourceType: "news" as const, reliability: 0.75 }]]);
  r = await googleNewsConnector({ queries: [q[0]] }, trusted).fetch(ctx());
  check(r.articles.length === 1, "Google News: only genuine news.google.com items are accepted");
  check(r.articles[0]?.title === "OpenAI cuts API prices by 55%" && r.articles[0].publisher === "TechCrunch", "Google News: strips the ' - Publisher' suffix; publisher comes from the <source> element", r.articles[0]?.title);
  check((r.articles[0]?.raw as { via?: string; redirectLink?: boolean })?.via === "Google News" && (r.articles[0]?.raw as { redirectLink?: boolean })?.redirectLink === true, "Google News: every article is flagged as a redirect link via Google News (provenance honesty)");
  check(r.articles[0]?.url.startsWith("https://news.google.com/rss/articles/") && r.articles[0].reliability <= 0.7, "Google News: the opaque link is kept as-is (never fabricated into a publisher URL); reliability capped");
  handler = () => ({ status: 200, text: true, body: gx.replace(new RegExp(rfc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "Mon, 01 Jan 2024 00:00:00 GMT") });
  r = await googleNewsConnector({ queries: [q[0]] }, trusted).fetch(ctx());
  check(r.articles.length === 0, "Google News: items older than the cursor are skipped");

  // ---- error taxonomy and fail-fast ----
  for (const [status, kind] of [[401, "auth"], [403, "auth"], [429, "rate-limit"]] as const) {
    handler = () => ({ status, body: {} }); hits.length = 0;
    try { await guardianConnector({ queries: q, requiresEnv: "G_KEY" }).fetch(ctx()); check(false, `HTTP ${status} → ${kind}`); }
    catch (e) { check(e instanceof ConnectorError && /unavailable/.test(e.message), `HTTP ${status} fails the provider cleanly`, e instanceof Error ? e.message.slice(0, 70) : ""); }
    check(hits.length <= 2, `HTTP ${status}: stops after the first failed query instead of hammering the provider`, `${hits.length} request(s) for ${q.length} queries (1 retry allowed)`);
  }
  handler = () => ({ status: 200, body: "<html>not json</html>", text: true });
  try { await newsApiConnector({ queries: [q[0]], requiresEnv: "N_KEY" }).fetch(ctx()); check(false, "Non-JSON response is an error"); } catch (e) { check(e instanceof Error, "Non-JSON response is a clean error, not a crash"); }
  delete process.env.G_KEY;
  check(!!guardianConnector({ queries: q, requiresEnv: "G_KEY" }).unavailable?.(), "Keyed provider without its env var reports 'needs credentials'");

  globalThis.fetch = realFetch;
  const bad = results.filter((x) => !x[0]).length;
  console.log(`\nproviders: ${results.length - bad}/${results.length} passed`);
  process.exit(bad ? 1 : 0);
})();
