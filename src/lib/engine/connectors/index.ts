import fs from "fs";
import baseConfig from "../sources.config.json";
import { db, nowIso } from "../db";
import { eventRegistryConnector } from "./eventregistry";
import { rssConnector, type RssFeedConfig } from "./rss";
import { arxivConnector, federalRegisterConnector, hackerNewsConnector, secConnector } from "./openapis";
import { googleNewsConnector, type TrustedPublishers } from "./googlenews";
import { gnewsConnector, guardianConnector, newsApiConnector, newsDataConnector } from "./newsapis";
import type { SourceConnector } from "./types";

// NORTHSTAR_SOURCES_FILE lets tests and deployments point the engine at a different source list without code changes.
const config: typeof baseConfig = process.env.NORTHSTAR_SOURCES_FILE ? JSON.parse(fs.readFileSync(process.env.NORTHSTAR_SOURCES_FILE, "utf8")) : baseConfig;

export const RSS_FEEDS = config.rss as unknown as RssFeedConfig[];

/** Publishers we already vet through direct feeds, so aggregator-discovered items from them inherit the right type. */
function trustedPublishers(): TrustedPublishers {
  const m: TrustedPublishers = new Map();
  for (const f of RSS_FEEDS) { try { m.set(new URL(f.url).hostname.replace(/^www\./, "").split(".").slice(-2).join("."), { publisher: f.publisher, sourceType: f.sourceType, reliability: f.reliability }); } catch { /* ignore */ } }
  return m;
}

type Section = { enabled?: boolean } & Record<string, unknown>;
const sections = config as unknown as Record<string, Section | undefined>;
/** Optional sections: a provider is built only if it is present and enabled in the config. */
const on = (k: string) => sections[k]?.enabled !== false && !!sections[k];

export function buildConnectors(): SourceConnector[] {
  const list: SourceConnector[] = [];
  list.push(eventRegistryConnector(config.eventRegistry));
  if (on("federalRegister")) list.push(federalRegisterConnector(sections.federalRegister as never));
  if (on("hackerNews")) list.push(hackerNewsConnector(sections.hackerNews as never));
  if (on("arxiv")) list.push(arxivConnector(sections.arxiv as never));
  if (on("sec")) list.push(secConnector(sections.sec as never));
  if (on("googleNews")) list.push(googleNewsConnector(sections.googleNews as never, trustedPublishers()));
  if (on("guardian")) list.push(guardianConnector(sections.guardian as never));
  if (on("newsapi")) list.push(newsApiConnector(sections.newsapi as never));
  if (on("gnews")) list.push(gnewsConnector(sections.gnews as never));
  if (on("newsdata")) list.push(newsDataConnector(sections.newsdata as never));
  for (const f of RSS_FEEDS) list.push(rssConnector(f));
  return list;
}

/** Register configured sources in the DB (preserving user enable/disable choices). */
export function syncSourceRows(connectors = buildConnectors()) {
  const d = db();
  const ins = d.prepare(`INSERT INTO sources (id, kind, name, url, category, enabled) VALUES (@id,@kind,@name,@url,@category,@enabled)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, url=excluded.url, category=excluded.category`);
  d.transaction(() => {
    // A provider removed from the configuration must not linger in the health panel as a failing source.
    const ids = connectors.map((c) => c.id);
    d.prepare(`DELETE FROM sources WHERE id NOT IN (${ids.map(() => "?").join(",")})`).run(...ids);
    for (const c of connectors) {
      const cfgEnabled = c.kind === "eventregistry" ? config.eventRegistry.enabled : true;
      ins.run({ id: c.id, kind: c.kind, name: c.name, url: c.url ?? null, category: c.category ?? null, enabled: cfgEnabled ? 1 : 0 });
    }
  })();
  return connectors;
}

export interface SourceRow {
  id: string; kind: string; name: string; url: string | null; category: string | null; enabled: number; cursor: string | null;
  last_attempt_at: string | null; last_success_at: string | null; last_status: string | null; last_error: string | null; consecutive_failures: number;
}
export const listSources = (): SourceRow[] => db().prepare("SELECT * FROM sources ORDER BY kind, name").all() as SourceRow[];
export function setSourceEnabled(id: string, enabled: boolean) {
  return db().prepare("UPDATE sources SET enabled=? WHERE id=?").run(enabled ? 1 : 0, id).changes > 0;
}
export { nowIso };
