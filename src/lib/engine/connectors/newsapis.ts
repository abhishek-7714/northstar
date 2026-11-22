import { ConnectorError, type FetchContext, type FetchResult, type RawArticle, type SourceConnector } from "./types";
import { fetchJson, isoDay, runQueries } from "./http";
import { parseDate } from "../normalize";

/* =====================================================================================
   Key-based news APIs. Each needs its own env var and shows "Needs credentials" without it.
   Licensing notes: Guardian = free non-commercial key (credit The Guardian); NewsAPI.org free = development only, 24h delay;
   GNews/NewsData free tiers = small daily quotas. We store headline, snippet, publisher and the publisher's original URL only.
   STATUS: implemented against each provider's documented API; UNVERIFIED without a key (see IMPLEMENTATION_STATUS.md).
   ===================================================================================== */
interface Q { id: string; q: string }
interface KeyedCfg { queries: Q[]; requiresEnv: string; minIntervalMin?: number }
const since = (ctx: FetchContext, h: number) => (ctx.cursor ? new Date(ctx.cursor) : new Date(Date.now() - h * 3600_000));

function keyed(def: { id: string; kind: SourceConnector["kind"]; name: string; url: string; category: string; defaultInterval: number; gapMs: number; run: (key: string, q: Q, s: Date, ctx: FetchContext) => Promise<RawArticle[]> }) {
  return (cfg: KeyedCfg): SourceConnector => ({
    id: def.id, kind: def.kind, name: def.name, url: def.url, category: def.category, minIntervalMs: (cfg.minIntervalMin ?? def.defaultInterval) * 60_000,
    unavailable: () => (process.env[cfg.requiresEnv] ? null : `${cfg.requiresEnv} is not set`),
    async fetch(ctx): Promise<FetchResult> {
      const key = process.env[cfg.requiresEnv];
      if (!key) throw new ConnectorError("not-configured", `${cfg.requiresEnv} is not set`);
      const s = since(ctx, 24);
      let newest = +s;
      const { articles, warnings } = await runQueries(cfg.queries, def.gapMs, async (q) => {
        const items = await def.run(key, q, s, ctx);
        for (const a of items) newest = Math.max(newest, +new Date(a.publishedAt));
        return items;
      }, ctx.log);
      return { articles, nextCursor: new Date(newest).toISOString(), warnings };
    },
  });
}

/** The Guardian Open Platform: https://open-platform.theguardian.com/documentation/ */
export const guardianConnector = keyed({
  id: "guardian", kind: "guardian", name: "The Guardian", url: "https://content.guardianapis.com/search", category: "News", defaultInterval: 30, gapMs: 300,
  async run(key, q, s, ctx) {
    const url = `https://content.guardianapis.com/search?q=${encodeURIComponent(q.q)}&from-date=${isoDay(s.toISOString())}&order-by=newest&page-size=30&show-fields=trailText,byline&api-key=${encodeURIComponent(key)}`;
    const j = await fetchJson<{ response?: { results?: { webTitle: string; webUrl: string; webPublicationDate: string; fields?: { trailText?: string; byline?: string } }[] } }>(url, { signal: ctx.signal });
    return (j.response?.results ?? []).flatMap((r): RawArticle[]  => {
      const published = parseDate(r.webPublicationDate);
      return published && +new Date(published) > +s ? [{ url: r.webUrl, title: r.webTitle, publisher: "The Guardian", publishedAt: published, summary: r.fields?.trailText, author: r.fields?.byline, language: "en", sourceId: "guardian", connector: "guardian", sourceType: "news", reliability: 0.85, location: null, tags: ["News"], raw: { query: q.id } }] : [];
    });
  },
});

/** NewsAPI.org: https://newsapi.org/docs/endpoints/everything (free plan: development use only, 100 requests/day, 24h delay) */
export const newsApiConnector = keyed({
  id: "newsapi", kind: "newsapi", name: "NewsAPI.org", url: "https://newsapi.org/v2/everything", category: "News", defaultInterval: 240, gapMs: 500,
  async run(key, q, s, ctx) {
    const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(q.q)}&from=${encodeURIComponent(s.toISOString())}&language=en&sortBy=publishedAt&pageSize=30`;
    const j = await fetchJson<{ status?: string; code?: string; message?: string; articles?: { source?: { name?: string }; author?: string; title: string; description?: string; url: string; publishedAt: string }[] }>(url, { headers: { "X-Api-Key": key }, signal: ctx.signal });
    if (j.status === "error") throw new ConnectorError(j.code === "rateLimited" ? "rate-limit" : "http", `NewsAPI: ${j.message ?? j.code}`);
    return (j.articles ?? []).flatMap((a): RawArticle[] => a.title && a.title !== "[Removed]" && a.url ? [{ url: a.url, title: a.title, publisher: a.source?.name ?? "NewsAPI", publishedAt: a.publishedAt, summary: a.description, author: a.author, language: "en", sourceId: "newsapi", connector: "newsapi", sourceType: "news", reliability: 0.6, location: null, tags: ["News"], raw: { query: q.id } }] : []);
  },
});

/** GNews: https://gnews.io/docs/v4 (free plan: 100 requests/day, 10 articles per request) */
export const gnewsConnector = keyed({
  id: "gnews", kind: "gnews", name: "GNews", url: "https://gnews.io/api/v4/search", category: "News", defaultInterval: 180, gapMs: 500,
  async run(key, q, s, ctx) {
    const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(q.q)}&lang=en&max=10&sortby=publishedAt&from=${encodeURIComponent(s.toISOString().replace(/\.\d+Z$/, "Z"))}&apikey=${encodeURIComponent(key)}`;
    const j = await fetchJson<{ articles?: { title: string; description?: string; url: string; publishedAt: string; source?: { name?: string } }[] }>(url, { signal: ctx.signal });
    return (j.articles ?? []).map((a): RawArticle => ({ url: a.url, title: a.title, publisher: a.source?.name ?? "GNews", publishedAt: a.publishedAt, summary: a.description, language: "en", sourceId: "gnews", connector: "gnews", sourceType: "news", reliability: 0.6, location: null, tags: ["News"], raw: { query: q.id } }));
  },
});

/** NewsData.io: https://newsdata.io/documentation (free plan: 200 credits/day, ~10 articles per credit) */
export const newsDataConnector = keyed({
  id: "newsdata", kind: "newsdata", name: "NewsData.io", url: "https://newsdata.io/api/1/latest", category: "News", defaultInterval: 120, gapMs: 500,
  async run(key, q, _s, ctx) {
    const url = `https://newsdata.io/api/1/latest?apikey=${encodeURIComponent(key)}&q=${encodeURIComponent(q.q)}&language=en`;
    const j = await fetchJson<{ status?: string; results?: { title: string; link: string; description?: string; pubDate?: string; source_name?: string; creator?: string[] | null }[] }>(url, { signal: ctx.signal });
    return (j.results ?? []).flatMap((a): RawArticle[] => {
      const published = parseDate(a.pubDate ? a.pubDate.replace(" ", "T") + "Z" : null);
      return published && a.link && a.title ? [{ url: a.link, title: a.title, publisher: a.source_name ?? "NewsData", publishedAt: published, summary: a.description ?? undefined, author: a.creator?.[0], language: "en", sourceId: "newsdata", connector: "newsdata", sourceType: "news", reliability: 0.6, location: null, tags: ["News"], raw: { query: q.id } }] : [];
    });
  },
});
