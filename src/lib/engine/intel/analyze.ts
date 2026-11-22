import { db, nowIso } from "../db";
import { sha1, topicTags } from "../normalize";
import { articlesForEvent } from "../store";
import { ASSUMPTIONS } from "../../seed/company";
import { impactFromMateriality } from "../../pipeline/events";
import { EXPLORE_RULES, SIGNALS, direction, pctOf, providerOf, type MatchCtx, type Signal } from "./signals";
import { refineWithLLM } from "./llm";
import type { Article, AssumptionEffect, Confidence, EventAnalysis, RecommendationSeed, AnalysisStatus, Relevance } from "../../types";

export const ENGINE_VERSION = "rules-v2";
const MS_DAY = 86400_000;

export interface AnalysisOutcome { status: AnalysisStatus; analysis: EventAnalysis | null; hash: string; reason?: string }

const isPrimary = (a: Article) => a.sourceType === "primary" || a.sourceType === "regulator";
const confRank: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };
const minConf = (a: Confidence, b: Confidence): Confidence => (confRank[a] <= confRank[b] ? a : b);

function match(sig: Signal, arts: Article[]): Article[] {
  return arts.filter((a) => {
    const full = `${a.headline}. ${a.summary}`;
    // Subject and the change itself must both be in the headline; remaining context groups may come from the snippet.
    for (const g of sig.require.slice(0, 2)) if (!g.some((re) => re.test(a.headline))) return false;
    if (!sig.require.every((g) => g.some((re) => re.test(full)))) return false;
    if (sig.exclude && sig.exclude.test(full)) return false;
    return true;
  });
}

