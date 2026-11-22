import crypto from "crypto";
import type { GeoPoint } from "../types";

export const sha1 = (s: string) => crypto.createHash("sha1").update(s).digest("hex");

const TRACKING = /^(utm_|fbclid|gclid|mc_|ref$|ref_|cmp|campaign|igshid|oly_|spm|ocid|taid|sr_share)/i;

/** Canonical URL: lower-case host, drop tracking params, fragment, trailing slash, default ports. Never swaps in an aggregator URL. */
export function canonicalUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    let p = u.pathname.replace(/\/+$/, "");
    if (!p) p = "/";
    u.pathname = p;
    return u.toString().replace(/\/$/, p === "/" ? "" : "/");
  } catch {
    return raw.trim();
  }
}

export const articleId = (canonical: string) => `art-${sha1(canonical).slice(0, 16)}`;

export function stripHtml(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;|&#34;/g, '"').replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"').replace(/&#8217;/g, "'").replace(/&#8211;|&ndash;/g, "-").replace(/&#8212;|&mdash;/g, "-").replace(/&#8230;|&hellip;/g, "…")
    .replace(/\s+/g, " ")
    .trim();
}

export const cleanSummary = (s: string | undefined, max = 420) => {
  const t = stripHtml(s ?? "");
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
};

export const headlineKey = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const contentHash = (headline: string, summary: string) => sha1(headlineKey(headline) + "|" + headlineKey(summary).slice(0, 200));

import { COUNTRY_PLACES, entityLocation } from "./geo";
// ---- location (gazetteer): places explicitly mentioned in headline/summary. Never guessed. ----
interface Place { re: RegExp; geo: GeoPoint }
const P = (names: string[], place: string, country: string, lat: number, lng: number): Place => ({
  re: new RegExp(`\\b(${names.join("|")})\\b`, "i"),
  geo: { place, country, lat, lng, basis: "text" },
});
const US = "United States of America";
const GAZETTEER: Place[] = [
  P(["San Francisco", "Bay Area", "Silicon Valley"], "San Francisco", US, 37.77, -122.42),
  P(["New York", "Wall Street"], "New York", US, 40.71, -74.0),
  P(["Washington", "Capitol Hill", "White House", "FDIC", "OCC", "CFPB", "FTC"], "Washington, D.C.", US, 38.9, -77.04),
  P(["Seattle", "Redmond"], "Seattle", US, 47.61, -122.33),
  P(["Austin"], "Austin", US, 30.27, -97.74),
  P(["Mountain View"], "Mountain View", US, 37.39, -122.08),
  P(["Brussels", "European Commission", "European Parliament", "EU AI Act", "AI Act", "Brussels"], "Brussels", "Belgium", 50.85, 4.35),
  P(["Paris"], "Paris", "France", 48.86, 2.35),
  P(["London", "UK government", "Bank of England"], "London", "United Kingdom", 51.51, -0.13),
  P(["Berlin"], "Berlin", "Germany", 52.52, 13.4),
  P(["Frankfurt", "ECB", "European Central Bank"], "Frankfurt", "Germany", 50.11, 8.68),
  P(["Dublin"], "Dublin", "Ireland", 53.35, -6.26),
  P(["Zurich"], "Zurich", "Switzerland", 47.37, 8.54),
  P(["Amsterdam"], "Amsterdam", "Netherlands", 52.37, 4.9),
  P(["Mumbai", "RBI", "Reserve Bank of India"], "Mumbai", "India", 19.08, 72.88),
  P(["Bengaluru", "Bangalore"], "Bengaluru", "India", 12.97, 77.59),
  P(["New Delhi", "Delhi", "MeitY", "India"], "New Delhi", "India", 28.61, 77.21),
  P(["Pune"], "Pune", "India", 18.52, 73.86),
  P(["Hyderabad"], "Hyderabad", "India", 17.39, 78.49),
  P(["Singapore", "MAS"], "Singapore", "Singapore", 1.35, 103.82),
  P(["Tokyo", "Japan"], "Tokyo", "Japan", 35.68, 139.69),
  P(["Beijing", "China"], "Beijing", "China", 39.9, 116.4),
  P(["Shanghai"], "Shanghai", "China", 31.23, 121.47),
  P(["Seoul", "South Korea"], "Seoul", "South Korea", 37.57, 126.98),
  P(["Sydney", "Australia"], "Sydney", "Australia", -33.87, 151.21),
  P(["Tel Aviv", "Israel"], "Tel Aviv", "Israel", 32.08, 34.78),
  P(["Toronto", "Canada"], "Toronto", "Canada", 43.65, -79.38),
  P(["São Paulo", "Sao Paulo", "Brazil"], "São Paulo", "Brazil", -23.55, -46.63),
  P(["European Union", "EU"], "Brussels", "Belgium", 50.85, 4.35),
  P(["United States", "U.S."], "Washington, D.C.", US, 38.9, -77.04),
];

