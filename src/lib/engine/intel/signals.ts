import type { Category, Confidence, EffectKind, RoleId } from "../../types";

/**
 * The company-signal catalogue. Each signal encodes a *causal* link between a kind of external development and specific
 * NexusFlow assumptions (from the Confluence snapshot). A signal only fires when:
 *   1. the subject appears in a headline, AND
 *   2. every other requirement group is satisfied by that same article's headline + snippet.
 * Keyword overlap alone never creates a connection; each effect carries its own causal explanation.
 * Nothing here states a number that is not either in the matched article text or in NexusFlow's own documents.
 */
export interface MatchCtx {
  dir: "down" | "up" | "unclear";
  pct: number | null; // percentage stated in the matched text, if any
  provider: string | null;
  quote: string; // the matched headline
  primary: boolean; // matched article is from a primary/regulator source
  text: string;
}
export interface EffectDef { assumptionId: string; effect: EffectKind; why: string; maxConfidence: Confidence }
export interface Signal {
  id: string;
  label: string;
  category: Category;
  require: RegExp[][]; // group 0 must match the headline; every group must match headline+snippet
  exclude?: RegExp;
  severity: (c: MatchCtx) => number; // business materiality if the relationship holds. Independent of coverage.
  decision?: { date: string; label: string };
  roleWeights: Partial<Record<RoleId, number>>;
  strategicPriority?: 1 | 2 | 3 | 4;
  projects: string[];
  areas: string[];
  markets: string[];
  direction: (c: MatchCtx) => "positive" | "negative" | "mixed" | "neutral";
  effects: (c: MatchCtx) => EffectDef[];
  groundedExposure?: (c: MatchCtx) => boolean;
  forceDirect?: boolean; // a named NexusFlow vendor/dependency is directly involved
  implications: (c: MatchCtx) => string[];
  oneLiner: (c: MatchCtx) => string;
  why: (c: MatchCtx) => string;
  rec?: (c: MatchCtx) => { type: "reconsider" | "improve" | "investigate" | "explore-opportunity" | "monitor"; title: string; detail: string; steps: string[]; owner: string; timeframe: string; ifAct: string; ifNot: string; caveats: string[]; assumptionId?: string } | null;
  requiresDirection?: boolean; // if direction can't be read from a lone secondary source, evidence is "insufficient"
}

const DOWN = /\b(cut|cuts|cutting|slash|slashes|slashed|lower|lowers|lowered|reduc\w+|drop|drops|dropped|cheaper|discount\w*|free|undercut\w*|slump\w*|plunge\w*)\b/i;
const UP = /\b(rais\w+|increas\w+|hike\w*|rise|rises|surge\w*|jump\w*|higher|climb\w*|soar\w*|more expensive)\b/i;
export const direction = (t: string): MatchCtx["dir"] => (DOWN.test(t) && !UP.test(t) ? "down" : UP.test(t) && !DOWN.test(t) ? "up" : "unclear");
export const pctOf = (t: string): number | null => { const m = /(\d{1,3}(?:\.\d+)?)\s?(?:%|per ?cent)/i.exec(t); return m ? Number(m[1]) : null; };
export const providerOf = (t: string): string | null => /\b(OpenAI|Anthropic|Gemini|Google|Mistral|DeepSeek|AWS|Bedrock|Azure|Microsoft|Meta)\b/i.exec(t)?.[1] ?? null;
const fmtPct = (c: MatchCtx) => (c.pct != null ? ` The coverage reports a change of ${c.pct}%.` : "");

const GATE = { date: "2027-01-15", label: "CostDown build gate, 15 Jan 2027" };

