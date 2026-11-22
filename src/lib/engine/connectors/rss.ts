import { XMLParser } from "fast-xml-parser";
import type { GeoPoint, SourceType } from "../../types";
import { ConnectorError, UA, withRetry, type FetchContext, type FetchResult, type RawArticle, type SourceConnector } from "./types";
import { parseDate } from "../normalize";

export interface RssFeedConfig {
  id: string; name: string; url: string; category: string; publisher: string;
  sourceType: SourceType; reliability: number; region?: string; defaultLocation?: GeoPoint; maxItems?: number;
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text", processEntities: true, trimValues: true });
const HORIZON_MS = 7 * 86400_000; // first run only looks back a week

const text = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === "object") return text((v as Record<string, unknown>)["#text"] ?? "");
  return "";
};
function linkOf(item: Record<string, unknown>): string {
  const l = item.link;
  if (typeof l === "string") return l;
  const arr = Array.isArray(l) ? l : l ? [l] : [];
  const alt = (arr as Record<string, string>[]).find((x) => typeof x === "object" && (!x["@_rel"] || x["@_rel"] === "alternate"));
  if (alt?.["@_href"]) return alt["@_href"];
  const first = arr[0];
  if (typeof first === "string") return first;
  if (first && typeof first === "object") return (first as Record<string, string>)["@_href"] ?? text(first);
  return text(item.guid).startsWith("http") ? text(item.guid) : "";
}

interface Cursor { etag?: string; lastModified?: string; lastItemAt?: string }

export function parseFeed(xml: string): { title: string; items: Record<string, unknown>[] } {
  const doc = parser.parse(xml);
  if (doc.rss?.channel) {
    const c = Array.isArray(doc.rss.channel) ? doc.rss.channel[0] : doc.rss.channel;
    const items = c.item ? (Array.isArray(c.item) ? c.item : [c.item]) : [];
    return { title: text(c.title), items };
  }
  if (doc.feed) {
    const e = doc.feed.entry ? (Array.isArray(doc.feed.entry) ? doc.feed.entry : [doc.feed.entry]) : [];
    return { title: text(doc.feed.title), items: e };
  }
  const rdf = doc["rdf:RDF"];
  if (rdf) return { title: text(rdf.channel?.title), items: rdf.item ? (Array.isArray(rdf.item) ? rdf.item : [rdf.item]) : [] };
  throw new ConnectorError("parse", "Not an RSS, Atom or RDF document");
}

export function rssConnector(cfg: RssFeedConfig): SourceConnector {
  return {
    id: cfg.id, kind: "rss", name: cfg.name, url: cfg.url, category: cfg.category,
    async fetch(ctx: FetchContext): Promise<FetchResult> {
      const cur: Cursor = ctx.cursor ? JSON.parse(ctx.cursor) : {};
      const res = await withRetry(async () => {
        let r: Response;
        try {
          r = await fetch(cfg.url, {
            headers: { "User-Agent": UA, Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8", ...(cur.etag ? { "If-None-Match": cur.etag } : {}), ...(cur.lastModified ? { "If-Modified-Since": cur.lastModified } : {}) },
            signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(ctx.signal ? [ctx.signal] : [])]),
            redirect: "follow",
          });
        } catch (e) {
          throw new ConnectorError("network", e instanceof Error ? e.message : "fetch failed");
        }
        if (r.status === 304) return r;
        if (r.status === 429) throw new ConnectorError("rate-limit", "429 Too Many Requests", Number(r.headers.get("retry-after") ?? 0) * 1000 || undefined, 429);
        if (r.status === 401 || r.status === 403) throw new ConnectorError("auth", `HTTP ${r.status}: feed refuses automated access`, undefined, r.status);
        // A 404 on a feed that has worked before is almost always a CDN/origin blip, so it is retried like a network error.
        // A feed that has never worked still fails immediately with the plain 404.
        if (r.status === 404 && ctx.cursor) throw new ConnectorError("network", "HTTP 404 on a feed that previously worked (treated as transient)", 1500, 404);
        if (!r.ok) throw new ConnectorError("http", `HTTP ${r.status}`, undefined, r.status);
        return r;
      }, { log: ctx.log });

      if (res.status === 304) return { articles: [], nextCursor: ctx.cursor, httpStatus: 304, notModified: true };
      const xml = await res.text();
      const feed = parseFeed(xml.replace(/^﻿/, ""));
      const since = cur.lastItemAt ? +new Date(cur.lastItemAt) : Date.now() - HORIZON_MS;
      const now = new Date().toISOString();
      let newest = cur.lastItemAt ? +new Date(cur.lastItemAt) : 0;
      const out: RawArticle[] = [];
      for (const it of feed.items) {
        const title = text(it.title).trim();
        const url = linkOf(it).trim();
        if (!title || !/^https?:\/\//.test(url)) continue;
        const published = parseDate(text(it.pubDate) || text(it["dc:date"]) || text(it.published) || text(it.updated)) ?? now;
        const t = +new Date(published);
        if (t <= since && cur.lastItemAt) continue; // incremental: only items newer than the last seen
        if (t < Date.now() - HORIZON_MS) continue;
        if (t > Date.now() + 3600_000) continue; // future-dated junk
        newest = Math.max(newest, t);
        out.push({
          url, title, publisher: cfg.publisher, publishedAt: published,
          summary: text(it.description) || text(it.summary) || text(it["content:encoded"]) || text(it.content),
          author: text(it["dc:creator"]) || text((it.author as { name?: unknown } | undefined)?.name ?? it.author) || undefined,
          language: "en", sourceId: cfg.id, connector: "rss", sourceType: cfg.sourceType, reliability: cfg.reliability,
          location: cfg.defaultLocation ? { ...cfg.defaultLocation, basis: "institution" } : null,
          tags: [cfg.category], raw: { guid: text(it.guid), feed: cfg.url },
        });
      }
      out.sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt));
      const limited = out.slice(0, cfg.maxItems ?? 40);
      return {
        articles: limited, httpStatus: res.status,
        nextCursor: JSON.stringify({ etag: res.headers.get("etag") ?? undefined, lastModified: res.headers.get("last-modified") ?? undefined, lastItemAt: newest ? new Date(newest).toISOString() : cur.lastItemAt } satisfies Cursor),
      };
    },
  };
}
