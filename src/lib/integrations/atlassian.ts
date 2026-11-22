import "server-only";
import snapshot from "../seed/atlassian.snapshot.json";
import { ASSUMPTIONS } from "../seed/company";
import type { ConfluencePage, JiraEpic, UpcomingDecision } from "../types";
import { writeCapability } from "./atlassian-write";

/**
 * Atlassian connector. Server-side only; credentials never reach the browser.
 *  - LIVE mode: ATLASSIAN_BASE_URL, ATLASSIAN_EMAIL, ATLASSIAN_API_TOKEN set -> reads Jira + Confluence REST APIs and verifies
 *    each assumption's exact passage against the live page body.
 *  - SNAPSHOT mode: no credentials -> reads a snapshot captured from the same real site (not a simulation) and says so.
 */
export interface AtlassianData {
  mode: "live" | "snapshot";
  site: string;
  syncedAt: string;
  error?: string;
  pages: ConfluencePage[];
  epics: JiraEpic[];
  decisions: UpcomingDecision[];
  verification: Record<string, "snapshot" | "live-verified" | "changed">;
  spaces: { key: string; name: string; pages: number }[];
  write: { available: boolean; reason?: string };
}

const snap = snapshot as unknown as {
  site: string; capturedAt: string; pages: ConfluencePage[]; epics: JiraEpic[]; decisions: UpcomingDecision[];
};

function summarizeSpaces(pages: ConfluencePage[]) {
  const m = new Map<string, { key: string; name: string; pages: number }>();
  for (const p of pages) {
    const cur = m.get(p.spaceKey) ?? { key: p.spaceKey, name: p.space, pages: 0 };
    cur.pages++;
    m.set(p.spaceKey, cur);
  }
  return [...m.values()];
}

function snapshotData(error?: string): AtlassianData {
  return {
    mode: "snapshot", site: snap.site, syncedAt: snap.capturedAt, error,
    pages: snap.pages, epics: snap.epics, decisions: snap.decisions,
    verification: Object.fromEntries(ASSUMPTIONS.map((a) => [a.id, "snapshot" as const])),
    spaces: summarizeSpaces(snap.pages), write: writeCapability(),
  };
}

const norm = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

function adfToText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: string; content?: unknown[] };
  if (n.text) return n.text;
  return (n.content ?? []).map(adfToText).join(" ");
}

let cache: { at: number; data: AtlassianData } | null = null;

export async function getAtlassianData(): Promise<AtlassianData> {
  const base = process.env.ATLASSIAN_BASE_URL;
  const email = process.env.ATLASSIAN_EMAIL;
  const token = process.env.ATLASSIAN_API_TOKEN;
  if (!base || !email || !token) return snapshotData();
  if (cache && Date.now() - cache.at < 60_000) return cache.data;

  const auth = "Basic " + Buffer.from(`${email}:${token}`).toString("base64");
  const headers = { Authorization: auth, Accept: "application/json" };
  try {
    const [jiraRes, confRes, spaceRes] = await Promise.all([
      fetch(`${base}/rest/api/3/search/jql?jql=${encodeURIComponent("project = KAN AND issuetype = Epic ORDER BY key ASC")}&fields=summary,status,description&maxResults=50`, { headers }),
      fetch(`${base}/wiki/api/v2/pages?limit=100&body-format=storage`, { headers }),
      fetch(`${base}/wiki/api/v2/spaces?limit=50`, { headers }),
    ]);
    if (!jiraRes.ok || !confRes.ok) throw new Error(`Atlassian responded ${jiraRes.status}/${confRes.status}`);
    const jira = await jiraRes.json();
    const conf = await confRes.json();
    const spaces = spaceRes.ok ? await spaceRes.json() : { results: [] };
    const spaceById = new Map<string, { key: string; name: string }>(
      (spaces.results ?? []).map((s: { id: string; key: string; name: string }) => [s.id, { key: s.key, name: s.name }]),
    );

    const epics: JiraEpic[] = (jira.issues ?? []).map((i: { key: string; fields: { summary: string; status: { name: string }; description: unknown } }) => {
      const desc = adfToText(i.fields.description);
      const owner = /Owner:\s*([^.]+)\./.exec(desc)?.[1]?.trim() ?? "Unassigned";
      const prd = /pages\/(\d+)/.exec(desc)?.[1];
      const known = snap.epics.find((e) => e.key === i.key);
      return {
        key: i.key, name: known?.name ?? i.fields.summary.split(":")[0], summary: i.fields.summary, status: i.fields.status.name,
        owner, milestone: known?.milestone ?? "", milestoneDate: known?.milestoneDate, prdPageId: prd, url: `${base}/browse/${i.key}`,
        shelved: /shelved/i.test(i.fields.summary) || /shelved/i.test(desc),
      } satisfies JiraEpic;
    });

    const bodies = new Map<string, string>();
    const pages: ConfluencePage[] = (conf.results ?? []).map((p: { id: string; title: string; spaceId: string; version?: { number: number; createdAt: string }; body?: { storage?: { value: string } }; _links?: { webui?: string } }) => {
      bodies.set(p.id, norm(p.body?.storage?.value ?? ""));
      const sp = spaceById.get(p.spaceId);
      return { id: p.id, title: p.title, space: sp?.name ?? p.spaceId, spaceKey: sp?.key ?? "", url: `${base}/wiki${p._links?.webui ?? ""}`, updated: p.version?.createdAt ?? "", version: p.version?.number };
    });

    // "Live" must mean content actually came back. An empty or malformed response is a failed sync, not a live one.
    if (pages.length === 0) throw new Error("Confluence returned no pages (check ATLASSIAN_BASE_URL and the account's access)");
    if (epics.length === 0) throw new Error("Jira returned no epics for project KAN");
    const verification: AtlassianData["verification"] = {};
    for (const a of ASSUMPTIONS) {
      const body = bodies.get(a.pageId);
      verification[a.id] = body === undefined ? "changed" : body.includes(norm(a.passage)) ? "live-verified" : "changed";
    }
    const data: AtlassianData = {
      mode: "live", site: base.replace(/^https?:\/\//, ""), syncedAt: new Date().toISOString(),
      pages, epics: epics.length ? epics : snap.epics, decisions: snap.decisions, verification, spaces: summarizeSpaces(pages), write: writeCapability(),
    };
    cache = { at: Date.now(), data };
    return data;
  } catch (e) {
    return snapshotData(e instanceof Error ? e.message : "Atlassian request failed");
  }
}
