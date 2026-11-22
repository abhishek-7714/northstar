import type { EventAnalysis } from "../types";

/**
 * SEEDED AI-INTERPRETATION LAYER (illustrative).
 * In production this is produced by an LLM provider behind `AnalysisProvider`. For a deterministic demo it is authored here.
 * Everything in these records is an AI interpretation or recommendation, never an established fact. Facts live in articles;
 * internal context lives in the assumption passages read from Confluence.
 */
export const ANALYSES: EventAnalysis[] = [
  {
    key: "llm-pricing",
    category: "AI & models",
    headline: "OpenAI cuts flagship API prices by 55%, undercutting CostDown's payback case",
    whatHappened:
      "OpenAI announced that flagship-model input pricing falls from $2.50 to $1.10 per million tokens and output from $10 to $4.40, effective 1 December. AWS Bedrock said it will pass the lower prices through.",
    whyItMatters:
      "NexusFlow's 2026 cost model (ADR-003) assumed OpenAI's price would hold all year, and the CostDown build gate on 15 January only proceeds if tier-1 API inference is still above $2 per million tokens. The CostDown PRD names a provider cut of 50% or more as the biggest risk to the case. This announcement is a cut of that size.",
    implications: [
      "If the cut passes through proportionally to NexusFlow's blended $3.10 baseline, effective price would land near $1.40, below the $2 gate. This is arithmetic on stated figures, not a finding: NexusFlow's real model mix and enterprise agreement determine the actual number.",
      "The in-house serving layer's payback (modelled at about $1.05 per million tokens at 70% GPU utilisation) narrows against a cheaper API.",
      "Gross margin plan (71% FY2027) may gain headroom without new infrastructure, but this has not been modelled.",
    ],
    affectedAreas: ["Project CostDown", "Atlas unit economics", "FY2027 gross margin", "Vendor strategy"],
    affectedMarkets: ["North America", "Europe", "India"],
    materiality: 92, impact: "critical", urgencyDays: 54, decision: "CostDown build gate, 15 Jan 2027",
    roleWeights: { cto: 1, cfo: 1, ceo: 0.85, vpp: 0.5, coo: 0.3 }, strategicPriority: 2,
    effects: [
      { assumptionId: "A-04", effect: "challenges", rationale: "A provider has announced a cut of more than half, which is the exact condition the PRD flags as the biggest risk.", confidence: "high" },
      { assumptionId: "A-01", effect: "challenges", rationale: "The ADR's cost model assumed the OpenAI price would not change in 2026; this announcement changes it from 1 December.", confidence: "high" },
      { assumptionId: "A-02", effect: "pressures", rationale: "The build gate depends on API price staying above $2/M tokens on 15 Jan. A proportional pass-through would put tier-1 near $1.40.", confidence: "medium" },
      { assumptionId: "A-03", effect: "pressures", rationale: "The $3.10 blended baseline underpins every savings figure; it will need re-basing after 1 December.", confidence: "medium" },
    ],
    projects: ["KAN-5", "KAN-1"], confidence: "high", evidenceQuality: "strong",
    evidenceNote: "Primary source (OpenAI) plus AWS confirmation and independent coverage. Impact on NexusFlow's blended price is an estimate pending actual pricing tier.",
    interpretationCaveat: "NexusFlow's blended $3.10 may include other models and negotiated discounts; the effective reduction could be smaller.",
    recommendations: [
      {
        type: "reconsider", assumptionId: "A-02", proposesUpdate: true,
        title: "Re-baseline the CostDown gate before 15 January",
        detail: "Ask Finance to re-run the CostDown business case on post-1 December pricing, and confirm whether the $2 gate still discriminates between build and buy.",
        steps: ["Karthik Iyer and Rohan Gupta re-run payback on $1.10/$4.40 pricing", "Confirm NexusFlow's real blended price after the cut", "Decide at the gate with updated numbers, as the PRD intends"],
        ownerHint: "Karthik Iyer",
        proposedText: "we go ahead with the serving layer on 15 January only if API inference for our tier-1 traffic is still above $2 per million tokens that morning, measured on post-1 December 2026 pricing; below that the payback runs past our 18-month hurdle and we keep buying. [Northstar proposal: re-run payback on revised OpenAI pricing before the gate.]",
      },
      {
        type: "reconsider", assumptionId: "A-01", proposesUpdate: true,
        title: "Revisit ADR-003 cost assumption",
        detail: "ADR-003 said to revisit at the end of 2026. The pricing change brings the review forward.",
        steps: ["Daniel Okafor confirms the new price assumption for the 2027 cost model", "Check Anthropic and Google responses for failover economics"],
        ownerHint: "Daniel Okafor",
        proposedText: "The 2027 cost model will be rebuilt on OpenAI pricing effective 1 December 2026 ($1.10 input and $4.40 output per million tokens); the 2026 assumption of $2.50 and $10 no longer holds.",
      },
    ],
    qa: [
      { q: "Does this make CostDown pointless?", a: "Not necessarily. It weakens the payback case for the in-house serving layer but does not remove it: routing and caching savings still apply, and open-weight serving offers vendor independence. The decision on 15 January should be made on re-run numbers.", keywords: ["costdown", "pointless", "worth", "build", "serving"] },
      { q: "How much will our blended price fall?", a: "Northstar cannot determine this from public information. A proportional 55% cut on the $3.10 blended baseline would imply about $1.40, but NexusFlow's model mix and contract terms are not visible to it. Finance and Infrastructure should confirm.", keywords: ["blended", "price", "fall", "how much", "saving", "margin"] },
      { q: "Who needs to act?", a: "Karthik Iyer owns CostDown and the gate assumptions; Daniel Okafor owns the ADR; Meera Kulkarni and Rohan Gupta own the business case. Both owners have been notified in the Notifications view.", keywords: ["who", "owner", "act", "notify"] },
    ],
    related: ["open-weight", "inference-hw", "competitor-pricing"],
  },
  {
    key: "zentrik-pricing",
    category: "Competitors",
    headline: "Zentrik confirms ~12% list price rise for 2027 renewals, validating internal sales intel",
    whatHappened:
      "Zentrik's public pricing page and a trade-press report indicate per-seat list prices for its mid-market tiers rise about 12% from 1 January 2027. Banking and credit-union buyers say they will reopen vendor comparisons.",
    whyItMatters:
      "The Zentrik battlecard records a 12% increase from two customers in October but marks it as unverified intel and says that if it lands, Zentrik's mid-market banking accounts are the best target list of the year. Zentrik appeared in 9 of 14 banking deals in 2026. Banking is NexusFlow's main growth target, and the FY2027 pricing and packaging decision is due 15 December.",
    implications: [
      "The intel is now corroborated by a primary source (Zentrik's pricing page) and independent press; it can move from rumour to input for the 15 December pricing decision.",
      "A window opens for January renewals; credit unions may be price-sensitive but are also where NexusFlow loses on single-vendor preference.",
      "Seat-based pricing is getting more expensive just as NexusFlow moves mid-market to a platform fee plus $0.90 per resolved conversation from 1 February.",
    ],
    affectedAreas: ["Banking pipeline", "1 Feb 2027 pricing transition", "Competitive positioning"],
    affectedMarkets: ["North America"],
    materiality: 78, impact: "high", urgencyDays: 23, decision: "FY2027 pricing and packaging, 15 Dec 2026",
    roleWeights: { vps: 1, ceo: 0.8, cfo: 0.6, vpp: 0.3 }, strategicPriority: 1,
    effects: [
      { assumptionId: "A-09", effect: "supports", rationale: "A primary source and independent press now corroborate the unverified customer-reported increase.", confidence: "high" },
      { assumptionId: "A-10", effect: "supports", rationale: "Higher seat prices strengthen the seat-reduction argument for outcome pricing.", confidence: "medium" },
    ],
    projects: ["KAN-1"], confidence: "high", evidenceQuality: "strong",
    evidenceNote: "Primary source (competitor pricing page diff) corroborated by trade press. Exact percentage by tier not confirmed.",
    recommendations: [
      {
        type: "explore-opportunity", assumptionId: "A-09", proposesUpdate: true,
        title: "Build a Zentrik-renewal target list for banking",
        detail: "Turn the corroborated increase into a January campaign aimed at mid-market banking accounts.",
        steps: ["Jason Miller lists banks and credit unions likely on Zentrik renewals", "Align messaging with the seat-reduction math", "Feed into the 15 Dec pricing decision as a verified competitor input"],
        ownerHint: "Jason Miller",
        proposedText: "Zentrik's January 2027 renewal quotes carry a list price increase of about 12%, corroborated on 21 Nov 2026 by Zentrik's public pricing page and trade press (previously reported by two customers in October).",
      },
    ],
    qa: [
      { q: "Is the 12% figure verified?", a: "Partly. Zentrik's own pricing page diff and trade press report an increase of roughly that size. Northstar has not confirmed the exact percentage for each tier.", keywords: ["verified", "12", "confirmed", "true"] },
      { q: "Does this change our pricing?", a: "It is an input to the 15 December pricing and packaging decision. Northstar does not recommend changing NexusFlow's price on this basis alone.", keywords: ["pricing", "change", "our price", "decision"] },
    ],
    related: ["competitor-pricing"],
  },
  {
    key: "eu-ai-act-guidance",
    category: "Regulation",
    headline: "Commission guidance: customer-service AI agents are not high-risk under the AI Act",
    whatHappened:
      "The European Commission published guidelines saying AI systems that answer customer queries and hand off to humans are not high-risk under Annex III unless used for creditworthiness or access to essential services.",
    whyItMatters:
      "The 1 March EU go/no-go is conditioned on this guidance existing; without it the default is a limited design-partner launch. The guidance also matches the General Counsel's own classification reading, and the readiness assessment says confirmation would let NexusFlow launch ahead of US competitors still waiting.",
    implications: [
      "A key precondition for the EU go/no-go appears to be met three months early.",
      "Credit and insurance use cases stay restricted, consistent with NexusFlow's plan to prohibit them contractually for EU tenants.",
      "Fine-tuning an open-weight model (CostDown) may still change NexusFlow's role under the Act, which the readiness assessment flags for separate review.",
    ],
    affectedAreas: ["Project Global", "EU go/no-go", "Compliance documentation"],
    affectedMarkets: ["Europe"],
    materiality: 74, impact: "high", urgencyDays: 99, decision: "EU go/no-go, 1 Mar 2027",
    roleWeights: { gc: 1, ceo: 0.85, vpp: 0.5, vps: 0.5, cto: 0.35 }, strategicPriority: 1,
    effects: [
      { assumptionId: "A-11", effect: "supports", rationale: "The guidance the decision waits on has been published, removing the main condition for a limited launch default.", confidence: "high" },
      { assumptionId: "A-12", effect: "supports", rationale: "The Commission's reading matches the General Counsel's classification.", confidence: "high" },
    ],
    projects: ["KAN-7", "KAN-6"], confidence: "high", evidenceQuality: "strong",
    evidenceNote: "Regulator primary source plus financial press. NexusFlow's legal team must confirm the guidance covers Voice and its fine-tuning scenarios.",
    interpretationCaveat: "Northstar is not legal advice; General Counsel review is required.",
    recommendations: [
      {
        type: "improve", assumptionId: "A-11", proposesUpdate: true,
        title: "Update the EU go/no-go decision note and brief design partners",
        detail: "Record that the guidance precondition is met and ask Legal to confirm scope, then consider moving the launch plan from limited to full.",
        steps: ["Sofia Brandt confirms the guidance covers Atlas and Voice", "Marc Dubois updates the go/no-go criteria", "Share the clarification with EU design partners"],
        ownerHint: "Sofia Brandt",
        proposedText: "the decision on 1 March assumes the Commission has published its guidance on how the AI Act applies to customer service agents by then. Update 22 Nov 2026: the Commission published such guidelines on 21 Nov 2026; Legal to confirm scope before the default shifts from a limited launch.",
      },
    ],
    qa: [
      { q: "Does this cover Voice?", a: "The coverage reported describes customer-service AI systems generally. Whether Voice is explicitly covered should be confirmed by Legal against the guidance text.", keywords: ["voice", "cover", "scope"] },
      { q: "Does this affect CostDown fine-tuning?", a: "Not directly. The readiness assessment already says fine-tuning may change NexusFlow's role and needs a separate review before any EU tenant is routed to an in-house model.", keywords: ["costdown", "fine-tuning", "open-weight", "role"] },
    ],
    related: ["us-bank-ai-vendor-reg", "mas-ai-guidelines"],
  },
  {
    key: "us-bank-ai-vendor-reg",
    category: "Security & compliance",
    headline: "US banking agencies signal SOC 2 Type II plus AI-specific attestations for AI vendors",
    whatHappened:
      "US federal banking agencies issued guidance on third-party AI vendor risk. Coverage says regulated institutions should expect AI providers to evidence independent security attestations and AI-specific controls before onboarding.",
    whyItMatters:
      "Project Horizon's plan is that the SOC 2 Type II report arrives by 31 January and unlocks Q1 enterprise contracts, with 12 banks in the active pipeline. It treats FedRAMP-equivalent requirements as open and out of scope. New AI-specific control expectations may lengthen security reviews that already take 3.1 of 7.4 months.",
    implications: [
      "SOC 2 Type II alone may no longer clear bank procurement; AI governance, evaluation evidence and audit logs may be requested.",
      "Trust Console and audit-log export could turn from enterprise features into procurement requirements.",
      "Low article count: two reports. Impact is high despite thin coverage.",
    ],
    affectedAreas: ["Project Horizon", "Banking pipeline", "Project Trust"],
    affectedMarkets: ["North America"],
    materiality: 80, impact: "high", urgencyDays: 70, decision: "SOC 2 Type II report, 31 Jan 2027",
    roleWeights: { gc: 1, ceo: 0.9, vps: 0.8, cto: 0.6, vpp: 0.6 }, strategicPriority: 1,
    effects: [
      { assumptionId: "A-14", effect: "pressures", rationale: "The guidance is a first signal that US banks will ask for authorisations beyond SOC 2, which the PRD lists as an open question.", confidence: "medium" },
      { assumptionId: "A-13", effect: "pressures", rationale: "SOC 2 timing is still on track, but its sufficiency for Q1 bank contracts is now uncertain.", confidence: "medium" },
      { assumptionId: "A-15", effect: "informs", rationale: "Evaluation evidence is explicitly in scope, which reinforces Trust's bank-facing role.", confidence: "low" },
    ],
    projects: ["KAN-3", "KAN-6"], confidence: "medium", evidenceQuality: "moderate",
    evidenceNote: "Two secondary sources; the guidance text itself has not been ingested. Corroboration pending.",
    interpretationCaveat: "Northstar has not read the guidance. Implications are inferred from press summaries.",
    recommendations: [
      {
        type: "investigate", assumptionId: "A-14", proposesUpdate: false,
        title: "Have Legal and Security read the guidance and map it to Horizon",
        detail: "Compare the guidance with the SOC 2 and ISO roadmap and the open FedRAMP question.",
        steps: ["Sofia Brandt retrieves the primary guidance text", "Elena Petrova maps required attestations to the certification roadmap", "Laura Chen reviews Horizon scope and bank questionnaires"],
        ownerHint: "Sofia Brandt",
      },
    ],
    qa: [
      { q: "Does this make FedRAMP necessary?", a: "No evidence of that in the coverage. It does suggest more than SOC 2 may be requested. Treat FedRAMP as still open until Legal reads the guidance.", keywords: ["fedramp", "necessary", "require"] },
    ],
    related: ["mas-ai-guidelines", "eu-ai-act-guidance"],
  },
  {
    key: "competitor-pricing",
    category: "Competitors",
    headline: "Salesforce cuts Agentforce service price to $1.25 per conversation",
    whatHappened:
      "Salesforce announced a $1.25 per-conversation price for new Agentforce service deployments from January, with bundled evaluation tooling. Seven outlets covered it.",
    whyItMatters:
      "NexusFlow moves new mid-market contracts to a platform fee plus $0.90 per resolved conversation on 1 February. A large suite competitor at $1.25 per conversation narrows the price gap, though it is a different unit (conversation rather than resolved conversation) and mid-market banking is not Salesforce's main overlap.",
    implications: [
      "Per-conversation pricing appears to be converging; NexusFlow's unit price remains lower but comparisons will be made.",
      "Bundled evaluation tooling overlaps with Trust Console as a differentiator.",
      "High coverage, moderate impact: seven articles do not make it a critical event.",
    ],
    affectedAreas: ["Pricing and packaging", "Competitive positioning", "Project Trust"],
    affectedMarkets: ["North America", "Europe"],
    materiality: 56, impact: "medium", urgencyDays: 23, decision: "FY2027 pricing and packaging, 15 Dec 2026",
    roleWeights: { vps: 1, ceo: 0.6, cfo: 0.6, vpp: 0.5 }, strategicPriority: 1,
    effects: [
      { assumptionId: "A-10", effect: "pressures", rationale: "The outcome-pricing advantage is smaller if a suite vendor prices near NexusFlow's unit rate.", confidence: "medium" },
    ],
    projects: ["KAN-1"], confidence: "medium", evidenceQuality: "moderate",
    evidenceNote: "Widely reported, but the original Salesforce announcement was not among the ingested sources; all coverage is secondary.",
    recommendations: [
      {
        type: "investigate", assumptionId: "A-10", proposesUpdate: false,
        title: "Compare unit definitions before reacting",
        detail: "Establish whether $1.25 per conversation is comparable to $0.90 per resolved conversation for a typical NexusFlow customer.",
        steps: ["Jason Miller builds a like-for-like comparison", "Add to the 15 Dec pricing discussion pack"],
        ownerHint: "Jason Miller",
      },
    ],
    qa: [
      { q: "Is $1.25 higher than our price?", a: "The headline number is, but the units differ: Salesforce prices per conversation, NexusFlow per resolved conversation, plus a platform fee. A like-for-like comparison is needed.", keywords: ["higher", "compare", "price", "$0.90", "unit"] },
    ],
    related: ["zentrik-pricing"],
  },
  {
    key: "fx-inr",
    category: "Macro & currency",
    headline: "Rupee strengthens about 2.1% in a week, raising USD cost of NexusFlow's INR cost base",
    whatHappened:
      "The RBI reference rate moved from about 83.7 to 81.9 rupees per US dollar over five sessions. Analysts attribute it to portfolio inflows and softer US yields and disagree on whether it persists.",
    whyItMatters:
      "NexusFlow's engineering and support cost base (about INR 88 crore per year, mostly Bangalore and Pune) is in rupees, while 91% of revenue is in USD. A stronger rupee raises the dollar cost of that base. The board is due to approve the FY2027 budget and hedge programme on 10 December.",
    implications: [
      "As a mechanical illustration only: a 2.1% appreciation on INR 88 crore is roughly INR 1.8 crore of additional annual cost in rupee terms; the dollar effect depends on hedging, timing and what share of the base is actually INR-denominated. Do not treat as a forecast.",
      "The hedge programme decision on 10 December is the natural place to reflect this.",
      "Low confidence: one week of movement, unknown hedge cover.",
    ],
    affectedAreas: ["Cost base", "FY2027 budget and hedge programme", "Gross margin"],
    affectedMarkets: ["India"],
    materiality: 52, impact: "medium", urgencyDays: 18, decision: "FY2027 budget and hedge programme, 10 Dec 2026",
    roleWeights: { cfo: 1, ceo: 0.45, coo: 0.4 }, strategicPriority: 2,
    effects: [
      { assumptionId: "A-16", effect: "pressures", rationale: "If the budget assumes a stable rate, a persistent rupee gain would raise USD costs. The assumption is inferred and has not been confirmed by its owner.", confidence: "low" },
    ],
    projects: ["KAN-5"], confidence: "low", evidenceQuality: "moderate",
    evidenceNote: "Regulator reference rate (primary) plus two news sources. Exposure analysis lacks hedge position and INR share inputs.",
    interpretationCaveat: "NexusFlow's hedge cover and exact INR-denominated share are not available to Northstar. Treat figures as illustrative arithmetic.",
    recommendations: [
      {
        type: "investigate", assumptionId: "A-16", proposesUpdate: false,
        title: "Ask Finance to confirm FX assumptions in the FY2027 budget",
        detail: "Confirm the budget rate, current hedge cover and the share of the cost base that is INR-denominated before the 10 December board approval.",
        steps: ["Meera Kulkarni confirms budget rate and hedge cover", "Run a sensitivity of ±2–5% on the INR cost base", "Include the result in the board pack"],
        ownerHint: "Meera Kulkarni",
      },
    ],
    qa: [
      { q: "How much does this cost us?", a: "Northstar cannot say. It lacks NexusFlow's hedge cover and the INR share of the cost base. The 2.1% movement applied to INR 88 crore is an illustration, not a forecast.", keywords: ["cost", "how much", "impact", "exposure"] },
    ],
    related: [],
    relevanceNote: "For You only because a grounded exposure exists (INR 88 crore cost base, 91% USD revenue).",
    groundedExposure: true,
  },

  // ---------------- Explore ----------------
  {
    key: "open-weight",
    category: "AI & models",
    headline: "Meridian Labs open-weight 70B model lands within two points of frontier on support benchmarks",
    whatHappened:
      "Meridian Labs released a 70B open-weight model under a permissive licence. Its customer-support benchmark score trails a leading proprietary model by 1.9 points, with a vLLM serving recipe published.",
    whyItMatters:
      "CostDown's go signal is an open-weight model within 3 points of the frontier model on the Atlas eval by Q1 2027. A public benchmark of 1.9 points is encouraging but is not NexusFlow's eval; the last internal gap was 2.8 points on a narrow intent set and wider across the full set.",
    implications: [
      "Candidate for the Trust team's per-model eval run (5-day turnaround).",
      "Pulls in the opposite direction from the OpenAI price cut: better open models improve the build case while cheaper APIs weaken it.",
    ],
    affectedAreas: ["Project CostDown", "Proprietary AI capabilities"],
    affectedMarkets: ["Europe", "North America", "India"],
    materiality: 61, impact: "medium",
    roleWeights: { cto: 1, vpp: 0.7, cfo: 0.4, ceo: 0.4 }, strategicPriority: 4,
    effects: [
      { assumptionId: "A-05", effect: "supports", rationale: "A public benchmark gap of 1.9 points suggests the 3-point threshold may be reachable, pending NexusFlow's own eval.", confidence: "low" },
      { assumptionId: "A-06", effect: "informs", rationale: "A new candidate adds to Trust's eval queue.", confidence: "low" },
    ],
    projects: ["KAN-5", "KAN-6"], confidence: "medium", evidenceQuality: "moderate",
    evidenceNote: "Vendor-reported benchmark plus independent coverage; no independent replication yet.",
    recommendations: [
      {
        type: "investigate", assumptionId: "A-05", proposesUpdate: false,
        title: "Request an Atlas-eval run on the new model",
        detail: "Ask Trust to evaluate the model on the full intent set, not just the narrow one.",
        steps: ["Ananya Rao schedules the eval within 5 working days", "Compare against the 3-point threshold"],
        ownerHint: "Ananya Rao",
      },
    ],
    qa: [
      { q: "Should we switch tier-1 traffic?", a: "No. A public benchmark is not NexusFlow's eval. Run the Atlas eval first, then decide at the CostDown gate.", keywords: ["switch", "tier-1", "move"] },
    ],
    related: ["llm-pricing", "inference-hw"],
    discovery: { why: "Direct bearing on CostDown's go signal, but not yet enough evidence to challenge an assumption.", actions: ["Connect to CostDown", "Request eval run", "Follow open-weight models"] },
    relevanceNote: "Emerging relevance: connects to an active initiative but does not yet materially challenge an assumption, so it stays in Explore.",
  },
  {
    key: "agent-evals",
    category: "Research",
    headline: "New calibration method flags agent hallucinations with 40% fewer judge calls",
    whatHappened:
      "ETH Zurich researchers propose calibrated abstention for tool-using agents, reducing LLM-as-judge calls needed to catch hallucinations by about 40% on their benchmark.",
    whyItMatters:
      "Project Trust plans to grade 2% of live conversations with a judge from a second vendor and must keep banking hallucination below 1.5%. Cheaper detection could make broader sampling affordable.",
    implications: ["Possible reduction in judge cost for Trust's production sampling.", "Results are from one benchmark and a preprint; production behaviour is untested."],
    affectedAreas: ["Project Trust", "Atlas reliability"],
    affectedMarkets: ["Europe"],
    materiality: 38, impact: "low",
    roleWeights: { vpp: 1, cto: 0.8, ceo: 0.2 },
    effects: [{ assumptionId: "A-15", effect: "informs", rationale: "Could help hold the 1.5% bank bar at lower evaluation cost.", confidence: "low" }],
    projects: ["KAN-6"], confidence: "low", evidenceQuality: "limited",
    evidenceNote: "Preprint and one press feature; not peer reviewed.",
    recommendations: [
      { type: "improve", assumptionId: "A-15", proposesUpdate: false, title: "Ask Trust to assess the method against its sampling plan", detail: "A short productivity assessment: could this cut judge cost in production sampling?", steps: ["Ananya Rao reviews the paper", "Prototype on one queue's eval set"], ownerHint: "Ananya Rao" },
    ],
    qa: [{ q: "Is this production-ready?", a: "No. It is research evidence from one benchmark. A pilot on NexusFlow data would be needed.", keywords: ["production", "ready"] }],
    related: [],
    discovery: { why: "Potentially improves Project Trust without challenging any existing assumption.", actions: ["Request productivity assessment", "Connect to Trust", "Follow agent evaluation"] },
  },
  {
    key: "ai-finance-tool",
    category: "Tools & productivity",
    headline: "LedgerLens launches an agentic FP&A copilot for mid-market finance teams",
    whatHappened: "LedgerLens launched an agent that connects to ERP and billing systems, builds driver-based forecasts and drafts variance commentary. Pilot customers report a 60% shorter forecast cycle (vendor-reported).",
    whyItMatters: "A CFO-relevant discovery: multi-currency forecasting is relevant to NexusFlow's USD revenue and INR cost base. No connection to an existing assumption is claimed.",
    implications: ["Possible productivity gain in budgeting and FX scenario work.", "Vendor-reported results; security review needed before connecting finance systems."],
    affectedAreas: ["Finance operations"], affectedMarkets: ["North America", "Europe"],
    materiality: 34, impact: "low", roleWeights: { cfo: 1, ceo: 0.2 },
    effects: [], projects: [], confidence: "low", evidenceQuality: "limited",
    evidenceNote: "Vendor-reported pilot results reported by two outlets.",
    recommendations: [{ type: "explore-opportunity", title: "Request a productivity assessment for FP&A", detail: "Assess fit for FY2027 planning and FX sensitivity analysis.", steps: ["Finance shortlists for a pilot", "Security review before connecting ERP"], ownerHint: "Meera Kulkarni" }],
    qa: [{ q: "Does this replace our finance team's models?", a: "No claim is made. It is a discovery for Finance to assess.", keywords: ["replace", "model"] }],
    related: ["fx-inr"],
    discovery: { why: "Role-relevant tool for CFO workflows; no internal assumption linked.", actions: ["Request productivity assessment", "Follow AI finance tools"] },
  },
  {
    key: "dev-productivity",
    category: "Tools & productivity",
    headline: "Forge raises $180M for agentic code review and migration platform",
    whatHappened: "Forge raised $180M to scale agents that perform framework migrations and review pull requests with human sign-off. Indian engineering teams are piloting it.",
    whyItMatters: "NexusFlow runs Python and TypeScript services on EKS and plans to grow engineering. Migration and review automation could ease headcount pressure; no assumption is affected.",
    implications: ["Candidate for developer-productivity pilots.", "Code-access and data-handling review needed given bank customers."],
    affectedAreas: ["Engineering productivity"], affectedMarkets: ["North America", "India"],
    materiality: 30, impact: "low", roleWeights: { cto: 1, vpp: 0.4 },
    effects: [], projects: [], confidence: "low", evidenceQuality: "limited",
    evidenceNote: "Funding is reported fact; productivity claims are vendor-reported.",
    recommendations: [{ type: "explore-opportunity", title: "Pilot on one non-customer-facing service", detail: "Run a time-boxed pilot with security review.", steps: ["Daniel Okafor nominates a service", "Security review of code access"], ownerHint: "Daniel Okafor" }],
    qa: [{ q: "Is it safe for our codebase?", a: "Unknown. Northstar has no security assessment of Forge. This needs review before any access is granted.", keywords: ["safe", "security", "codebase"] }],
    related: [],
    discovery: { why: "Role-relevant for CTO; no internal link.", actions: ["Request productivity assessment", "Follow developer productivity"] },
  },
  {
    key: "inference-hw",
    category: "Cloud & infrastructure",
    headline: "AWS brings new inference-optimised accelerators to the Mumbai region",
    whatHappened: "AWS made new inference-optimised accelerator instances generally available in Asia Pacific (Mumbai), citing higher tokens per second per dollar for open-weight serving.",
    whyItMatters: "CostDown's hardware plan assumes reserved H100 capacity at no more than $4.10 per GPU-hour, and data residency requires Mumbai for India tenants. Local capacity with better price-performance could change the serving-layer economics.",
    implications: ["Worth including in RFC-012's hardware comparison.", "Pricing and availability for NexusFlow's account are unknown."],
    affectedAreas: ["Project CostDown", "Data residency"], affectedMarkets: ["India"],
    materiality: 48, impact: "medium", roleWeights: { cto: 1, cfo: 0.3 },
    effects: [{ assumptionId: "A-07", effect: "informs", rationale: "A cheaper accelerator option would change the hardware assumption if pricing is favourable.", confidence: "low" }],
    projects: ["KAN-5"], confidence: "low", evidenceQuality: "moderate",
    evidenceNote: "Primary source (AWS) for availability; price-performance is vendor-reported.",
    recommendations: [{ type: "investigate", assumptionId: "A-07", title: "Add the new instances to the RFC-012 hardware comparison", detail: "Compare tokens per dollar against reserved H100 in Mumbai.", steps: ["Karthik Iyer requests pricing", "Update RFC-012"], ownerHint: "Karthik Iyer" }],
    qa: [{ q: "Is it cheaper than H100?", a: "AWS claims better tokens per dollar; NexusFlow-specific pricing isn't public. Compare it directly.", keywords: ["cheaper", "h100", "price"] }],
    related: ["open-weight", "llm-pricing"],
    discovery: { why: "Emerging infrastructure option tied to CostDown, no assumption challenged yet.", actions: ["Connect to CostDown", "Follow inference hardware"] },
    relevanceNote: "Emerging relevance to CostDown hardware plan.",
  },
  {
    key: "mas-ai-guidelines",
    category: "Regulation",
    headline: "Singapore's MAS finalises AI risk management guidelines, third-party AI vendors in scope",
    whatHappened: "MAS published final guidelines for AI used by financial institutions, covering governance, testing and vendor oversight of customer-facing AI.",
    whyItMatters: "Not a NexusFlow market today, but it shows how banking regulators are converging on evaluation evidence and human escalation, which are Trust and Horizon strengths. A pattern to watch for banking buyers.",
    implications: ["Signals the shape of future bank procurement requirements.", "Could become a market-entry opportunity in Asia Pacific."],
    affectedAreas: ["Banking growth", "Project Trust"], affectedMarkets: ["Asia Pacific"],
    materiality: 36, impact: "low", roleWeights: { gc: 1, ceo: 0.5, vpp: 0.4 },
    effects: [{ assumptionId: "A-15", effect: "informs", rationale: "Regulators are expressing expectations about testing evidence similar to Trust's bank release bar.", confidence: "low" }],
    projects: ["KAN-6"], confidence: "low", evidenceQuality: "moderate",
    evidenceNote: "Two secondary sources, regulator primary text not ingested.",
    recommendations: [{ type: "explore-opportunity", title: "Note as a regulatory benchmark for bank requirements", detail: "Add to the regulatory watch; no action needed now.", steps: ["Sofia Brandt adds to regulatory watch"], ownerHint: "Sofia Brandt" }],
    qa: [{ q: "Do we operate in Singapore?", a: "No. NexusFlow's markets are North America, Europe and India.", keywords: ["singapore", "operate"] }],
    related: ["us-bank-ai-vendor-reg", "eu-ai-act-guidance"],
    discovery: { why: "Regulatory development in another geography that foreshadows bank requirements.", actions: ["Follow banking AI regulation", "Add to regulatory watch"] },
  },
  {
    key: "tts-latency",
    category: "AI & models",
    headline: "ElevenLabs ships sub-150ms streaming speech and cuts price 30%",
    whatHappened: "ElevenLabs released a lower-latency streaming speech model and revised per-minute pricing, according to its changelog.",
    whyItMatters: "ElevenLabs is NexusFlow's text-to-speech vendor for Voice (beta at $0.12 per minute). Latency is a known barrier for voice agents, and lower vendor price could improve Voice margins. Deepgram renewal is on 31 January.",
    implications: ["Could improve Voice quality and margin without switching vendors.", "Check whether the price change applies to NexusFlow's contract."],
    affectedAreas: ["Project Voice", "Vendor management"], affectedMarkets: ["North America", "Europe"],
    materiality: 42, impact: "medium", roleWeights: { vpp: 1, cto: 0.7, coo: 0.5 },
    effects: [{ assumptionId: "A-17", effect: "informs", rationale: "Voice stack economics may improve; relevant before the Deepgram renewal.", confidence: "low" }],
    projects: ["KAN-2"], confidence: "medium", evidenceQuality: "moderate",
    evidenceNote: "Vendor changelog (primary) plus trade coverage.",
    recommendations: [{ type: "improve", assumptionId: "A-17", title: "Ask Voice team to trial the new model", detail: "Evaluate latency in telecom beta flows.", steps: ["Ravi Shankar runs a latency test"], ownerHint: "Ravi Shankar" }],
    qa: [{ q: "Does this apply to our contract?", a: "Unknown. Check with the account contact.", keywords: ["contract", "apply"] }],
    related: [],
    discovery: { why: "Improves an existing vendor relationship in Project Voice.", actions: ["Connect to Voice", "Request productivity assessment"] },
  },

  // ---------------- Filtered (no meaningful relevance) ----------------
  {
    key: "brazil-rates", category: "Markets", headline: "Brazil's central bank holds benchmark rate",
    whatHappened: "Banco Central do Brasil held its benchmark rate.", whyItMatters: "No meaningful connection to NexusFlow's markets, vendors, competitors or projects.",
    implications: [], affectedAreas: [], affectedMarkets: ["Latin America"], materiality: 8, impact: "low", roleWeights: {},
    effects: [], projects: [], confidence: "high", evidenceQuality: "strong", evidenceNote: "Wire coverage.", recommendations: [], qa: [], related: [],
  },
  {
    key: "airline-merger", category: "Markets", headline: "European airline merger clears final regulatory hurdle",
    whatHappened: "Two regional carriers received final approval to merge.", whyItMatters: "No meaningful connection to NexusFlow. Four outlets covered it, which shows coverage volume is not relevance.",
    implications: [], affectedAreas: [], affectedMarkets: ["Europe"], materiality: 6, impact: "low", roleWeights: {},
    effects: [], projects: [], confidence: "high", evidenceQuality: "strong", evidenceNote: "Wire coverage.", recommendations: [], qa: [], related: [],
  },
  {
    key: "texas-grid", category: "Markets", headline: "Texas heatwave strains the power grid",
    whatHappened: "Record demand strained Texas's grid.", whyItMatters: "No meaningful connection to NexusFlow's AWS regions (Mumbai, us-east-1, Frankfurt) or operations.",
    implications: [], affectedAreas: [], affectedMarkets: ["North America"], materiality: 10, impact: "low", roleWeights: {},
    effects: [], projects: [], confidence: "high", evidenceQuality: "strong", evidenceNote: "Wire coverage.", recommendations: [], qa: [], related: [],
  },
];

export const ANALYSIS_BY_KEY = new Map(ANALYSES.map((a) => [a.key, a]));
