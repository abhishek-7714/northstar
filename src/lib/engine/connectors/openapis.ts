import { XMLParser } from "fast-xml-parser";
import { ConnectorError, type FetchContext, type FetchResult, type RawArticle, type SourceConnector } from "./types";
import { fetchJson, fetchText, hostOf, isoDay, runQueries } from "./http";
import { parseDate } from "../normalize";

/* =====================================================================================
   No-key public providers: Federal Register, Hacker News (Algolia), arXiv, SEC EDGAR.
   Each stores headline, short summary, publisher and the ORIGINAL URL only.
   ===================================================================================== */
interface Q { id: string; q: string }
const since = (ctx: FetchContext, hours: number) => (ctx.cursor ? new Date(ctx.cursor) : new Date(Date.now() - hours * 3600_000));
const DC = { place: "Washington, D.C.", country: "United States of America", lat: 38.9, lng: -77.04, basis: "institution" as const };

/** Federal Register API (https://www.federalregister.gov/developers/documentation/api/v1). US government regulation: primary source. */
export function federalRegisterConnector(cfg: { queries: Q[]; agencies?: string[]; minIntervalMin?: number }): SourceConnector {
  // Restricting to the agencies that matter (bank regulators, SEC, FTC, NIST) keeps unrelated notices out; slugs verified against /api/v1/agencies.
  const agencyFilter = (cfg.agencies ?? []).map((a) => `&conditions%5Bagencies%5D%5B%5D=${encodeURIComponent(a)}`).join("");
  return {
    id: "federalregister", kind: "federalregister", name: "US Federal Register", url: "https://www.federalregister.gov/api/v1/documents.json", category: "Regulation",
    minIntervalMs: (cfg.minIntervalMin ?? 30) * 60_000,
    async fetch(ctx): Promise<FetchResult> {
      const from = isoDay(since(ctx, 72).toISOString());
      let newest = since(ctx, 72).getTime();
      const { articles, warnings } = await runQueries(cfg.queries, 400, async (q) => {
        const url = `https://www.federalregister.gov/api/v1/documents.json?conditions%5Bterm%5D=${encodeURIComponent(q.q)}&conditions%5Bpublication_date%5D%5Bgte%5D=${from}${agencyFilter}&order=newest&per_page=40&fields%5B%5D=title&fields%5B%5D=html_url&fields%5B%5D=publication_date&fields%5B%5D=abstract&fields%5B%5D=agency_names&fields%5B%5D=type`;
        const j = await fetchJson<{ results?: { title: string; html_url: string; publication_date: string; abstract?: string; agency_names?: string[]; type?: string }[] }>(url, { signal: ctx.signal });
        return (j.results ?? []).map((d): RawArticle => {
          const pub = parseDate(d.publication_date + "T12:00:00Z") ?? new Date().toISOString();
          newest = Math.max(newest, +new Date(pub));
          // The issuing agency is part of the document's citation; keeping it in the headline lets the relevance engine see who is acting.
          const agency = d.agency_names?.[0];
          const headline = agency && !d.title.toLowerCase().includes(agency.toLowerCase().slice(0, 12)) ? `${agency}: ${d.title}` : d.title;
          return { url: d.html_url, title: headline, publisher: "Federal Register", publishedAt: pub, summary: d.abstract, language: "en", sourceId: "federalregister", connector: "federalregister", sourceType: "regulator", reliability: 0.98, location: DC, tags: ["Regulation"], raw: { type: d.type, agencies: d.agency_names, query: q.id } };
        });
      }, ctx.log);
      return { articles, nextCursor: new Date(newest).toISOString(), warnings };
    },
  };
}

/** Hacker News via Algolia (https://hn.algolia.com/api). Discovery signal from a developer community: low reliability, needs corroboration. */
export function hackerNewsConnector(cfg: { queries: Q[]; minPoints?: number; minIntervalMin?: number }): SourceConnector {
  return {
    id: "hackernews", kind: "hackernews", name: "Hacker News (Algolia)", url: "https://hn.algolia.com/api/v1/search_by_date", category: "Community",
    minIntervalMs: (cfg.minIntervalMin ?? 10) * 60_000,
    async fetch(ctx): Promise<FetchResult> {
      const s = since(ctx, 24);
      let newest = +s;
      const { articles, warnings } = await runQueries(cfg.queries, 300, async (q) => {
        const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q.q)}&tags=story&numericFilters=${encodeURIComponent(`created_at_i>${Math.floor(+s / 1000)},points>=${cfg.minPoints ?? 15}`)}&hitsPerPage=30`;
        const j = await fetchJson<{ hits?: { objectID: string; title?: string; url?: string; created_at: string; points?: number; num_comments?: number; author?: string }[] }>(url, { signal: ctx.signal });
        return (j.hits ?? []).filter((h) => h.title).map((h): RawArticle => {
          newest = Math.max(newest, +new Date(h.created_at));
          const link = h.url ?? `https://news.ycombinator.com/item?id=${h.objectID}`;
          return { url: link, title: h.title!, publisher: h.url ? hostOf(h.url) : "Hacker News", publishedAt: h.created_at, language: "en", author: h.author, sourceId: "hackernews", connector: "hackernews", sourceType: "community", reliability: 0.35, location: null, tags: ["Community"], raw: { hn: `https://news.ycombinator.com/item?id=${h.objectID}`, points: h.points, comments: h.num_comments, query: q.id } };
        });
      }, ctx.log);
      return { articles, nextCursor: new Date(newest).toISOString(), warnings };
    },
  };
}