/** Earliest explicit place mention in the text. Returns null when none: we never fabricate a location. */
export function extractLocation(text: string): GeoPoint | null {
  let best: { idx: number; geo: GeoPoint } | null = null;
  for (const p of [...GAZETTEER, ...COUNTRY_PLACES]) {
    const m = p.re.exec(text);
    if (m && (best === null || m.index < best.idx)) best = { idx: m.index, geo: p.geo };
  }
  return best?.geo ?? null;
}

/**
 * Best location for one article, strongest evidence first: a place in the headline, the feed's own location, the company the
 * headline is about, a place in the summary, the company in the summary. A passing country mention in a summary
 * (e.g. "... rivals in China") must not outrank the company the story is about. Null when nothing applies.
 */
export function locate(headline: string, summary: string, institution?: GeoPoint | null): GeoPoint | null {
  return extractLocation(headline) ?? institution ?? entityLocation(headline) ?? extractLocation(summary) ?? entityLocation(summary) ?? null;
}

/**
 * Currency-rate stories: "Rupee strengthens 17 paise to 93.15", "Rupee ends flat", "Rupee at 7-month high" are one running
 * story about one currency, even though every outlet quotes a slightly different figure. Returns "INR" for Indian-rupee market
 * moves, "converter" for calculator pages ("Convert 1 USDC to INR"), null otherwise. Other countries' rupees are not INR.
 */
