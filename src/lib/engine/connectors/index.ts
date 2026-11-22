import fs from "fs";
import baseConfig from "../sources.config.json";
import { db, nowIso } from "../db";
import { eventRegistryConnector } from "./eventregistry";
import { gdeltConnector } from "./gdelt";
import { rssConnector, type RssFeedConfig } from "./rss";
import type { SourceConnector } from "./types";
import type { RawArticle } from "./types";

// NORTHSTAR_SOURCES_FILE lets tests and deployments point the engine at a different source list without code changes.
const config: typeof baseConfig = process.env.NORTHSTAR_SOURCES_FILE ? JSON.parse(fs.readFileSync(process.env.NORTHSTAR_SOURCES_FILE, "utf8")) : baseConfig;

export const RSS_FEEDS = config.rss as unknown as RssFeedConfig[];

/** Publisher domains we vet, so GDELT-discovered URLs from trusted domains inherit the right source type and reliability. */
function trustedDomains() {
  const m = new Map<string, { publisher: string; sourceType: RawArticle["sourceType"]; reliability: number }>();
  for (const f of RSS_FEEDS) {
    try { m.set(new URL(f.url).hostname.replace(/^www\./, "").split(".").slice(-2).join("."), { publisher: f.publisher, sourceType: f.sourceType, reliability: f.reliability }); } catch { /* ignore */ }
  }
  for (const [d, p] of Object.entries({ "reuters.com": ["Reuters", "news", 0.9], "ft.com": ["Financial Times", "news", 0.9], "bloomberg.com": ["Bloomberg", "news", 0.9], "wsj.com": ["The Wall Street Journal", "news", 0.9], "theinformation.com": ["The Information", "news", 0.8], "venturebeat.com": ["VentureBeat", "news", 0.7], "zdnet.com": ["ZDNET", "news", 0.7], "wired.com": ["Wired", "news", 0.8] } as Record<string, [string, RawArticle["sourceType"], number]>)) {
    if (!m.has(d)) m.set(d, { publisher: p[0], sourceType: p[1], reliability: p[2] });
  }
  return m;
}

export function buildConnectors(): SourceConnector[] {
  const list: SourceConnector[] = [];
  list.push(gdeltConnector(config.gdelt as never, trustedDomains()));
  list.push(eventRegistryConnector(config.eventRegistry));
  for (const f of RSS_FEEDS) list.push(rssConnector(f));
  return list;
}

/** Register configured sources in the DB (preserving user enable/disable choices). */
export function syncSourceRows(connectors = buildConnectors()) {
  const d = db();
  const ins = d.prepare(`INSERT INTO sources (id, kind, name, url, category, enabled) VALUES (@id,@kind,@name,@url,@category,@enabled)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, url=excluded.url, category=excluded.category`);
  d.transaction(() => {
    for (const c of connectors) {
      const cfgEnabled = c.kind === "gdelt" ? config.gdelt.enabled : c.kind === "eventregistry" ? config.eventRegistry.enabled : true;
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
