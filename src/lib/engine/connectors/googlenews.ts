import type { SourceType } from "../../types";
import { parseFeed } from "./rss";
import { fetchText, hostOf, runQueries } from "./http";
import { parseDate } from "../normalize";
import type { FetchContext, FetchResult, RawArticle, SourceConnector } from "./types";

/**
 * Google News RSS search (unofficial, no key, personal-use feed: it can change or throttle without notice).
 * PROVENANCE: Google no longer exposes the publisher's article URL in the feed. Links are opaque news.google.com redirects, and the
 * only way to unwrap them is an undocumented endpoint, which we do not use. So every article from here carries `via: "Google News"`,
 * the publisher name/homepage come from the item's own <source> element, and the UI labels the link as a redirect.
 */
interface Q { id: string; q: string }
export type TrustedPublishers = Map<string, { publisher: string; sourceType: SourceType; reliability: number }>;

export function googleNewsConnector(cfg: { queries: Q[]; when?: string; maxPerQuery?: number; minIntervalMin?: number }, trusted: TrustedPublishers): SourceConnector {
  const text = (v: unknown): string => (v == null ? "" : typeof v === "string" ? v : typeof v === "object" ? String((v as Record<string, unknown>)["#text"] ?? "") : String(v));
  return {
    id: "googlenews", kind: "googlenews", name: "Google News (RSS search)", url: "https://news.google.com/rss/search", category: "News",
    minIntervalMs: (cfg.minIntervalMin ?? 20) * 60_000,
    async fetch(ctx: FetchContext): Promise<FetchResult> {
      const since = ctx.cursor ? new Date(ctx.cursor) : new Date(Date.now() - 48 * 3600_000);
      let newest = +since;
      const { articles, warnings } = await runQueries(cfg.queries, 1000, async (q) => {
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${q.q} when:${cfg.when ?? "2d"}`)}&hl=en-US&gl=US&ceid=US:en`;
        const { body } = await fetchText(url, { signal: ctx.signal, headers: { Accept: "application/rss+xml, text/xml" } });
        const out: RawArticle[] = [];
        for (const it of parseFeed(body).items) {
          const link = text(it.link).trim();
          const rawTitle = text(it.title).replace(/\s+/g, " ").trim();
          const published = parseDate(text(it.pubDate));
          if (!link.startsWith("https://news.google.com/") || !rawTitle || !published || +new Date(published) <= +since) continue;
          const src = it.source as Record<string, string> | undefined;
          const pubName = text(src).trim() || "Unknown publisher";
          const home = src?.["@_url"] ?? "";
          // Google appends " - Publisher" to every headline; the publisher is recorded separately.
          const title = rawTitle.endsWith(` - ${pubName}`) ? rawTitle.slice(0, -(pubName.length + 3)) : rawTitle;
          const known = [...trusted.entries()].find(([h]) => hostOf(home) === h || hostOf(home).endsWith("." + h))?.[1];
          newest = Math.max(newest, +new Date(published));
          out.push({
            url: link, title, publisher: known?.publisher ?? pubName, publishedAt: published, language: "en", sourceId: "googlenews", connector: "googlenews",
            sourceType: known?.sourceType ?? "news", reliability: known ? Math.min(known.reliability, 0.7) : 0.55, location: null, tags: ["News"],
            raw: { via: "Google News", redirectLink: true, publisherHome: home, query: q.id },
          });
          if (out.length >= (cfg.maxPerQuery ?? 40)) break;
        }
        return out;
      }, ctx.log);
      return { articles, nextCursor: new Date(newest).toISOString(), warnings };
    },
  };
}
