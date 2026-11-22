import type { GeoPoint, SourceType } from "../../types";

/** What every connector returns. Provider specifics live in `raw`; everything else is normalised downstream. */
export interface RawArticle {
  url: string;
  title: string;
  publisher: string;
  publishedAt: string;
  summary?: string;
  author?: string;
  language?: string;
  sourceId: string; // configured source (feed/query) this came from
  connector: string; // provider id: rss, eventregistry, federalregister, hackernews, arxiv, sec, guardian, newsapi, gnews, newsdata
  sourceType: SourceType;
  reliability: number; // 0..1 prior for the publisher/source
  location?: GeoPoint | null;
  tags?: string[];
  raw?: unknown;
}

export interface FetchContext {
  /** Opaque cursor from the previous successful run (ETag, timestamp, etc.). */
  cursor: string | null;
  /** Hard time budget signal. */
  signal?: AbortSignal;
  log: (msg: string) => void;
}

export interface FetchResult {
  articles: RawArticle[];
  /** Cursor to persist only if the whole fetch succeeded. */
  nextCursor: string | null;
  httpStatus?: number;
  notModified?: boolean;
  /** Partial failures (e.g. one query of a multi-query provider failed) that did not abort the run. */
  warnings?: string[];
}

export type ConnectorErrorKind = "rate-limit" | "network" | "http" | "parse" | "auth" | "not-configured";
export class ConnectorError extends Error {
  constructor(public kind: ConnectorErrorKind, message: string, public retryAfterMs?: number, public httpStatus?: number) {
    super(message);
  }
}

/** A configured source: one RSS feed or one Event Registry query-set. */
export interface SourceConnector {
  id: string;
  kind: "rss" | "eventregistry" | "federalregister" | "hackernews" | "arxiv" | "sec" | "guardian" | "newsapi" | "gnews" | "newsdata" | "googlenews";
  name: string;
  url?: string;
  category?: string;
  /** Returns a reason string if the connector cannot run (e.g. missing API key). */
  unavailable?: () => string | null;
  /** Quota guard: minimum time between runs of this provider across jobs (free API tiers have small daily quotas). */
  minIntervalMs?: number;
  fetch: (ctx: FetchContext) => Promise<FetchResult>;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retry with exponential backoff for transient failures; honours Retry-After on rate limits. */
export async function withRetry<T>(fn: () => Promise<T>, opts: { retries?: number; baseMs?: number; log?: (m: string) => void } = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (e) {
      const err = e as ConnectorError;
      const transient = err instanceof ConnectorError && (err.kind === "network" || err.kind === "rate-limit" || (err.kind === "http" && (err.httpStatus ?? 500) >= 500));
      if (!transient || attempt >= retries) throw e;
      const wait = Math.min(err.retryAfterMs ?? (opts.baseMs ?? 800) * 2 ** attempt, 20_000);
      opts.log?.(`retry ${attempt + 1}/${retries} in ${wait}ms: ${err.message}`);
      await sleep(wait);
      attempt++;
    }
  }
}

export const UA = "Northstar-IntelligenceEngine/0.2 (executive news intelligence prototype; respects publisher terms; headlines+summaries only)";