/** arXiv API (https://info.arxiv.org/help/api). Preprints are not peer reviewed: source type "research", needs corroboration. */
export function arxivConnector(cfg: { queries: Q[]; maxPerQuery?: number; minIntervalMin?: number }): SourceConnector {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text" });
  const txt = (v: unknown): string => (typeof v === "string" ? v : v && typeof v === "object" ? String((v as Record<string, unknown>)["#text"] ?? "") : "");
  return {
    id: "arxiv", kind: "arxiv", name: "arXiv", url: "https://export.arxiv.org/api/query", category: "Research",
    minIntervalMs: (cfg.minIntervalMin ?? 60) * 60_000,
    async fetch(ctx): Promise<FetchResult> {
      const s = since(ctx, 96);
      let newest = +s;
      const { articles, warnings } = await runQueries(cfg.queries, 3200 /* arXiv asks for one request per 3 seconds */, async (q) => {
        const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q.q)}&sortBy=submittedDate&sortOrder=descending&max_results=${cfg.maxPerQuery ?? 12}`;
        const { body } = await fetchText(url, { signal: ctx.signal, timeoutMs: 30_000 });
        let doc: { feed?: { entry?: unknown } };
        try { doc = parser.parse(body); } catch { throw new ConnectorError("parse", "arXiv returned invalid XML"); }
        const entries = doc.feed?.entry ? (Array.isArray(doc.feed.entry) ? doc.feed.entry : [doc.feed.entry]) : [];
        return (entries as Record<string, unknown>[]).flatMap((e): RawArticle[] => {
          const published = parseDate(txt(e.published));
          if (!published || +new Date(published) <= +s) return [];
          newest = Math.max(newest, +new Date(published));
          const links = (Array.isArray(e.link) ? e.link : [e.link]) as Record<string, string>[];
          const href = links.find((l) => l?.["@_rel"] === "alternate")?.["@_href"] ?? txt(e.id);
          const authors = (Array.isArray(e.author) ? e.author : [e.author]).map((a) => txt((a as Record<string, unknown>)?.name)).filter(Boolean);
          return [{ url: href, title: txt(e.title).replace(/\s+/g, " ").trim(), publisher: "arXiv", publishedAt: published, summary: txt(e.summary).replace(/\s+/g, " ").trim(), author: authors.slice(0, 3).join(", "), language: "en", sourceId: "arxiv", connector: "arxiv", sourceType: "research", reliability: 0.6, location: null, tags: ["Research"], raw: { id: txt(e.id), query: q.id } }];
        });
      }, ctx.log);
      return { articles, nextCursor: new Date(newest).toISOString(), warnings };
    },
  };
}

/** SEC EDGAR submissions API (https://www.sec.gov/edgar/sec-api-documentation). Needs a descriptive User-Agent with contact details (SEC_USER_AGENT). */
export function secConnector(cfg: { companies: { name: string; cik: string }[]; forms?: string[]; minIntervalMin?: number }): SourceConnector {
  const forms = new Set(cfg.forms ?? ["8-K", "10-K", "10-Q", "S-1", "424B4"]);
  return {
    id: "sec", kind: "sec", name: "SEC EDGAR filings", url: "https://data.sec.gov/submissions/", category: "Markets",
    minIntervalMs: (cfg.minIntervalMin ?? 60) * 60_000,
    unavailable: () => (process.env.SEC_USER_AGENT ? null : "SEC_USER_AGENT is not set (the SEC requires a descriptive User-Agent with contact details)"),
    async fetch(ctx): Promise<FetchResult> {
      const ua = process.env.SEC_USER_AGENT;
      if (!ua) throw new ConnectorError("not-configured", "SEC_USER_AGENT is not set");
      const s = since(ctx, 96);
      let newest = +s;
      const { articles, warnings } = await runQueries(cfg.companies.map((c) => ({ id: c.name, ...c })), 250 /* SEC allows 10 req/s */, async (c) => {
        const j = await fetchJson<{ filings?: { recent?: { accessionNumber: string[]; filingDate: string[]; form: string[]; primaryDocument: string[]; primaryDocDescription: string[]; items?: string[] } } }>(`https://data.sec.gov/submissions/CIK${c.cik.padStart(10, "0")}.json`, { headers: { "User-Agent": ua, Accept: "application/json" }, signal: ctx.signal });
        const r = j.filings?.recent;
        if (!r) return [];
        const out: RawArticle[] = [];
        for (let i = 0; i < r.accessionNumber.length; i++) {
          if (!forms.has(r.form[i])) continue;
          const published = parseDate(r.filingDate[i] + "T12:00:00Z")!;
          if (+new Date(published) <= +s) continue;
          newest = Math.max(newest, +new Date(published));
          const acc = r.accessionNumber[i].replace(/-/g, "");
          const items = r.items?.[i] ? ` (items ${r.items[i]})` : "";
          out.push({ url: `https://www.sec.gov/Archives/edgar/data/${Number(c.cik)}/${acc}/${r.primaryDocument[i]}`, title: `${c.name} files Form ${r.form[i]}${items}${r.primaryDocDescription[i] ? `: ${r.primaryDocDescription[i]}` : ""}`, publisher: "SEC EDGAR", publishedAt: published, language: "en", sourceId: "sec", connector: "sec", sourceType: "regulator", reliability: 0.97, location: DC, tags: ["Markets"], raw: { cik: c.cik, accession: r.accessionNumber[i] } });
        }
        return out;
      }, ctx.log);
      return { articles, nextCursor: new Date(newest).toISOString(), warnings };
    },
  };
}