function eventConfidence(all: Article[], matched: Article[]): { level: Confidence; quality: EventAnalysis["evidenceQuality"]; pubs: number; primary: number } {
  const pubs = new Set(all.map((a) => a.publisher)).size;
  const primary = matched.filter(isPrimary).length;
  const level: Confidence = primary >= 1 ? "high" : pubs >= 2 ? "medium" : "low";
  const quality = primary >= 1 && pubs >= 2 ? "strong" : primary >= 1 || pubs >= 2 ? "moderate" : "limited";
  return { level, quality, pubs, primary };
}

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export async function analyzeEvent(eventId: string): Promise<AnalysisOutcome> {
  const arts = articlesForEvent(eventId).filter((a) => !!a.headline);
  const hash = sha1(JSON.stringify([ENGINE_VERSION, !!process.env.ANTHROPIC_API_KEY, arts.map((a) => a.id).sort()]));
  if (!arts.length) return { status: "filtered", analysis: null, hash, reason: "no articles" };
  let lead = [...arts].sort((a, b) => Number(isPrimary(b)) - Number(isPrimary(a)) || +new Date(a.publishedAt) - +new Date(b.publishedAt))[0];
  const now = Date.now();

  // 1) Company signals
  let best: { sig: Signal; matched: Article[]; sev: number; ctx: MatchCtx } | null = null;
  for (const sig of SIGNALS) {
    const matched = match(sig, arts);
    if (!matched.length) continue;
    const m = [...matched].sort((a, b) => Number(isPrimary(b)) - Number(isPrimary(a)))[0];
    const text = matched.map((x) => `${x.headline}. ${x.summary}`).join(" ");
    const ctx: MatchCtx = { dir: direction(m.headline + " " + m.summary), pct: pctOf(m.headline) ?? pctOf(m.summary), provider: providerOf(m.headline), quote: m.headline, primary: isPrimary(m), text };
    const sev = sig.severity(ctx);
    if (!best || sev > best.sev) best = { sig, matched, sev, ctx };
  }

  const pubs = new Set(arts.map((a) => a.publisher));
  const lim = ["Analysis used headlines and publisher snippets only; full article text was not accessed."];

  if (best) {
    const { sig, matched, ctx } = best;
    lead = [...matched].sort((a, b) => Number(isPrimary(b)) - Number(isPrimary(a)) || +new Date(a.publishedAt) - +new Date(b.publishedAt))[0];
    const conf = eventConfidence(arts, matched);
    const unresolved = !!sig.requiresDirection && ctx.dir === "unclear";
    if (unresolved && conf.level === "low") {
      return { status: "insufficient", hash, reason: "direction of change unclear from a single secondary source", analysis: base(sig, ctx, arts, lead, conf, [], [], lim, "insufficient") };
    }
    const effects: AssumptionEffect[] = sig.effects(ctx)
      .filter((e) => ASSUMPTIONS.some((a) => a.id === e.assumptionId))
      .map((e) => ({
        assumptionId: e.assumptionId, effect: e.effect,
        rationale: `${e.why} Evidence: “${ctx.quote}” (${matched[0].publisher}).`,
        confidence: unresolved ? "low" : minConf(e.maxConfidence, conf.level),
      }));
    const strong = (id?: string) => effects.some((e) => (!id || e.assumptionId === id) && ["challenges", "pressures", "supports"].includes(e.effect) && e.confidence !== "low");
    const recs: RecommendationSeed[] = [];
    const r = sig.rec?.(ctx);
    if (r && (r.type === "monitor" || strong() || effects.some((e) => e.effect === "review" || e.effect === "informs"))) {
      const asm = r.assumptionId ? ASSUMPTIONS.find((a) => a.id === r.assumptionId) : undefined;
      const propose = !!asm && strong(r.assumptionId) && r.type !== "monitor";
      recs.push({
        type: r.type, title: r.title, detail: r.detail, steps: r.steps, ownerHint: r.owner, assumptionId: r.assumptionId, timeframe: r.timeframe, ifAct: r.ifAct, ifNot: r.ifNot, caveats: r.caveats,
        proposesUpdate: propose,
        proposedText: propose && asm ? `${asm.passage} [Northstar review note, ${dateLabel(new Date(now).toISOString())}: ${lead.publisher} reported “${ctx.quote}”. ${asm.owner} to confirm whether this assumption still holds.]` : undefined,
      });
    }
    let analysis = base(sig, ctx, arts, lead, conf, effects, recs, lim, "analysed");
    // Weak connection + weak evidence (only "informs/review" effects, no primary source, a single publisher) is discovery, not a
    // NexusFlow development. This keeps a stream of preprints or single-source posts out of For You's Emerging list.
    const weak = effects.every((e) => e.effect === "informs" || e.effect === "review") && !arts.some(isPrimary) && pubs.size < 2;
    if (weak && analysis.relevance !== "direct") analysis.discoveryOnly = true;
    // Optional LLM refinement: verifies relationships and rewrites prose. Falls back silently-but-visibly to rules.
    const refined = await refineWithLLM(analysis, arts).catch((e) => ({ error: String(e) }));
    if ("analysis" in refined) analysis = refined.analysis;
    else if ("error" in refined) analysis.limitations = [...(analysis.limitations ?? []), `LLM refinement failed (${refined.error.slice(0, 80)}); rule-based analysis shown.`];
    return { status: "analysed", analysis, hash };
  }

  // 2) Explore interest (no company connection required)
  const tags = new Set(arts.flatMap((a) => topicTags(a.headline))); // headline-only: a passing mention in a snippet is not a topic
  const evidenceOk = arts.some(isPrimary) || pubs.size >= 2;
  const fresh = now - Math.max(...arts.map((a) => +new Date(a.publishedAt))) < 4 * MS_DAY;
  const rule = EXPLORE_RULES.find((r) => r.tags.every((t) => tags.has(t)));
  if (rule && evidenceOk && fresh) {
    const conf = eventConfidence(arts, arts);
    const analysis: EventAnalysis = {
      key: `explore-${rule.label.toLowerCase().replace(/\W+/g, "-")}`, category: rule.category, headline: lead.headline, whatHappened: lead.summary || lead.headline,
      whyItMatters: `Relevant to executive interest in ${rule.label.toLowerCase()}. No NexusFlow assumption, project or decision is clearly affected, so this is shown for discovery only.`,
      implications: [], affectedAreas: [], affectedMarkets: [], materiality: 28, impact: "low", roleWeights: rule.roles, effects: [], projects: [],
      confidence: conf.level === "high" ? "medium" : conf.level, evidenceQuality: conf.quality,
      evidenceNote: `${arts.length} article${arts.length > 1 ? "s" : ""} from ${pubs.size} publisher${pubs.size > 1 ? "s" : ""}.`,
      recommendations: [], qa: genericQA(arts, []), related: [],
      discovery: { why: `Matches ${rule.label.toLowerCase()} interests of your role. No company connection is claimed.`, actions: ["Follow topic", "Request productivity assessment"] },
      oneLiner: lead.summary ? lead.summary.split(/(?<=[.!?])\s/)[0].slice(0, 140) : lead.headline, direction: "neutral", timeHorizon: "No linked decision",
      limitations: [...lim, "No internal assumption was matched; relevance is topical."], engine: ENGINE_VERSION, relevance: "emerging", discoveryOnly: true,
    };
    return { status: "analysed", analysis, hash };
  }
  return { status: "filtered", analysis: null, hash, reason: "no meaningful relationship to NexusFlow or executive interests" };
}

