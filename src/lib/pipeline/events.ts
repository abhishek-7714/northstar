import type { Article, Feed, Impact, NewsEvent, Relevance, RoleId, EventAnalysis } from "../types";
import { NOW_ISO } from "../types";
import { ANALYSIS_BY_KEY } from "../seed/analyses";
import { signature, clusterArticles } from "./cluster";
import { typeRank } from "./ingest";

/** Stages 5-8: summarise cluster into an event, classify relevance, assess impact. */

export const impactFromMateriality = (m: number): Impact => (m >= 85 ? "critical" : m >= 65 ? "high" : m >= 40 ? "medium" : "low");

/**
 * Relevance is the first gate; impact determines priority.
 *  - direct: a medium/high-confidence effect on an internal assumption AND meaningful materiality (>= 50), or a grounded exposure
 *  - emerging: plausible link to a project, vendor or role focus without a confident assumption effect
 *  - none: no meaningful connection
 */
export function classifyRelevance(a: EventAnalysis): Relevance {
  if (a.relevance) return a.relevance;
  const strong = a.effects.filter((e) => ["challenges", "pressures", "supports"].includes(e.effect) && e.confidence !== "low");
  if (strong.length && a.materiality >= 50) return "direct";
  if (a.groundedExposure && a.effects.some((e) => e.effect === "pressures" || e.effect === "challenges")) return "direct";
  if (a.effects.length > 0 || Object.keys(a.roleWeights).length > 0) return "emerging";
  return "none";
}

export const feedFor = (r: Relevance): Feed => (r === "direct" ? "for-you" : r === "emerging" ? "explore" : "filtered");

const SEED_META: Record<string, { oneLiner: string; direction: "positive" | "negative" | "mixed" | "neutral" }> = {
  "llm-pricing": { oneLiner: "Could change the economics of Project CostDown.", direction: "mixed" },
  "zentrik-pricing": { oneLiner: "Corroborates the competitor price rise your pricing decision depends on.", direction: "positive" },
  "eu-ai-act-guidance": { oneLiner: "Removes the main precondition for the EU go/no-go.", direction: "positive" },
  "us-bank-ai-vendor-reg": { oneLiner: "May require more than SOC 2 for bank deals.", direction: "negative" },
  "competitor-pricing": { oneLiner: "Narrows the price gap ahead of the 1 Feb pricing change.", direction: "negative" },
  "fx-inr": { oneLiner: "A stronger rupee raises the dollar cost of the INR cost base.", direction: "negative" },
  "open-weight": { oneLiner: "A strong new candidate for CostDown's open-weight evaluation.", direction: "positive" },
  "inference-hw": { oneLiner: "Possible input to CostDown's hardware plan.", direction: "neutral" },
  "agent-evals": { oneLiner: "May lower the cost of evaluating agent accuracy.", direction: "positive" },
  "tts-latency": { oneLiner: "A voice vendor NexusFlow uses has cut latency and price.", direction: "positive" },
  "ai-finance-tool": { oneLiner: "A new AI planning tool relevant to finance workflows.", direction: "neutral" },
  "dev-productivity": { oneLiner: "A new engineering-productivity platform worth a pilot.", direction: "neutral" },
  "mas-ai-guidelines": { oneLiner: "Shows where bank AI-vendor requirements are heading.", direction: "neutral" },
};

export function buildEvent(cluster: Article[], duplicatesRemoved: number): NewsEvent | null {
  const key = signature(cluster);
  const raw = ANALYSIS_BY_KEY.get(key);
  if (!raw) return null;
  const meta = SEED_META[key];
  const analysis = { ...raw, oneLiner: raw.oneLiner ?? meta?.oneLiner ?? raw.whatHappened.split(". ")[0], direction: raw.direction ?? meta?.direction ?? "neutral", timeHorizon: raw.timeHorizon ?? raw.decision, limitations: raw.limitations ?? ["Seeded illustrative analysis authored for the NexusFlow demo; not produced from live reporting."], engine: raw.engine ?? "seeded-demo" };
  const lead = [...cluster].sort((a, b) => typeRank(b.sourceType) - typeRank(a.sourceType))[0];
  const publishers = [...new Set(cluster.map((a) => a.publisher))];
  const times = cluster.map((a) => +new Date(a.publishedAt));
  const relevance = classifyRelevance(analysis);
  return {
    origin: "demo",
    analysisStatus: "analysed",
    id: `ev-${key}`,
    key,
    headline: analysis.headline,
    summary: analysis.whatHappened,
    category: analysis.category,
    location: lead.location ?? null,
    affectedMarkets: analysis.affectedMarkets,
    articleIds: cluster.map((a) => a.id),
    articleCount: cluster.length,
    sourceCount: publishers.length,
    publishers,
    firstSeen: new Date(Math.min(...times)).toISOString(),
    lastUpdated: new Date(Math.max(...times)).toISOString(),
    impact: impactFromMateriality(analysis.materiality),
    materiality: analysis.materiality,
    relevance,
    feed: feedFor(relevance),
    analysis,
    duplicatesRemoved,
    tags: [key, ...new Set(cluster.flatMap((a) => a.entities.slice(0, 2)))],
  };
}

export interface RankComponents {
  relevance: number; materiality: number; urgency: number; role: number; strategic: number; total: number;
}

const hoursSince = (iso: string, origin: "live" | "demo") => ((origin === "demo" ? +new Date(NOW_ISO) : Date.now()) - +new Date(iso)) / 3600_000;

export function rank(e: NewsEvent, role: RoleId): RankComponents {
  const a = e.analysis;
  const relevance = e.relevance === "direct" ? 1 : e.relevance === "emerging" ? 0.5 : 0;
  const materiality = e.materiality / 100;
  const decision = a.urgencyDays != null ? Math.max(0, 1 - a.urgencyDays / 120) : 0.15;
  const recency = Math.max(0, 1 - hoursSince(e.lastUpdated, e.origin) / 72);
  const urgency = 0.7 * decision + 0.3 * recency;
  const roleW = a.roleWeights[role] ?? 0.1;
  const strategic = a.strategicPriority ? (5 - a.strategicPriority) / 4 : 0.2;
  const total = 0.25 * relevance + 0.35 * materiality + 0.15 * urgency + 0.15 * roleW + 0.1 * strategic;
  return { relevance, materiality, urgency, role: roleW, strategic, total };
}

export function scope(e: NewsEvent): "company-wide" | "role-specific" {
  const strongRoles = Object.values(e.analysis.roleWeights).filter((w) => (w ?? 0) >= 0.6).length;
  return e.materiality >= 70 || strongRoles >= 3 ? "company-wide" : "role-specific";
}

export { clusterArticles };

/**
 * One event, one tier. Keeps relevance, impact and coverage separate:
 *  - critical / important: direct company relevance (impact decides which)
 *  - emerging: connected to a NexusFlow project/assumption/vendor but not directly material yet (still For You, lower urgency)
 *  - discovery: topical interest with no company connection (Explore only)
 *  - filtered: no meaningful relevance (never shown as insight)
 */
export type Tier = "critical" | "important" | "emerging" | "discovery" | "filtered";
export function tierOf(e: NewsEvent): Tier {
  if (e.feed === "filtered") return "filtered";
  if (e.feed === "for-you") return e.impact === "critical" ? "critical" : "important";
  const a = e.analysis;
  const connected = !a.discoveryOnly && (a.effects.length > 0 || a.projects.length > 0);
  return connected ? "emerging" : "discovery";
}
