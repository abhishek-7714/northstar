import { ConnectorError, UA, sleep, withRetry, type FetchContext, type FetchResult, type RawArticle, type SourceConnector } from "./types";
import { parseDate } from "../normalize";

/**
 * GDELT DOC 2.0 (https://api.gdeltproject.org/api/v2/doc/doc). Free, no key. Terms: max one request per ~5 seconds;
 * GDELT returns metadata only (URL, title, domain, language, source country, seen-date), never article text.
 * Publisher = the article's own domain; we always keep the publisher URL GDELT reports.
 */
export interface GdeltConfig {
  minIntervalMs: number; maxRecordsPerQuery: number;
  queries: { id: string; q: string; topic: string }[];
}

const gdeltTime = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "");

async function call(url: string, signal?: AbortSignal): Promise<unknown> {
  // GDELT occasionally resets TLS connections from some networks; the same public endpoint is reachable over plain HTTP.
  // No credentials or private data are sent, only the public search query.
  const attempt = async (u: string) => {
    let r: Response;
    try {
      r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.any([AbortSignal.timeout(25_000), ...(signal ? [signal] : [])]) });
    } catch (e) {
      throw new ConnectorError("network", e instanceof Error ? `${e.message}${(e as { cause?: Error }).cause ? `: ${(e as { cause?: Error }).cause?.message}` : ""}` : "fetch failed");
    }
    const body = await r.text();
    if (r.status === 429 || /limit requests to one every/i.test(body)) throw new ConnectorError("rate-limit", "GDELT rate limit (one request per 5 seconds)", 7000, 429);
    if (!r.ok) throw new ConnectorError("http", `HTTP ${r.status}`, undefined, r.status);
    if (!body.trim()) return { articles: [] };
    try { return JSON.parse(body); } catch { throw new ConnectorError("parse", `Non-JSON response: ${body.slice(0, 80)}`); }
  };
  try {
    return await attempt(url);
  } catch (e) {
    if (e instanceof ConnectorError && e.kind === "network" && url.startsWith("https:")) return attempt(url.replace(/^https:/, "http:"));
    throw e;
  }
}

export function gdeltConnector(cfg: GdeltConfig, trustedDomains: Map<string, { publisher: string; sourceType: RawArticle["sourceType"]; reliability: number }>): SourceConnector {
  return {
    id: "gdelt", kind: "gdelt", name: "GDELT DOC 2.0", url: "https://api.gdeltproject.org/api/v2/doc/doc",
    async fetch(ctx: FetchContext): Promise<FetchResult> {
      const since = ctx.cursor ? new Date(ctx.cursor) : new Date(Date.now() - 24 * 3600_000);
      const articles: RawArticle[] = [];
      const warnings: string[] = [];
      let ok = 0;
      let newest = since.getTime();
      for (let i = 0; i < cfg.queries.length; i++) {
        const q = cfg.queries[i];
        if (i > 0) await sleep(cfg.minIntervalMs);
        const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q.q)}&mode=ArtList&format=json&maxrecords=${cfg.maxRecordsPerQuery}&sort=DateDesc&startdatetime=${gdeltTime(since)}&enddatetime=${gdeltTime(new Date())}`;
        try {
          const data = (await withRetry(() => call(url, ctx.signal), { retries: 1, baseMs: cfg.minIntervalMs, log: ctx.log })) as { articles?: Record<string, string>[] };
          ok++;
          for (const a of data.articles ?? []) {
            const published = parseDate(a.seendate);
            if (!a.url || !a.title || !published) continue;
            newest = Math.max(newest, +new Date(published));
            const domain = (a.domain ?? new URL(a.url).hostname).replace(/^www\./, "");
            const trusted = [...trustedDomains.entries()].find(([d]) => domain === d || domain.endsWith("." + d))?.[1];
            articles.push({
              url: a.url, title: a.title, publisher: trusted?.publisher ?? domain, publishedAt: published, language: (a.language ?? "English").slice(0, 2).toLowerCase() === "en" ? "en" : a.language,
              sourceId: "gdelt", connector: "gdelt", sourceType: trusted?.sourceType ?? "news", reliability: trusted?.reliability ?? 0.45,
              location: null, tags: [q.topic], raw: { query: q.id, sourcecountry: a.sourcecountry, domain, socialimage: a.socialimage },
            });
          }
        } catch (e) {
          warnings.push(`query ${q.id}: ${e instanceof Error ? e.message : String(e)}`);
          // Circuit breaker: if GDELT is throttling or unreachable, hammering the remaining queries only prolongs the failure
          // (and keeps the IP throttled). Stop now; the next scheduled run will try again after backoff.
          if (ok === 0 && e instanceof ConnectorError && (e.kind === "rate-limit" || e.kind === "network" || e.kind === "auth")) {
            warnings.push(`stopped after the first failure (${cfg.queries.length - i - 1} queries skipped)`);
            break;
          }
          if (e instanceof ConnectorError && e.kind === "rate-limit") await sleep(cfg.minIntervalMs);
        }
      }
      if (ok === 0) throw new ConnectorError("network", `GDELT unavailable: ${warnings[0] ?? "no response"}`);
      return { articles, nextCursor: new Date(Math.max(newest, since.getTime())).toISOString(), warnings };
    },
  };
}