function genericQA(arts: Article[], effects: AssumptionEffect[]) {
  const pubs = [...new Set(arts.map((a) => a.publisher))];
  return [
    { q: "Which sources reported this?", a: `${arts.length} article${arts.length > 1 ? "s" : ""} from ${pubs.length} publisher${pubs.length > 1 ? "s" : ""}: ${pubs.slice(0, 6).join(", ")}${pubs.length > 6 ? ", …" : ""}. All links go to the original publisher.`, keywords: ["source", "sources", "reported", "who", "publisher"] },
    { q: "What internal evidence supports the connection?", a: effects.length ? `The connection rests on these internal statements: ${effects.map((e) => ASSUMPTIONS.find((x) => x.id === e.assumptionId)?.statement).filter(Boolean).slice(0, 3).join(" | ")}` : "No internal assumption is directly connected. Northstar will not invent one.", keywords: ["internal", "evidence", "connection", "assumption", "document", "why"] },
    { q: "What is the main uncertainty?", a: "Northstar analysed headlines and publisher snippets, not full articles, and cannot see NexusFlow's contracts, hedges or model mix. Treat implications as prompts for the owner, not conclusions.", keywords: ["uncertain", "uncertainty", "caveat", "risk", "sure"] },
  ];
}

function base(sig: Signal, ctx: MatchCtx, arts: Article[], lead: Article, conf: ReturnType<typeof eventConfidence>, effects: AssumptionEffect[], recs: RecommendationSeed[], lim: string[], status: "analysed" | "insufficient"): EventAnalysis {
  const materiality = sig.severity(ctx);
  const urgencyDays = sig.decision ? Math.round((+new Date(sig.decision.date) - Date.now()) / MS_DAY) : undefined;
  const grounded = sig.groundedExposure?.(ctx) ?? false;
  const strongEffect = effects.some((e) => ["challenges", "pressures", "supports"].includes(e.effect) && e.confidence !== "low");
  const relevance: Relevance | undefined = status === "insufficient" ? "emerging" : sig.forceDirect ? "direct" : strongEffect && materiality >= 50 ? "direct" : grounded && effects.some((e) => e.effect === "pressures") ? "direct" : effects.length || Object.keys(sig.roleWeights).length ? "emerging" : "none";
  return {
    key: sig.id, category: sig.category, headline: lead.headline, whatHappened: lead.summary || lead.headline,
    whyItMatters: sig.why(ctx), implications: status === "insufficient" ? ["Evidence is too thin to draw implications: the direction of the change could not be determined from a single secondary source."] : sig.implications(ctx),
    affectedAreas: sig.areas, affectedMarkets: sig.markets, materiality, impact: impactFromMateriality(materiality),
    urgencyDays: urgencyDays != null && urgencyDays >= 0 ? urgencyDays : undefined, decision: sig.decision?.label, roleWeights: sig.roleWeights, strategicPriority: sig.strategicPriority,
    effects, projects: sig.projects, confidence: status === "insufficient" ? "low" : conf.level, evidenceQuality: status === "insufficient" ? "limited" : conf.quality,
    evidenceNote: `${arts.length} article${arts.length > 1 ? "s" : ""} from ${conf.pubs} publisher${conf.pubs > 1 ? "s" : ""}${conf.primary ? `, ${conf.primary} primary/regulator` : ", none primary"}. Impact is assessed separately from coverage.`,
    interpretationCaveat: status === "insufficient" ? "Insufficient evidence: shown for awareness only." : undefined,
    recommendations: recs, qa: genericQA(arts, effects), related: [],
    discovery: relevance === "emerging" ? { why: `${sig.label}: connected to ${sig.areas[0] ?? "an active area"}, but not strongly enough to challenge an assumption.`, actions: ["Connect to project", "Request investigation"] } : undefined,
    groundedExposure: grounded, oneLiner: sig.oneLiner(ctx), direction: sig.direction(ctx), timeHorizon: sig.decision ? `By ${sig.decision.label}` : "No linked decision date",
    limitations: [...lim, "Relationships come from a rule-based signal catalogue, with each effect explained, and not from an LLM. Set ANTHROPIC_API_KEY to add LLM verification.", ...(effects.length ? ["Internal passages are from the synced Confluence snapshot; see Settings for live status."] : ["No internal assumption was matched."])],
    engine: ENGINE_VERSION, relevance,
  };
}

