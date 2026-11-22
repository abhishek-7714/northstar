import { ConnectorError, UA, withRetry, type FetchContext, type FetchResult, type RawArticle, type SourceConnector } from "./types";
import { parseDate } from "../normalize";

/**
 * Event Registry / NewsAPI.ai (https://eventregistry.org). Requires EVENT_REGISTRY_API_KEY. Licence-gated: Northstar stores
 * only title, short snippet, publisher and the publisher's own URL, and never requests article bodies.
 * STATUS: implemented against the public `article/getArticles` contract; UNVERIFIED without a key.
 */
export function eventRegistryConnector(cfg: { keywords: string[] }): SourceConnector {
  return {
    id: "eventregistry", kind: "eventregistry", name: "Event Registry (NewsAPI.ai)", url: "https://eventregistry.org/api/v1/article/getArticles",
    unavailable: () => (process.env.EVENT_REGISTRY_API_KEY ? null : "EVENT_REGISTRY_API_KEY is not set"),
    async fetch(ctx: FetchContext): Promise<FetchResult> {
      const key = process.env.EVENT_REGISTRY_API_KEY;
      if (!key) throw new ConnectorError("not-configured", "EVENT_REGISTRY_API_KEY is not set");
      const since = ctx.cursor ? new Date(ctx.cursor) : new Date(Date.now() - 24 * 3600_000);
      const body = {
        action: "getArticles", keyword: cfg.keywords, keywordOper: "or", keywordLoc: "title,body", lang: "eng",
        dateStart: since.toISOString().slice(0, 10), articlesSortBy: "date", articlesCount: 100, articlesPage: 1,
        includeArticleBody: false, includeArticleBasicInfo: true, resultType: "articles", apiKey: key,
      };
      const res = await withRetry(async () => {
        let r: Response;
        try {
          r = await fetch("https://eventregistry.org/api/v1/article/getArticles", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": UA }, body: JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
        } catch (e) { throw new ConnectorError("network", e instanceof Error ? e.message : "fetch failed"); }
        if (r.status === 401 || r.status === 403) throw new ConnectorError("auth", `HTTP ${r.status}: invalid API key or plan limit`, undefined, r.status);
        if (r.status === 429) throw new ConnectorError("rate-limit", "Event Registry rate limit", Number(r.headers.get("retry-after") ?? 0) * 1000 || undefined, 429);
        if (!r.ok) throw new ConnectorError("http", `HTTP ${r.status}`, undefined, r.status);
        return r;
      }, { log: ctx.log });
      const json = (await res.json()) as { articles?: { results?: Record<string, unknown>[] }; error?: string };
      if (json.error) throw new ConnectorError("http", String(json.error));
      let newest = +since;
      const articles: RawArticle[] = [];
      for (const a of json.articles?.results ?? []) {
        const published = parseDate(String(a.dateTimePub ?? a.dateTime ?? ""));
        const url = String(a.url ?? "");
        if (!published || !url || !a.title) continue;
        newest = Math.max(newest, +new Date(published));
        const src = a.source as { title?: string } | undefined;
        articles.push({
          url, title: String(a.title), publisher: src?.title ?? new URL(url).hostname, publishedAt: published,
          summary: typeof a.body === "string" ? a.body.slice(0, 400) : undefined, language: "en",
          sourceId: "eventregistry", connector: "eventregistry", sourceType: "news", reliability: 0.6, location: null, raw: { uri: a.uri, eventUri: a.eventUri },
        });
      }
      return { articles, nextCursor: new Date(newest).toISOString(), httpStatus: res.status };
    },
  };
}
