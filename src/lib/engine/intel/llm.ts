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
  oneLiner: z.string().min(8).max(140),
  whyItMatters: z.string().min(20).max(600),
  connections: z.array(z.object({ assumptionId: z.string(), supported: z.boolean(), explanation: z.string().max(500) })),
});

export async function refineWithLLM(a: EventAnalysis, arts: Article[]): Promise<{ analysis: EventAnalysis } | { skipped: true }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || a.effects.length === 0) return { skipped: true };
  const model = process.env.NORTHSTAR_LLM_MODEL ?? "claude-sonnet-5-5";
  const prompt = {
    task: "You verify whether external news causally affects specific internal company assumptions. Be conservative. If the causal link is not evident from the headlines and snippets, mark supported=false. Do not state numbers that are not in the sources or assumptions. Reply with JSON only.",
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
  const verdicts = new Map(json.connections.map((c) => [c.assumptionId, c]));
  const effects = a.effects.filter((e) => verdicts.get(e.assumptionId)?.supported !== false).map((e) => ({ ...e, rationale: verdicts.get(e.assumptionId)?.explanation ?? e.rationale }));
  return { analysis: { ...a, oneLiner: json.oneLiner, whyItMatters: json.whyItMatters, effects, engine: "llm+rules", limitations: (a.limitations ?? []).filter((l) => !l.startsWith("Relationships come from a rule-based")) } };
}