export const SIGNALS: Signal[] = [
  {
    id: "llm-pricing", label: "LLM provider pricing change", category: "AI & models",
    require: [[/\b(OpenAI|Anthropic|Google|Gemini|Claude|GPT[-\w.]*|Mistral|DeepSeek|Bedrock|Azure OpenAI)\b/i], [/\b(pric(e|es|ing)|cheaper|per million tokens|per[- ]token|costs? per)\b/i], [/\b(LLMs?|tokens?|inference|language models?|foundation models?|GPT[-\w.]*|Claude|Gemini|Bedrock|AI models?|API pricing|model pricing|API prices?)\b/i]],
    exclude: /\b(stock price|share price|price target|bitcoin|crypto|subscription|Pricing Calculator|Lambda|EC2|S3|Cognito|CloudWatch|Black Friday|Cyber Week)\b/i,
    severity: (c) => (c.provider === "OpenAI" ? 88 : c.provider === "Anthropic" ? 74 : 58) - (c.dir === "unclear" ? 8 : 0),
    decision: GATE, roleWeights: { cto: 1, cfo: 1, ceo: 0.8, vpp: 0.5, coo: 0.3 }, strategicPriority: 2, projects: ["KAN-5", "KAN-1"],
    areas: ["Project CostDown", "Atlas unit economics", "FY2027 gross margin"], markets: ["North America", "Europe", "India"],
    direction: () => "mixed", requiresDirection: true,
    effects: (c) => {
      const isOpenAI = c.provider === "OpenAI";
      if (c.dir === "down") {
        const big = c.pct != null && c.pct >= 50;
        return [
          { assumptionId: "A-04", effect: big ? "challenges" : "pressures", maxConfidence: "high", why: big ? `The CostDown PRD names a provider price cut of half or more as the biggest risk to the case. The coverage reports a cut of ${c.pct}%, which meets that threshold.` : `The PRD's risk is a provider cut of half or more. ${c.pct != null ? `The reported ${c.pct}% is below that threshold, so this does not break the assumption on its own, but` : "The size of the cut is not stated in the headline, but"} a lower API price moves in the direction of that risk.` },
          { assumptionId: "A-01", effect: isOpenAI ? "challenges" : "pressures", maxConfidence: "medium", why: isOpenAI ? "ADR-003's 2026 cost model assumed OpenAI's price for the primary model would not change during the year. A price reduction by OpenAI directly contradicts that." : `ADR-003 assumed nothing would match OpenAI at materially lower cost. A cheaper offer from ${c.provider ?? "another provider"} bears on that assumption and on failover economics.` },
          { assumptionId: "A-02", effect: "pressures", maxConfidence: "medium", why: "The CostDown build gate proceeds only if tier-1 API inference is still above $2 per million tokens on 15 January. A lower API price moves the measured price toward that threshold. NexusFlow's actual blended price and contract terms are not visible to Northstar." },
          { assumptionId: "A-03", effect: "pressures", maxConfidence: "medium", why: "Every CostDown savings figure is measured against a $3.10 blended baseline. If NexusFlow's effective price changes, that baseline needs re-basing." },
        ];
      }
      if (c.dir === "up") return [
        { assumptionId: "A-02", effect: "supports", maxConfidence: "medium", why: "A higher API price strengthens the build-versus-buy case for the in-house serving layer, which is what the $2 gate tests." },
        { assumptionId: "A-01", effect: isOpenAI ? "challenges" : "informs", maxConfidence: "medium", why: isOpenAI ? "ADR-003's cost model assumed OpenAI's price would hold for the year; an increase breaks that assumption in the unfavourable direction." : "A price increase elsewhere may change relative failover economics." },
        { assumptionId: "A-03", effect: "pressures", maxConfidence: "medium", why: "The $3.10 blended baseline would need re-basing if NexusFlow's effective price rises." },
      ];
      return [{ assumptionId: "A-03", effect: "review", maxConfidence: "low", why: "A pricing change was reported but its direction could not be determined from the headline and snippet. The $3.10 baseline may need review once the direction and size are confirmed." }];
    },
    implications: (c) => [
      c.dir === "down" ? "A lower API price weakens the payback case for the in-house serving layer, while improving gross margin without new infrastructure. Neither effect has been modelled." : c.dir === "up" ? "A higher API price strengthens the case for in-house serving but raises cost of revenue until then." : "Direction of the price change is unclear from the source text; confirm before acting.",
      "NexusFlow's effective price depends on its model mix and enterprise agreement, which Northstar cannot see.",
    ],
    oneLiner: (c) => (c.dir === "down" ? "Could change the economics of Project CostDown." : c.dir === "up" ? "Raises the cost baseline CostDown is measured against." : "May affect the cost assumptions behind Project CostDown."),
    why: (c) => `${c.provider ?? "An LLM provider"} changed API pricing.${fmtPct(c)} CostDown's build gate on 15 January depends on where tier-1 API pricing stands, and ADR-003's cost model assumed stable OpenAI pricing.`,
    rec: (c) => ({ type: "reconsider", assumptionId: "A-02", title: "Re-baseline the CostDown gate before 15 January", detail: "Ask Finance to rerun the CostDown business case on the new pricing and confirm whether the $2 threshold still separates build from buy.", steps: ["Confirm NexusFlow's effective blended price after the change", "Rerun payback with the revised price", "Decide at the gate with updated numbers"], owner: "Karthik Iyer", timeframe: "Before the 15 Jan 2027 gate", ifAct: "The gate decision rests on current prices rather than the 2026 baseline.", ifNot: "The build-or-buy decision may be taken against a stale price.", caveats: [c.dir === "unclear" ? "Direction of the change is unconfirmed." : "Effective impact depends on NexusFlow's contract and model mix.", "Based on headlines and snippets, not the full announcement."] }),
  },
  {
    id: "zentrik-pricing", label: "Zentrik pricing change", category: "Competitors",
    require: [[/\bZentrik\b/i], [/\b(pric(e|es|ing)|per[- ]seat|renewals?|plans?|tiers?)\b/i]],
    severity: () => 74, decision: { date: "2026-12-15", label: "FY2027 pricing and packaging, 15 Dec 2026" },
    roleWeights: { vps: 1, ceo: 0.8, cfo: 0.6, vpp: 0.3 }, strategicPriority: 1, projects: ["KAN-1"],
    areas: ["Banking pipeline", "1 Feb 2027 pricing transition", "Competitive positioning"], markets: ["North America"],
    direction: (c) => (c.dir === "up" ? "positive" : c.dir === "down" ? "negative" : "mixed"), requiresDirection: true,
    effects: (c) => [
      { assumptionId: "A-09", effect: c.dir === "up" ? "supports" : c.dir === "down" ? "challenges" : "review", maxConfidence: "high", why: c.dir === "up" ? "The Zentrik battlecard records a ~12% increase reported by two customers but treats it as unverified. A published report of a Zentrik price increase corroborates it." : c.dir === "down" ? "The battlecard expects a Zentrik price increase. Reports of a decrease contradict that expectation." : "The battlecard's Zentrik pricing intel is unverified; this coverage touches the same topic but the direction is unclear." },
      { assumptionId: "A-10", effect: c.dir === "up" ? "supports" : c.dir === "down" ? "pressures" : "review", maxConfidence: "medium", why: c.dir === "up" ? "Outcome pricing wins on seat-reduction math. Higher seat prices make that argument stronger." : "Outcome pricing's advantage depends on seat-based incumbents costing more; a Zentrik price move changes that comparison." },
    ],
    implications: (c) => [c.dir === "up" ? "Zentrik's mid-market banking customers may re-open vendor comparisons, which the battlecard identifies as NexusFlow's best target list." : "Competitive pricing context for the 15 December decision has changed.", "The exact change by tier is not confirmed in the headline text."],
    oneLiner: (c) => (c.dir === "up" ? "Corroborates the competitor price rise your pricing decision depends on." : "Changes the competitor pricing context for the 15 December decision."),
    why: () => "Zentrik is NexusFlow's most frequent competitor in mid-market banking, and the FY2027 pricing and packaging decision is due 15 December.",
    rec: (c) => ({ type: "explore-opportunity", assumptionId: "A-09", title: c.dir === "up" ? "Verify and use the Zentrik price rise in banking outreach" : "Review the competitor pricing assumption", detail: c.dir === "up" ? "Confirm the size of the increase from Zentrik's own materials, then decide whether to build a renewal-window target list." : "Confirm what Zentrik changed before relying on the battlecard.", steps: ["Jason Miller verifies the change from a primary source", "Feed the verified figure into the 15 Dec pricing discussion"], owner: "Jason Miller", timeframe: "Before 15 Dec 2026", ifAct: "Pricing and outreach decisions rest on verified competitor data.", ifNot: "The battlecard keeps relying on unverified customer hearsay.", caveats: ["Coverage may not state the size or the tiers affected."] }),
  },
  {
    id: "zentrik-product", label: "Zentrik voice or product launch", category: "Competitors",
    require: [[/\bZentrik\b/i], [/\b(voice|phone|calls?|speech|IVR|telephony)\b/i]],
    severity: () => 66, decision: undefined, roleWeights: { vps: 1, vpp: 0.9, ceo: 0.7 }, strategicPriority: 1, projects: ["KAN-2"],
    areas: ["Project Voice", "Competitive positioning"], markets: ["North America"], direction: () => "negative",
    effects: (c) => [{ assumptionId: "A-08", effect: /\b(launch\w*|announce\w*|unveil\w*|beta|releas\w*|ships?|rolls? out)\b/i.test(c.text) ? "challenges" : "review", maxConfidence: "high", why: "The Zentrik battlecard says Zentrik has no voice product and is not expected to before the second half of 2027, which is why Voice is a differentiator in Q1 and Q2. Evidence of a Zentrik voice offering bears directly on that timing." }],
    implications: () => ["The Q1 and Q2 voice differentiation window may be shorter than assumed.", "The battlecard's source for the timing is hearsay, so verification matters."],
    oneLiner: () => "May shorten Voice's head-start over Zentrik.", why: () => "NexusFlow's Voice positioning against Zentrik assumes Zentrik has no voice product until H2 2027.",
    rec: () => ({ type: "reconsider", assumptionId: "A-08", title: "Verify Zentrik's voice timing", detail: "Establish what Zentrik announced and update the battlecard's competitor-roadmap assumption.", steps: ["Jason Miller confirms from Zentrik's own materials", "Arjun Mehta reviews Voice positioning if confirmed"], owner: "Jason Miller", timeframe: "This month", ifAct: "Sales messaging reflects the real voice landscape.", ifNot: "Sales may keep claiming a differentiator that has eroded.", caveats: ["Headline-level evidence only."] }),
  },
  {
    id: "suite-pricing", label: "AI support competitor pricing", category: "Competitors",
    require: [[/\b(Salesforce|Agentforce|Zendesk|Intercom|Freshworks|Sierra|Decagon|Orbitly)\b/i], [/\b(pric(e|es|ing)|per[- ]conversation|per[- ]resolution|outcome[- ]based)\b/i], [/\b(AI|agents?|support|service|conversation|resolution)\b/i]],
    severity: () => 52, decision: { date: "2026-12-15", label: "FY2027 pricing and packaging, 15 Dec 2026" }, roleWeights: { vps: 1, ceo: 0.6, cfo: 0.6, vpp: 0.5 }, strategicPriority: 1, projects: ["KAN-1"],
    areas: ["Pricing and packaging", "Competitive positioning"], markets: ["North America", "Europe"],
    direction: (c) => (c.dir === "down" ? "negative" : c.dir === "up" ? "positive" : "mixed"), requiresDirection: true,
    effects: (c) => [{ assumptionId: "A-10", effect: c.dir === "down" ? "pressures" : c.dir === "up" ? "supports" : "review", maxConfidence: "medium", why: "Outcome pricing wins when seat-based competitors cost more. A large suite vendor moving its per-conversation price changes the comparison; the units (per conversation versus NexusFlow's per resolved conversation) may not be like for like." }],
    implications: () => ["Per-conversation price comparisons will be made against NexusFlow's planned $0.90 per resolved conversation.", "Units may differ, so a like-for-like comparison is needed before reacting."],
    oneLiner: (c) => (c.dir === "down" ? "Narrows the price gap ahead of the 1 Feb pricing change." : "Changes the pricing context for NexusFlow's 1 Feb transition."),
    why: () => "NexusFlow moves new mid-market contracts to a platform fee plus $0.90 per resolved conversation from 1 February, and the pricing decision is due 15 December.",
    rec: () => ({ type: "investigate", assumptionId: "A-10", title: "Compare unit definitions before reacting", detail: "Establish whether the competitor's unit is comparable to a resolved conversation for a typical NexusFlow customer.", steps: ["Jason Miller builds a like-for-like comparison", "Add to the 15 Dec pricing pack"], owner: "Jason Miller", timeframe: "Before 15 Dec 2026", ifAct: "Pricing discussion uses comparable figures.", ifNot: "A headline number may drive an unnecessary price response.", caveats: ["Pricing terms are not in the headline."] }),
  },
  {
    id: "eu-ai-act", label: "EU AI Act development", category: "Regulation",
    require: [[/\bAI Act\b/i], [/\b(guidelines?|guidance|delay\w*|postpon\w*|omnibus|amend\w*|high-risk|obligations?|enforc\w+|standards?|code of practice|deadline)\b/i]],
    severity: () => 62, decision: { date: "2027-03-01", label: "EU go/no-go, 1 Mar 2027" }, roleWeights: { gc: 1, ceo: 0.8, vpp: 0.5, vps: 0.4, cto: 0.4 }, strategicPriority: 1, projects: ["KAN-7", "KAN-6"],
    areas: ["Project Global", "EU go/no-go", "Compliance documentation"], markets: ["Europe"], direction: () => "mixed",
    effects: (c) => {
      const guid = /\b(guidelines?|guidance|clarif\w+|published|publishes|code of practice)\b/i.test(c.text);
      const delay = /\b(delay\w*|postpon\w*|omnibus|pause\w*)\b/i.test(c.text);
      return [
        { assumptionId: "A-11", effect: guid ? "supports" : "review", maxConfidence: c.primary ? "high" : "medium", why: guid ? "The 1 March go/no-go assumes the Commission will have published guidance on how the AI Act applies to customer-service agents. Publication of AI Act guidance is relevant to that condition; whether it covers customer-service agents must be confirmed." : delay ? "A timing change to AI Act obligations may shift when the guidance the go/no-go depends on arrives." : "An AI Act development was reported that may bear on the guidance the EU go/no-go depends on." },
        { assumptionId: "A-12", effect: "review", maxConfidence: "medium", why: "General Counsel's classification (customer-service agents outside Annex III high-risk) should be re-checked against any new guidance or amendment." },
      ];
    },
    implications: () => ["The EU go/no-go may be affected; scope of any guidance for customer-service agents needs confirmation.", "Fine-tuning an open-weight model could change NexusFlow's role under the Act (flagged in the readiness assessment)."],
    oneLiner: () => "Bears on the guidance the EU go/no-go depends on.", why: () => "NexusFlow's 1 March EU go/no-go and its AI Act risk classification both depend on how the Act is applied to customer-service agents.",
    rec: () => ({ type: "investigate", assumptionId: "A-11", title: "Have Legal confirm scope against the EU go/no-go condition", detail: "Read the primary text and confirm whether it covers customer-service agents like Atlas and Voice.", steps: ["Sofia Brandt reads the primary publication", "Marc Dubois updates go/no-go criteria if the condition is met"], owner: "Sofia Brandt", timeframe: "Before the 1 Mar 2027 go/no-go", ifAct: "The go/no-go rests on confirmed regulatory scope.", ifNot: "The decision may default to a limited launch unnecessarily, or proceed on a misreading.", caveats: ["Not legal advice.", "Based on press coverage unless a regulator source is among the articles."] }),
  },
  {
    id: "bank-ai-reg", label: "Banking regulator guidance on AI or vendors", category: "Security & compliance",
    require: [[/\b(OCC|FDIC|Federal Reserve|CFPB|FFIEC|regulators?|Monetary Authority|\bMAS\b|PRA|EBA|\bRBI\b|Reserve Bank|supervisors?|Comptroller of the Currency|Federal Deposit Insurance|Consumer Financial Protection|Securities and Exchange Commission)\b/i], [/\b(AI|artificial intelligence|model risk|third[- ]party|vendors?|outsourc\w+)\b/i], [/\b(guidance|guidelines?|rules?|requirements?|framework|circular|directions?|expectations?|consultation)\b/i], [/\b(banks?|banking|financial institutions?|lenders|credit unions?)\b/i]],
    severity: () => 68, decision: { date: "2027-01-31", label: "SOC 2 Type II report, 31 Jan 2027" }, roleWeights: { gc: 1, ceo: 0.9, vps: 0.8, cto: 0.6, vpp: 0.6 }, strategicPriority: 1, projects: ["KAN-3", "KAN-6"],
    areas: ["Project Horizon", "Banking pipeline", "Project Trust"], markets: ["North America", "Europe", "India"], direction: () => "negative",
    effects: (c) => [
      { assumptionId: "A-14", effect: "pressures", maxConfidence: c.primary ? "high" : "medium", why: "Horizon treats banks requiring authorisations beyond SOC 2 (FedRAMP or equivalent) as an open question. Regulator guidance on AI vendor oversight is a first signal that bank procurement requirements may widen." },
      { assumptionId: "A-13", effect: "review", maxConfidence: "medium", why: "Horizon plans for the SOC 2 Type II report to unlock Q1 bank contracts. New expectations for AI vendors may mean SOC 2 alone is not sufficient." },
      { assumptionId: "A-15", effect: "informs", maxConfidence: "low", why: "Evaluation evidence is commonly part of AI vendor diligence, which relates to Trust's bank-facing release bar." },
    ],
    implications: () => ["Security reviews that already take months may add AI-governance questions.", "Trust Console and audit-log export may become procurement requirements rather than differentiators."],
    oneLiner: () => "May require more than SOC 2 for bank deals.", why: () => "Banks are NexusFlow's main growth target, and Horizon's plan assumes SOC 2 Type II is enough to clear Q1 bank procurement.",
    rec: () => ({ type: "investigate", assumptionId: "A-14", title: "Map the new expectations to Horizon's scope", detail: "Compare the guidance with the SOC 2 and ISO roadmap and the open FedRAMP question.", steps: ["Sofia Brandt retrieves the primary text", "Elena Petrova maps attestations to the roadmap", "Laura Chen reviews Horizon scope"], owner: "Sofia Brandt", timeframe: "Before the 31 Jan 2027 SOC 2 milestone", ifAct: "Horizon scope reflects what banks will actually ask.", ifNot: "Q1 bank deals may stall on requirements the plan did not anticipate.", caveats: ["Northstar has not read the guidance itself, only the coverage."] }),
  },
  {
    id: "fx-inr", label: "INR/USD movement", category: "Macro & currency",
    require: [[/\b(rupee|INR|USD\/INR)\b/i], [/\b(strengthen\w*|weaken\w*|appreciat\w+|depreciat\w+|gains?|gained|falls?|fell|slump\w*|record|surge\w*|rall\w+|slide\w*|hits?|lifetime)\b/i]],
    severity: () => 44, decision: { date: "2026-12-10", label: "FY2027 budget and hedge programme, 10 Dec 2026" }, roleWeights: { cfo: 1, ceo: 0.4, coo: 0.4 }, strategicPriority: 2, projects: ["KAN-5"],
    areas: ["Cost base", "FY2027 budget and hedge programme", "Gross margin"], markets: ["India"],
    direction: (c) => (/\b(strengthen\w*|appreciat\w+|gains?|gained|rall\w+)\b/i.test(c.text) ? "negative" : /\b(weaken\w*|depreciat\w+|falls?|fell|slump\w*|slide\w*)\b/i.test(c.text) ? "positive" : "mixed"),
    groundedExposure: (c) => /\b(strengthen\w*|appreciat\w+|gains?|gained|rall\w+)\b/i.test(c.text),
    effects: (c) => [{ assumptionId: "A-16", effect: /\b(strengthen\w*|appreciat\w+|gains?|gained|rall\w+)\b/i.test(c.text) ? "pressures" : "informs", maxConfidence: "low", why: "NexusFlow's engineering and support cost base (about INR 88 crore a year) is in rupees while about 91% of revenue is in US dollars, so a stronger rupee raises the dollar cost of that base. The FY2027 budget assumption on the rate is inferred, not stated by its owner, and hedge cover is not visible to Northstar." }],
    implications: () => ["Direction of exposure follows from the cost base and revenue mix; the size depends on hedge cover and the INR-denominated share, neither of which Northstar can see.", "The 10 December budget and hedge decision is the natural place to reflect this."],
    oneLiner: (c) => (c.dir === "up" || /\b(strengthen\w*|appreciat\w+)\b/i.test(c.text) ? "A stronger rupee raises the dollar cost of the INR cost base." : "Rupee movement relevant to the FY2027 budget."),
    why: () => "NexusFlow's cost base is in rupees against mostly US dollar revenue, and the FY2027 budget and hedge programme go to the board on 10 December.",
    rec: () => ({ type: "investigate", assumptionId: "A-16", title: "Confirm FX assumptions in the FY2027 budget", detail: "Confirm the budget rate, current hedge cover and the INR-denominated share of the cost base before board approval.", steps: ["Meera Kulkarni confirms rate and hedge cover", "Run a sensitivity on the INR cost base"], owner: "Meera Kulkarni", timeframe: "Before the 10 Dec 2026 board", ifAct: "The board sees the FX sensitivity before approving the hedge programme.", ifNot: "The budget may assume a rate that has already moved.", caveats: ["No dollar impact is estimated: inputs are missing."] }),
  },
  {
    id: "open-weight", label: "Open-weight model release", category: "AI & models",
    require: [[/(open[- ]weights?|open[- ]source (models?|LLMs?)|\bLlama\b|\bQwen\b|DeepSeek|Mistral)/i], [/\b(releas\w+|launch\w*|unveil\w*|debut\w*|beats?|matches|outperform\w*|benchmarks?|new model)\b/i]],
    severity: () => 50, decision: { date: "2027-01-15", label: "CostDown build gate, 15 Jan 2027" }, roleWeights: { cto: 1, vpp: 0.7, cfo: 0.3, ceo: 0.3 }, strategicPriority: 4, projects: ["KAN-5", "KAN-6"],
    areas: ["Project CostDown", "Proprietary AI capabilities"], markets: ["North America", "Europe", "India"], direction: () => "positive",
    effects: () => [{ assumptionId: "A-05", effect: "informs", maxConfidence: "low", why: "CostDown's go signal is an open-weight model within 3 points of NexusFlow's frontier model on the Atlas eval. A new open-weight release is a candidate for that evaluation, but public benchmarks are not NexusFlow's eval." }],
    implications: () => ["Candidate for Trust's per-model eval run.", "Vendor-reported benchmarks are not a substitute for the Atlas eval."],
    oneLiner: () => "A new candidate for CostDown's open-weight evaluation.", why: () => "CostDown's go signal depends on open-weight model quality on NexusFlow's own eval.",
    rec: () => ({ type: "investigate", assumptionId: "A-05", title: "Queue an Atlas-eval run on the new model", detail: "Ask Trust to evaluate it on the full intent set.", steps: ["Ananya Rao schedules an eval run"], owner: "Ananya Rao", timeframe: "Within 5 working days of the request", ifAct: "CostDown has current evidence for its go signal.", ifNot: "The gate may be decided without the newest candidates.", caveats: ["Public benchmark claims are unverified."] }),
  },
  {
    id: "inference-hw", label: "Inference hardware or GPU capacity", category: "Cloud & infrastructure",
    require: [[/\b(GPUs?|H100|H200|B200|GB200|Trainium\d?|Inferentia\d?|TPUs?|inference (chips?|accelerators?|hardware)|AI accelerators?)\b/i], [/\b(pric\w+|cheaper|availab\w+|launch\w*|regions?|capacity|shortage|cuts?|general availability)\b/i]],
    severity: () => 40, decision: undefined, roleWeights: { cto: 1, cfo: 0.3 }, strategicPriority: 4, projects: ["KAN-5"], areas: ["Project CostDown"], markets: ["North America", "India"], direction: () => "neutral",
    effects: () => [{ assumptionId: "A-07", effect: "informs", maxConfidence: "low", why: "CostDown's hardware plan assumes reserved H100 capacity at no more than $4.10 per GPU-hour. Changes in GPU price or availability are inputs to that plan." }],
    implications: () => ["Possible input to RFC-012's hardware comparison.", "Availability and price for NexusFlow's account are unknown."],
    oneLiner: () => "Possible input to CostDown's hardware plan.", why: () => "CostDown's serving-layer economics depend on GPU price and availability.",
    rec: () => ({ type: "monitor", assumptionId: "A-07", title: "Note for the RFC-012 hardware comparison", detail: "Track whether the change affects reserved capacity pricing in the regions NexusFlow needs.", steps: ["Karthik Iyer adds it to the RFC-012 comparison if relevant"], owner: "Karthik Iyer", timeframe: "Before the CostDown gate", ifAct: "Hardware assumptions stay current.", ifNot: "A cheaper option may be missed.", caveats: ["No NexusFlow-specific pricing is public."] }),
  },
  {
    id: "agent-evals", label: "Agent evaluation research or tooling", category: "Research",
    require: [[/(hallucination|LLM-as-judge|\bevals?\b|evaluation|benchmark)/i], [/\b(agents?|LLMs?|chatbots?|customer (service|support))\b/i], [/\b(new|method|launch\w*|releas\w+|paper|framework|tool|study|researchers?)\b/i]],
    severity: () => 34, roleWeights: { vpp: 1, cto: 0.8, ceo: 0.2 }, projects: ["KAN-6"], areas: ["Project Trust"], markets: ["North America", "Europe"], direction: () => "positive",
    effects: () => [{ assumptionId: "A-15", effect: "informs", maxConfidence: "low", why: "Trust's bank release bar is hallucination below 1.5% on a domain eval set. New evaluation methods may help hold that bar at lower cost; their validity on NexusFlow data is untested." }],
    implications: () => ["Possible improvement to Trust's evaluation approach.", "Research claims are untested on NexusFlow data."],
    oneLiner: () => "May improve how Trust evaluates agent accuracy.", why: () => "Project Trust's release bar depends on cost-effective evaluation of agent accuracy.", rec: undefined,
  },
  {
    id: "voice-vendors", label: "Voice vendor change", category: "AI & models",
    require: [[/\b(ElevenLabs|Deepgram)\b/i], [/\b(pric\w+|launch\w*|acquir\w+|latency|models?|raises?|funding|outage)\b/i]],
    severity: () => 44, decision: { date: "2027-01-31", label: "Deepgram renewal term, 31 Jan 2027" }, roleWeights: { vpp: 1, cto: 0.7, coo: 0.5 }, projects: ["KAN-2"], areas: ["Project Voice", "Vendor management"], markets: ["North America", "Europe"], direction: () => "neutral", forceDirect: false,
    effects: () => [{ assumptionId: "A-17", effect: "informs", maxConfidence: "low", why: "ElevenLabs and Deepgram are NexusFlow's voice vendors. Changes in their pricing, models or ownership bear on Voice's economics and the Deepgram renewal." }],
    implications: () => ["Possible effect on Voice quality or margin.", "Check whether the change applies to NexusFlow's contract."],
    oneLiner: () => "A voice vendor NexusFlow relies on has changed.", why: () => "Voice depends on these vendors, and the Deepgram renewal is due 31 January.",
    rec: () => ({ type: "monitor", assumptionId: "A-17", title: "Check applicability to NexusFlow's contract", detail: "Confirm whether the change applies to the Voice contract.", steps: ["Ravi Shankar checks with the vendor contact"], owner: "Ravi Shankar", timeframe: "Before the Deepgram renewal", ifAct: "Renewal terms reflect current vendor offers.", ifNot: "A better term may be missed.", caveats: [] }),
  },
  {
    id: "vendor-incident", label: "Dependency outage or breach", category: "Cloud & infrastructure",
    require: [[/\b(OpenAI|Anthropic|AWS|Amazon Web Services|Azure|Google Cloud|Pinecone|Deepgram|ElevenLabs)\b/i], [/\b(outage|downtime|incident|breach|disruption|disrupted|hacked|data leak)\b/i]],
    severity: () => 62, roleWeights: { cto: 1, coo: 0.8, gc: 0.6, ceo: 0.5 }, projects: ["KAN-1"], areas: ["Reliability", "Vendor dependencies"], markets: ["North America", "Europe", "India"], direction: () => "negative", forceDirect: true,
    effects: () => [], implications: () => ["Atlas depends on this vendor; check whether NexusFlow tenants were affected and whether failover worked.", "No assumption is directly contradicted."],
    oneLiner: () => "A vendor Atlas depends on reported an incident.", why: () => "NexusFlow depends on this vendor, so an incident may affect service delivery or security obligations.",
    rec: () => ({ type: "monitor", title: "Check tenant impact and failover", detail: "Confirm whether NexusFlow traffic was affected and whether failover behaved as designed.", steps: ["Daniel Okafor checks incident impact with engineering"], owner: "Daniel Okafor", timeframe: "Today", ifAct: "Customer impact is understood before customers ask.", ifNot: "A real incident could go unexamined.", caveats: ["Coverage may not confirm NexusFlow was affected."] }),
  },
  {
    id: "vendor-corporate", label: "Dependency vendor corporate event", category: "Markets",
    require: [[/\b(OpenAI|Anthropic|Deepgram|ElevenLabs|Pinecone|Sutra BPO|Amazon Web Services)\b/i], [/\b(IPO|acquir\w+|acquisition|merg\w+|lawsuit|sues?|sued|raises?|funding|layoffs?|shuts? down|bankrupt\w*|steps down|resigns?|valuation)\b/i]],
    severity: () => 48, roleWeights: { ceo: 0.7, cto: 0.8, cfo: 0.5, coo: 0.3 }, projects: ["KAN-1"], areas: ["Vendor dependencies"], markets: ["North America"], direction: () => "neutral",
    effects: () => [], implications: () => ["NexusFlow depends on this vendor (primary or failover LLM provider, voice or vector vendor). A change in its ownership, funding or leadership can affect pricing, roadmap or continuity over time.", "No specific assumption is clearly contradicted."],
    oneLiner: () => "A vendor NexusFlow depends on had a major corporate event.", why: () => "NexusFlow relies on this vendor, so a major corporate event may affect pricing, roadmap or continuity. No specific assumption is clearly affected.",
    rec: () => ({ type: "monitor", title: "Monitor vendor developments", detail: "No action is warranted yet; watch for pricing, terms or roadmap changes that follow.", steps: [], owner: "Daniel Okafor", timeframe: "Ongoing", ifAct: "Vendor risk stays visible to leadership.", ifNot: "Little is lost today.", caveats: ["No assumption is clearly connected."] }),
  },
  {
    id: "competitor-material", label: "Competitor or vendor corporate event", category: "Competitors",
    require: [[/\b(Zentrik|Orbitly|Agentforce|Zendesk|Intercom|Pinecone|Sutra BPO)\b/i], [/\b(acquir\w+|acquisition|merg\w+|raises?|funding|layoffs?|shuts? down|bankrupt\w*|partnership|launch\w*)\b/i]],
    severity: () => 42, roleWeights: { ceo: 0.8, vps: 0.8, vpp: 0.5 }, projects: [], areas: ["Competitive positioning"], markets: ["North America"], direction: () => "neutral",
    effects: () => [], implications: () => ["A named competitor or vendor changed; no specific NexusFlow assumption is clearly affected."],
    oneLiner: () => "A named competitor or vendor made a corporate move.", why: () => "NexusFlow tracks this company as a competitor or dependency. No specific assumption is clearly affected.",
    rec: () => ({ type: "monitor", title: "Monitor", detail: "No action is warranted yet; watch for follow-on developments.", steps: [], owner: "Jason Miller", timeframe: "Ongoing", ifAct: "Competitive awareness stays current.", ifNot: "Little is lost today.", caveats: ["No assumption is clearly connected."] }),
  },
  {
    id: "security-cert", label: "Security certification expectations", category: "Security & compliance",
    require: [[/\b(SOC 2|ISO 27001|ISO 42001|FedRAMP)\b/i], [/\b(require\w*|mandat\w+|expect\w*|standards?|new|changes?|enforc\w+)\b/i]],
    severity: () => 44, decision: { date: "2027-01-31", label: "SOC 2 Type II report, 31 Jan 2027" }, roleWeights: { gc: 1, ceo: 0.5, vps: 0.5 }, projects: ["KAN-3"], areas: ["Project Horizon"], markets: ["North America", "Europe"], direction: () => "neutral",
    effects: () => [{ assumptionId: "A-13", effect: "review", maxConfidence: "low", why: "Horizon's plan depends on SOC 2 Type II and ISO 27001 timing and sufficiency; a change in certification expectations is relevant to that plan." }],
    implications: () => ["Check whether certification scope or timing is affected."], oneLiner: () => "Certification expectations may affect Horizon.", why: () => "Horizon's enterprise plan is built around SOC 2 Type II and ISO 27001.", rec: undefined,
  },
];

