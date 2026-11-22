import { aliasText, eventType, fxSeries, numberAgreementFor, numbers, placesIn, subjects } from "./normalize";
import { jaccard, tokens } from "../pipeline/ingest";

/**
 * Pairwise article similarity for event clustering. Combines entity overlap, headline semantics, event type,
 * temporal proximity, geographic context and numeric/factual consistency.
 * A shared entity alone is never enough: "hub" entities (AWS, OpenAI, Gemini: anything named in many unrelated stories)
 * carry no weight as evidence of a shared event, so they must be backed by an informative event type or a distinctive subject.
 */
export interface Fingerprint {
  subj: Set<string>; tok: Set<string>; type: string | null; nums: number[]; t: number; country: string | null; places: Set<string>; publisher: string; fx: "INR" | "converter" | null;
}
export const CLUSTER_VERSION = "v7-fx-series";
const ALWAYS_HUB = new Set(["ai", "usd", "eu", "us", "google", "microsoft", "amazon", "meta", "aws"]);
export const MERGE_THRESHOLD = 0.42;
/** 'launch' describes thousands of unrelated product notices, so it is not evidence that two articles are one event. */
const INFORMATIVE = (t: string | null) => !!t && t !== "launch";

export function fingerprint(a: { headline: string; summary: string | null; published_at: string; location_json: string | null; publisher?: string }): Fingerprint {
  const text = `${a.headline}. ${a.summary ?? ""}`;
  return {
    subj: subjects(text), tok: tokens(aliasText(a.headline)), type: eventType(a.headline), nums: numbers(text),
    t: +new Date(a.published_at), country: a.location_json ? ((l) => (l.basis === "source" || l.basis === "entity" ? null : (l.country as string)))(JSON.parse(a.location_json)) : null, places: placesIn(a.headline), fx: fxSeries(a.headline), publisher: (a.publisher ?? "").toLowerCase(),
  };
}

/**
 * A vendor's own newsroom writing about its own brand (AWS blog on "AWS", OpenAI blog on "OpenAI", Google on "Gemini") is a stream of
 * unrelated product notices, so that entity is not evidence two such posts are one event. The same entity reported by *other*
 * publishers (a price cut covered by TechCrunch) is real evidence and stays.
 */
const BRAND_OF: Record<string, RegExp> = { aws: /amazon web|aws/, openai: /openai/, gemini: /google/, google: /google/, salesforce: /salesforce/, "hugging face": /hugging/, nvidia: /nvidia/ };
export const selfBrandHubs = (publisher: string): Set<string> => new Set(Object.entries(BRAND_OF).filter(([, re]) => re.test(publisher)).map(([e]) => e));

export interface PairResult { score: number; eligible: boolean; reason: string }
export function pairScore(a: Fingerprint, b: Fingerprint): PairResult {
  const hours = Math.abs(a.t - b.t) / 3600_000;
  const window = a.type === "fx-move" || b.type === "fx-move" ? 30 : 72;
  if (hours > window) return { score: 0, eligible: false, reason: "outside time window" };
  const hubs = new Set(ALWAYS_HUB);
  if (a.publisher && a.publisher === b.publisher) for (const h of selfBrandHubs(a.publisher)) hubs.add(h);
  const core = (s: Set<string>) => new Set([...s].filter((x) => !hubs.has(x)));
  const ca = core(a.subj), cb = core(b.subj);
  const sharedCore = [...ca].filter((x) => cb.has(x)).length;
  const tokJ = jaccard(a.tok, b.tok);
  const typeMatch = a.type && a.type === b.type ? 1 : 0;
  const informative = typeMatch === 1 && INFORMATIVE(a.type);
  const num = numberAgreementFor(a.nums, b.nums);
  // Eligibility: a distinctive shared subject, OR (hub-only overlap backed by the same informative event type and real headline overlap).
  // A single shared entity needs backing from the event itself: same informative type, real headline overlap, or an agreeing figure.
  const eligible = sharedCore >= 2 || (sharedCore >= 1 && (informative || tokJ >= 0.2 || num === "match")) || (tokJ >= 0.12 && informative);
  const time = Math.max(0, 1 - hours / 48);
  const geo = a.country && b.country ? (a.country === b.country ? 1 : 0) : 0.5;
  // Different named countries = different events (Portugal's payment vs Malta's).
  const pa = [...a.places], pb = [...b.places];
  const placeConflict = pa.length > 0 && pb.length > 0 && !pa.some((p) => b.places.has(p));
  let score = 0.35 * jaccard(ca, cb) + 0.25 * tokJ + 0.2 * (informative ? 1 : typeMatch * 0.25) + 0.1 * time + 0.1 * geo;
  if (num === "match") score += 0.15;
  // A distinctive shared subject plus strong headline overlap is good evidence on its own.
  if (sharedCore >= 1 && tokJ >= 0.3) score += 0.1;
  // Strong headline overlap under the same informative event type (e.g. three reports of one vulnerability).
  else if (informative && tokJ >= 0.3) score += 0.1;
  if (num === "conflict" && a.type === "fx-move" && b.type === "fx-move") score *= 0.5;
  if (placeConflict) score *= 0.4;
  if (a.type && b.type && a.type !== b.type) score *= 0.7;
  // No shared distinctive subject and disagreeing figures (4.2X / ₹432 Cr vs 73% / ₹585 Cr) = different companies' stories.
  if (sharedCore === 0 && num === "conflict") score *= 0.5;
  // Disjoint distinctive subjects on both sides ("River Mobility" vs "Traya") = different subjects.
  if (ca.size > 0 && cb.size > 0 && sharedCore === 0) score *= 0.5;
  // One currency's running rate story: every same-day report belongs together whatever figure it quotes. Calculator pages never join news.
  if (a.fx === "converter" || b.fx === "converter") { if (a.fx !== b.fx) score *= 0.2; }
  else if (a.fx && a.fx === b.fx && hours <= 36) return { score: Math.max(score, 0.72), eligible: true, reason: `${a.fx} rate story, ${hours.toFixed(1)}h apart` };
  return { score, eligible, reason: `core ${sharedCore}, tokJ ${tokJ.toFixed(2)}, type ${informative ? a.type : "-"}, ${hours.toFixed(1)}h, numbers ${num}${placeConflict ? ", place conflict" : ""}` };
}

/** Event-level decision: average similarity to current members, and at least one member pair that is eligible. */
export function shouldJoin(f: Fingerprint, members: Fingerprint[]): { join: boolean; score: number } {
  const rs = members.map((m) => pairScore(f, m));
  // A running rate story (one currency) spans many reports across a day or two; older members fall outside a new report's
  // time window and would drag an average down, so it joins on its best same-series match, within a bounded span.
  if (f.fx === "INR") {
    const ts = [f.t, ...members.map((m) => m.t)];
    const bounded = Math.max(...ts) - Math.min(...ts) <= 72 * 3600_000;
    if (bounded && rs.some((r) => r.eligible && r.score >= 0.72)) return { join: true, score: Math.max(...rs.map((r) => r.score)) };
  }
  const avg = rs.reduce((s, r) => s + r.score, 0) / rs.length;
  return { join: avg >= MERGE_THRESHOLD && rs.some((r) => r.eligible && r.score >= MERGE_THRESHOLD), score: avg };
}
