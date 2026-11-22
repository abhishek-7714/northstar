import { z } from "zod";
import { ASSUMPTIONS } from "../../seed/company";
import type { Article, EventAnalysis } from "../../types";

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
});

export async function refineWithLLM(a: EventAnalysis, arts: Article[]): Promise<{ analysis: EventAnalysis } | { skipped: true }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || a.effects.length === 0) return { skipped: true };
  const model = process.env.NORTHSTAR_LLM_MODEL ?? "claude-sonnet-5-5";
  const prompt = {
    task: "You verify whether external news causally affects specific internal company assumptions. Mark supported=false when the news is unrelated to the assumption or has been misread (for example a stock price taken for an API price, or a different company or product). Mark supported=true when the news plausibly bears on the decision the assumption underpins, including as a candidate to evaluate or a development to watch, but say plainly what the evidence does and does not show. Never claim an effect the sources do not support. Do not state numbers that are not in the sources or assumptions. Keep oneLiner under 140 characters. Reply with JSON only.",
    articles: arts.slice(0, 8).map((x) => ({ publisher: x.publisher, headline: x.headline, snippet: x.summary.slice(0, 300) })),
    candidate_connections: a.effects.map((e) => { const s = ASSUMPTIONS.find((x) => x.id === e.assumptionId)!; return { assumptionId: e.assumptionId, assumption: s.statement, source_passage: s.passage, proposed_effect: e.effect, proposed_explanation: e.rationale }; }),
    required_json_shape: { oneLiner: "<=140 chars, why executive should care", whyItMatters: "2-3 sentences", connections: [{ assumptionId: "", supported: true, explanation: "causal explanation" }] },
  };
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 900, messages: [{ role: "user", content: JSON.stringify(prompt) }] }), signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const body = (await res.json()) as { content?: { text?: string }[] };
  const txt = body.content?.map((c) => c.text ?? "").join("") ?? "";
  const json = Out.parse(JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1)));
  const clip = (t: string, n: number) => (t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");
  const verdicts = new Map(json.connections.map((c) => [c.assumptionId, c]));
  const effects = a.effects.filter((e) => verdicts.get(e.assumptionId)?.supported !== false).map((e) => ({ ...e, rationale: clip(verdicts.get(e.assumptionId)?.explanation ?? e.rationale, 500) }));
  // Keep the event coherent with the model's verdict: a recommendation tied to a rejected assumption goes, and an event
  // with no surviving company connection is shown as discovery rather than as a NexusFlow development.
  const kept = new Set(effects.map((e) => e.assumptionId));
  const recommendations = a.recommendations.filter((r) => !r.assumptionId || kept.has(r.assumptionId));
  const noLink = effects.length === 0;
  return {
    analysis: {
      ...a, oneLiner: clip(json.oneLiner, 140), whyItMatters: clip(json.whyItMatters, 600), effects, recommendations, engine: "llm+rules",
      ...(noLink ? { discoveryOnly: true, relevance: "emerging" as const } : {}),
      limitations: [...(a.limitations ?? []).filter((l) => !l.startsWith("Relationships come from a rule-based")), ...(noLink ? ["The model found no assumption causally affected by this, so it is shown for discovery only."] : [])],
    },
  };
}
