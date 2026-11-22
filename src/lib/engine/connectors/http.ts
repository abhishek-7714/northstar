import { ConnectorError, UA, sleep, withRetry, type RawArticle } from "./types";

/** JSON/text GET with the error taxonomy every connector shares (rate-limit / auth / http / network / parse). */
export async function fetchText(url: string, opts: { headers?: Record<string, string>; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<{ body: string; status: number }> {
  let r: Response;
  try {
    r = await fetch(url, { headers: { "User-Agent": UA, ...opts.headers }, signal: AbortSignal.any([AbortSignal.timeout(opts.timeoutMs ?? 20_000), ...(opts.signal ? [opts.signal] : [])]), redirect: "follow" });
  } catch (e) {
    throw new ConnectorError("network", e instanceof Error ? `${e.message}${(e as { cause?: Error }).cause ? `: ${(e as { cause?: Error }).cause?.message}` : ""}` : "fetch failed");
  }
  const body = await r.text();
  if (r.status === 429) throw new ConnectorError("rate-limit", "HTTP 429 Too Many Requests (quota or rate limit)", Number(r.headers.get("retry-after") ?? 0) * 1000 || undefined, 429);
  if (r.status === 401 || r.status === 403) throw new ConnectorError("auth", `HTTP ${r.status}: key rejected, quota exhausted, or access refused`, undefined, r.status);
  if (!r.ok) throw new ConnectorError("http", `HTTP ${r.status}`, undefined, r.status);
  return { body, status: r.status };
}

export async function fetchJson<T = unknown>(url: string, opts: { headers?: Record<string, string>; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const { body } = await fetchText(url, opts);
  try { return JSON.parse(body) as T; } catch { throw new ConnectorError("parse", `Non-JSON response: ${body.slice(0, 80).replace(/\s+/g, " ")}`); }
}

/**
 * Run a provider's queries one after another. Collects per-query warnings, retries transient failures once, and stops early when the
 * provider is clearly refusing us (auth/rate-limit/network on the very first query), so a broken provider fails fast.
 */
export async function runQueries<Q extends { id: string }>(queries: Q[], gapMs: number, one: (q: Q) => Promise<RawArticle[]>, log?: (m: string) => void): Promise<{ articles: RawArticle[]; warnings: string[] }> {
  const articles: RawArticle[] = [];
  const warnings: string[] = [];
  let ok = 0;
  for (let i = 0; i < queries.length; i++) {
    if (i > 0 && gapMs) await sleep(gapMs);
    try {
      articles.push(...(await withRetry(() => one(queries[i]), { retries: 1, baseMs: Math.max(gapMs, 800), log })));
      ok++;
    } catch (e) {
      warnings.push(`query ${queries[i].id}: ${e instanceof Error ? e.message : String(e)}`);
      if (ok === 0 && e instanceof ConnectorError && ["rate-limit", "auth", "network"].includes(e.kind)) { warnings.push(`stopped after the first failure (${queries.length - i - 1} queries skipped)`); break; }
    }
  }
  if (ok === 0) throw new ConnectorError("network", `Provider unavailable: ${warnings[0] ?? "no response"}`);
  return { articles, warnings };
}

export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "unknown"; } };
export const isoDay = (iso: string) => iso.slice(0, 10);
