import fs from "fs";
import baseConfig from "../sources.config.json";
import { db, nowIso } from "../db";
import { eventRegistryConnector } from "./eventregistry";
import { rssConnector, type RssFeedConfig } from "./rss";
import type { SourceConnector } from "./types";

// NORTHSTAR_SOURCES_FILE lets tests and deployments point the engine at a different source list without code changes.
const config: typeof baseConfig = process.env.NORTHSTAR_SOURCES_FILE ? JSON.parse(fs.readFileSync(process.env.NORTHSTAR_SOURCES_FILE, "utf8")) : baseConfig;

export const RSS_FEEDS = config.rss as unknown as RssFeedConfig[];

export function buildConnectors(): SourceConnector[] {
  const list: SourceConnector[] = [];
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