/** Explore: role-oriented industry interest with no required company connection. Curated: needs a primary source or two publishers. */
export interface ExploreRule { tags: string[]; category: Category; roles: Partial<Record<RoleId, number>>; label: string }
export const EXPLORE_RULES: ExploreRule[] = [
  { tags: ["ai", "regulation"], category: "Regulation", roles: { gc: 1, ceo: 0.5, vpp: 0.3 }, label: "AI regulation" },
  { tags: ["ai", "saas-cx"], category: "Tools & productivity", roles: { vpp: 0.9, vps: 0.6, cto: 0.5 }, label: "AI in customer support and SaaS" },
  { tags: ["ai", "banking"], category: "Markets", roles: { ceo: 0.6, vps: 0.7, gc: 0.4 }, label: "AI in banking" },
  { tags: ["ai", "cloud"], category: "Cloud & infrastructure", roles: { cto: 1, cfo: 0.3 }, label: "AI infrastructure" },
  { tags: ["security"], category: "Security & compliance", roles: { gc: 0.7, cto: 0.8, coo: 0.4 }, label: "Security" },
  { tags: ["markets-macro", "banking"], category: "Macro & currency", roles: { cfo: 1, ceo: 0.4 }, label: "Financial markets" },
  { tags: ["ai"], category: "AI & models", roles: { cto: 0.8, vpp: 0.8, ceo: 0.3 }, label: "AI developments" },
];
