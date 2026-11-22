import { z } from "zod";
import { ASSUMPTIONS } from "../../seed/company";
import type { Article, EventAnalysis, SecondOrderChain } from "../../types";

/**
 * Optional LLM verification layer (Anthropic Messages API). Active only when ANTHROPIC_API_KEY is set.
 * It may (a) reject a rule-derived assumption connection it judges causally unsupported, (b) rewrite the one-liner and
 * the why-it-matters prose. It can never add a connection to an assumption id that does not exist, never alter
 * internal passages, and never change materiality, so impact stays independent of the model.
 * STATUS: implemented against the public Messages API contract; UNVERIFIED without a key (see IMPLEMENTATION_STATUS.md).
 */
const Out = z.object({
  oneLiner: z.string().min(8).max(400),
  whyItMatters: z.string().min(20).max(1500),
  connections: z.array(z.object({ assumptionId: z.string(), supported: z.boolean(), explanation: z.string().max(3000) })),
  secondOrder: z.array(z.unknown()).optional(),
});
const Chain = z.object({
  assumptionId: z.string(), headline: z.string().min(8), confidence: z.enum(["low", "medium"]).catch("low"),
  hops: z.array(z.object({ consequence: z.string().min(8), mechanism: z.string().min(8), assumptionId: z.string().optional(), projectKey: z.string().optional() })).min(1),
});
const PROJECT_KEYS = new Set(ASSUMPTIONS.map((x) => x.project).filter(Boolean) as string[]);
const clip = (t: string, n: number) => (t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

/**
 * Second-order guard. A chain survives only if it starts from a connection the model confirmed, runs at most 2 hops, and every
 * hop is anchored to an assumption or Jira project that really exists. Anything else is dropped, so a chain can never wander
 * into free-floating claims. Confidence is capped at "medium": this is inference, never evidence.
 */
export function validChains(raw: unknown[] | undefined, startable: Set<string>): SecondOrderChain[] {
  const out: SecondOrderChain[] = [];
  for (const c of raw ?? []) {
    const p = Chain.safeParse(c); if (!p.success) continue;
    const ch = p.data;
    if (!startable.has(ch.assumptionId)) continue;
    // A chain must be contiguous: it ends at the first hop that is not anchored to a real assumption or project.
    const anchored = (h: { assumptionId?: string; projectKey?: string }) => !!((h.assumptionId && ASSUMPTIONS.some((x) => x.id === h.assumptionId)) || (h.projectKey && PROJECT_KEYS.has(h.projectKey)));
    const hops: typeof ch.hops = [];
    for (const h of ch.hops.slice(0, 2)) { if (!anchored(h)) break; hops.push(h); }
    if (hops.length === 0) continue;
    out.push({
      assumptionId: ch.assumptionId, headline: clip(ch.headline, 140), confidence: ch.confidence,
      hops: hops.map((h) => ({ consequence: clip(h.consequence, 200), mechanism: clip(h.mechanism, 300), assumptionId: h.assumptionId && ASSUMPTIONS.some((x) => x.id === h.assumptionId) ? h.assumptionId : undefined, projectKey: h.projectKey && PROJECT_KEYS.has(h.projectKey) ? h.projectKey : undefined })),
    });
    if (out.length === 2) break;
  }
  return out;
}

export async function refineWithLLM(a: EventAnalysis, arts: Article[]): Promise<{ analysis: EventAnalysis } | { skipped: true }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || a.effects.length === 0) return { skipped: true };
  const model = process.env.NORTHSTAR_LLM_MODEL ?? "claude-sonnet-5-5";
  const prompt = {
    task: "You verify whether external news causally affects specific internal company assumptions. Mark supported=false when the news is unrelated to the assumption or has been misread (for example a stock price taken for an API price, or a different company or product). Mark supported=true when the news plausibly bears on the decision the assumption underpins, including as a candidate to evaluate or a development to watch, but say plainly what the evidence does and does not show. Never claim an effect the sources do not support. Do not state numbers that are not in the sources or assumptions. Keep oneLiner under 140 characters. Also give secondOrder: up to 2 chains of knock-on effects, each starting from one confirmed assumptionId in candidate_connections and following at most 2 hops. Every hop must name an existing assumptionId or projectKey from company_context, state the consequence and the mechanism, and must not invent facts, numbers or events. Use confidence low unless the mechanism is direct. Return an empty secondOrder if no sound chain exists. Reply with JSON only.",
    articles: arts.slice(0, 8).map((x) => ({ publisher: x.publisher, headline: x.headline, snippet: x.summary.slice(0, 300) })),
    candidate_connections: a.effects.map((e) => { const s = ASSUMPTIONS.find((x) => x.id === e.assumptionId)!; return { assumptionId: e.assumptionId, assumption: s.statement, source_passage: s.passage, proposed_effect: e.effect, proposed_explanation: e.rationale }; }),
    company_context: ASSUMPTIONS.map((x) => ({ assumptionId: x.id, statement: x.statement, dependency: x.dependency, projectKey: x.project, owner: x.owner })),
    required_json_shape: { secondOrder: [{ assumptionId: "", headline: "", confidence: "low|medium", hops: [{ consequence: "", mechanism: "", assumptionId: "or projectKey", projectKey: "" }] }], oneLiner: "<=140 chars, why executive should care", whyItMatters: "2-3 sentences", connections: [{ assumptionId: "", supported: true, explanation: "causal explanation" }] },
  };
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 2200, messages: [{ role: "user", content: JSON.stringify(prompt) }] }), signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const body = (await res.json()) as { content?: { text?: string }[] };
  const txt = body.content?.map((c) => c.text ?? "").join("") ?? "";
  const json = Out.parse(JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1)));
  const verdicts = new Map(json.connections.map((c) => [c.assumptionId, c]));
  const effects = a.effects.filter((e) => verdicts.get(e.assumptionId)?.supported !== false).map((e) => ({ ...e, rationale: clip(verdicts.get(e.assumptionId)?.explanation ?? e.rationale, 500) }));
  // Keep the event coherent with the model's verdict: a recommendation tied to a rejected assumption goes, and an event
  // with no surviving company connection is shown as discovery rather than as a NexusFlow development.
  const kept = new Set(effects.map((e) => e.assumptionId));
  const recommendations = a.recommendations.filter((r) => !r.assumptionId || kept.has(r.assumptionId));
  const noLink = effects.length === 0;
  return {
    analysis: {
      ...a, secondOrder: validChains(json.secondOrder, kept), oneLiner: clip(json.oneLiner, 140), whyItMatters: clip(json.whyItMatters, 600), effects, recommendations, engine: "llm+rules",
      ...(noLink ? { discoveryOnly: true, relevance: "emerging" as const } : {}),
      limitations: [...(a.limitations ?? []).filter((l) => !l.startsWith("Relationships come from a rule-based")), ...(noLink ? ["The model found no assumption causally affected by this, so it is shown for discovery only."] : [])],
    },
  };
}