export function fxSeries(headline: string): "INR" | "converter" | null {
  if (/^\s*convert\s+[\d.,]+\s/i.test(headline)) return "converter";
  if (!/\b(rupee|rupees|inr)\b/i.test(headline)) return null;
  if (/sri lanka|sri lankan|pakistan|\bpkr\b|\blkr\b|nepal|cbsl|indonesia|rupiah|mauritius|seychelles/i.test(headline)) return null;
  if (/\b(earnings|profit|margins?|it firms|it services|it stocks|exporters' earnings)\b/i.test(headline)) return null; // sector-impact analysis is its own story
  return /\b(dollar|usd|forex|paise|trade|trading|gains?|gained|strengthen\w*|weaken\w*|appreciat\w*|deprec\w*|rises?|rose|rising|falls?|fell|ends|closes?|opens?|settles?|steady|unchanged|flat|inches|hits?|high|low|outflows?|inflows?|fpi|crosses|storms|slips|climbs|surges|jumps|below|above)\b/i.test(headline) ? "INR" : null;
}

export function parseDate(s: string | undefined | null): string | null {
  if (!s) return null;
  // compact ISO form 20261122T043000Z (also accepted)
  const g = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(s);
  const d = g ? new Date(Date.UTC(+g[1], +g[2] - 1, +g[3], +g[4], +g[5], +g[6])) : new Date(s);
  return isNaN(+d) ? null : d.toISOString();
}

// ---- entities + topical tags (used for clustering and the explore interest filter) ----
const KNOWN_ENTITIES = [
  "OpenAI", "Anthropic", "Google", "Gemini", "Microsoft", "Amazon", "AWS", "Bedrock", "Meta", "Mistral", "DeepSeek", "Nvidia", "Salesforce", "Agentforce",
  "Zendesk", "Intercom", "Zentrik", "Orbitly", "Pinecone", "Deepgram", "ElevenLabs", "Hugging Face", "xAI", "Cohere", "Snowflake", "Databricks",
  "euro", "yen", "sterling", "yuan", "European Commission", "AI Act", "RBI", "Indian rupee", "rupee", "USD/INR", "IPO", "ECB", "Federal Reserve", "OCC", "FDIC", "CFPB", "MAS", "NIST", "SOC 2", "ISO 27001", "FedRAMP", "GDPR",
];
export function extractEntities(text: string): string[] {
  return [...subjects(text)].slice(0, 12);
}

export const TOPIC_PATTERNS: Record<string, RegExp> = {
  "ai": /\b(AI|A\.I\.|artificial intelligence|LLMs?|large language models?|generative|GPT[-\w.]*|Claude|Gemini|OpenAI|Anthropic|agentic|machine learning)\b/,
  "cloud": /\b(cloud|AWS|Azure|GCP|data cent(er|re)s?|GPU|inference|Kubernetes|serverless)\b/i,
  "saas-cx": /\b(SaaS|customer (service|support|experience)|contact cent(er|re)|helpdesk|CRM|CX)\b/i,
  "security": /\b(breach|vulnerab|ransomware|cyber|zero-day|SOC 2|ISO 27001|encryption|attack)\b/i,
  "markets-macro": /\b(rupee|dollar|currency|inflation|interest rate|central bank|forex|FX|GDP|recession|funding round|raises \$)/i,
  "banking": /\b(bank(s|ing)?|credit union|fintech|payments|lender|regulated institutions?)\b/i,
  "regulation": /\b(regulat\w+|AI Act|guidance|guidelines|compliance|GDPR|privacy|antitrust|legislation|law)\b/i,
};
export const topicTags = (text: string) => Object.entries(TOPIC_PATTERNS).filter(([, re]) => re.test(text)).map(([k]) => k);

// ================= clustering fingerprint: subjects, event type, numbers =================
const ALIASES: [RegExp, string][] = [
  [/\b(indian rupee|rupee|usd\/inr|usdinr|inr)\b/gi, "rupee"],
  [/\b(u\.?s\.? dollar|us dollar|dollar|greenback|usd)\b/gi, "usd"],
  [/\b(artificial intelligence|a\.i\.)\b/gi, "ai"],
  [/\b(european commission|the commission)\b/gi, "european commission"],
];
export const aliasText = (t: string) => ALIASES.reduce((s, [re, to]) => s.replace(re, to), t);

const MONTHS_DAYS = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|the|this|that|these|according|report)$/i;

/** Clean, comparable subjects: controlled vocabulary (with aliases) plus multi-word proper names. No sentence fragments. */
let _res: [string, RegExp][] | null = null;
const KNOWN_RES = () => (_res ??= KNOWN_ENTITIES.map((x) => aliasText(x)).map((e): [string, RegExp] => [e.toLowerCase(), new RegExp(`\\b${e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i")]));

export function subjects(text: string): Set<string> {
  const out = new Set<string>();
  const aliased = aliasText(text);
  for (const [e, re] of KNOWN_RES()) if (re.test(aliased)) out.add(e);
  // Mixed-case product/brand names (VMware, vCenter, N-able, OpenAI): a distinctive subject even when single-word.
  for (const m of text.matchAll(/\b([A-Z]{2,}[a-z]+\w*|[a-z]+[A-Z]\w+|[A-Z][a-z]+[A-Z]\w+)\b/g)) if (m[1].length > 3) out.add(m[1].toLowerCase());
  // Single-letter hyphenated brands (N-able, E-Trade).
  for (const m of text.matchAll(/\b([A-Z]-[A-Za-z]{3,})\b/g)) out.add(m[1].toLowerCase());
  // Multi-word proper names, but never from Title Case sentences ("Revenue Jumps To" is not a name).
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const words = sentence.split(/\s+/).filter((w) => /[A-Za-z]/.test(w));
    if (words.length > 3 && words.filter((w) => /^[A-Z]/.test(w)).length / words.length > 0.6) continue;
    for (const m of sentence.matchAll(/\b([A-Z][A-Za-z0-9&-]+(?:\s[A-Z][A-Za-z0-9&-]+)+)\b/g)) {
      const w = m[1];
      if (/[.!?]/.test(w) || MONTHS_DAYS.test(w.split(" ")[0])) continue;
      out.add(w.toLowerCase());
    }
  }
  if (/\bAnthropic\b/i.test(text)) out.add("anthropic");
  return out;
}

const TYPES: [string, RegExp][] = [
  ["fx-move", /\b(rupee|usd|dollar|euro|yen|pound|currency|forex)\b.*\b(strengthen\w*|weaken\w*|ris(e|es|ing)|fall\w*|fell|gain\w*|slip\w*|clim\w+|surg\w+|slid\w*|appreciat\w+|depreciat\w+|past|breach\w*|rall\w+)\b|\b(strengthen\w*|weaken\w*|ris(e|es)|fall\w*|gain\w*|clim\w+|surg\w+)\b.*\b(rupee|usd|dollar|euro|yen|pound)\b/i],
  ["ipo", /\b(IPO|listing|lists? (on|shares)|debut|shares (jump|soar|hit|close|crack)|nasdaq|nyse|retail investors|first day of trading|trading debut)\b/i],
  ["pricing-change", /\b(pric(e|es|ing)|cuts? prices?|per[- ]seat|per[- ]token|discount)\b/i],
  ["regulation", /\b(guidelines?|guidance|regulat\w+|AI Act|rules?|ban(s|ned)?|consultation|mandate\w*)\b/i],
  ["incident", /\b(outage|breach|hack\w*|zero-day|vulnerab\w+|ransomware|leak\w*|exploit\w*|attack\w*)\b/i],
  ["funding-ma", /\b(acquir\w+|acquisition|merg\w+|raises? \$|funding|valuation|invests?)\b/i],
  ["earnings", /\b(earnings|revenue|profit|quarterly|FY\d\d)\b/i],
  ["launch", /\b(launch\w*|introduc\w+|releas\w+|unveil\w*|announc\w+|rolls? out|now (available|supports))\b/i],
];
export const eventType = (headline: string): string | null => TYPES.find(([, re]) => re.test(headline))?.[0] ?? null;

/** Comparable numbers: skips years, tiny integers (days, counts) and letters-attached digits like FY27. */
export function numbers(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(?<![A-Za-z$])(\d[\d,]*(?:\.\d+)?)(\s?%)?/g)) {
    const v = Number(m[1].replace(/,/g, ""));
    if (!isFinite(v) || (v >= 1990 && v <= 2100 && !m[1].includes("."))) continue;
    if (v > 31 || m[1].includes(".") || m[2]) out.push(v);
  }
  return out;
}
/** 'match' if any pair agrees within 0.5%; 'conflict' if both sides have figures and none agree; else 'none'. */
export function numberAgreementFor(a: number[], b: number[]) { return numericAgreement(a, b); }
export function numericAgreement(a: number[], b: number[]): "match" | "conflict" | "none" {
  if (!a.length || !b.length) return "none";
  for (const x of a) for (const y of b) if (Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y)) <= 0.005 || (x > 50 && y > 50 && Math.floor(x) === Math.floor(y))) return "match";
  return "conflict";
}

const PLACES = ["portugal","malta","spain","italy","france","germany","poland","greece","romania","bulgaria","indonesia","india","china","japan","brazil","mexico","canada","australia","ukraine","russia","israel","turkey","ireland","sweden","norway","finland","denmark","austria","belgium","netherlands","switzerland","singapore","vietnam","korea","pakistan","egypt","nigeria","kenya","argentina","chile","colombia"];
/** Countries named in a headline. Used to avoid merging "same story, different country" (e.g. Portugal vs Malta). */
export const placesIn = (t: string): Set<string> => new Set(PLACES.filter((p) => new RegExp(`\\b${p}\\b`, "i").test(t)));