/** Analyse events whose evidence changed. Idempotent: unchanged events (same hash) are skipped. Human decisions live elsewhere and are untouched. */
export async function analyzePending(limit = 1500): Promise<{ analysed: number; skipped: number; failed: number; filtered: number; changed: string[] }> {
  const d = db();
  const rows = d.prepare("SELECT id, analysis_hash, analysis_status FROM events ORDER BY latest_at DESC LIMIT ?").all(limit * 4) as { id: string; analysis_hash: string | null; analysis_status: string }[];
  const out = { analysed: 0, skipped: 0, failed: 0, filtered: 0, changed: [] as string[] };
  for (const r of rows) {
    if (out.analysed + out.filtered + out.failed >= limit) break;
    try {
      // Everything for one event, including reading its articles, is isolated: one bad event never blocks the batch.
      const arts = articlesForEvent(r.id);
      const expect = sha1(JSON.stringify([ENGINE_VERSION, !!process.env.ANTHROPIC_API_KEY, arts.map((a) => a.id).sort()]));
      if (r.analysis_hash === expect && r.analysis_status !== "pending" && r.analysis_status !== "failed") { out.skipped++; continue; }
      const res = await analyzeEvent(r.id);
      d.prepare("UPDATE events SET analysis_status=?, analysis_hash=?, analysis_json=?, analysed_at=?, category=?, markets_json=?, event_confidence=? WHERE id=?")
        .run(res.status, res.hash, res.analysis ? JSON.stringify(res.analysis) : null, nowIso(), res.analysis?.category ?? null, JSON.stringify(res.analysis?.affectedMarkets ?? []), res.analysis?.confidence ?? null, r.id);
      if (res.status === "filtered") out.filtered++; else { out.analysed++; out.changed.push(r.id); }
      if (res.status !== "filtered") d.prepare("INSERT INTO event_history (event_id, at, kind, detail) VALUES (?,?,?,?)").run(r.id, nowIso(), "analysed", `${res.status}${res.analysis ? ` · ${res.analysis.key} · confidence ${res.analysis.confidence}` : ""}`);
    } catch (e) {
      out.failed++;
      d.prepare("UPDATE events SET analysis_status='failed', analysis_json=NULL, analysed_at=? WHERE id=?").run(nowIso(), r.id);
      d.prepare("INSERT INTO event_history (event_id, at, kind, detail) VALUES (?,?,?,?)").run(r.id, nowIso(), "analysis_failed", String(e).slice(0, 200));
    }
  }
  return out;
}
