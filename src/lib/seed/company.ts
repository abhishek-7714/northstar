import seed from "./nexusflow.seed.json";
import type { AssumptionSeed, IntegrationDef, Role } from "../types";

export const COMPANY = seed.company;
export const DEMO_SCENARIOS = seed.demo_scenarios;

export const ROLES: Role[] = [
  { id: "ceo", title: "Chief Executive Officer", short: "CEO", person: "Priya Raman", focus: ["Enterprise adoption", "Banking growth", "Competition", "Funding"] },
  { id: "cfo", title: "Chief Financial Officer", short: "CFO", person: "Meera Kulkarni", focus: ["INR/USD exposure", "Gross margin", "Inference cost", "Series C", "Pricing transition"] },
  { id: "cto", title: "Chief Technology Officer", short: "CTO", person: "Daniel Okafor", focus: ["LLM providers", "Model routing", "Open-weight serving", "AWS/EKS", "Reliability"] },
  { id: "coo", title: "Chief Operating Officer", short: "COO", person: "Tom Hendricks", focus: ["Support costs", "Sutra BPO", "Deployment", "Customer experience"] },
  { id: "gc", title: "General Counsel", short: "GC", person: "Sofia Brandt", focus: ["Banking security reviews", "Regulation", "Auditability", "EU expansion"] },
  { id: "vpp", title: "VP Product", short: "VP Product", person: "Arjun Mehta", focus: ["Atlas", "Vector", "Trust", "Voice", "New AI capabilities"] },
  { id: "vps", title: "VP Sales", short: "VP Sales", person: "Jason Miller", focus: ["Banking pipeline", "Pricing", "Competitor positioning"] },
];

export const ROLE_BY_ID = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<string, Role>;

/**
 * Assumptions. `passage` is the exact text that must appear in the source Confluence page.
 * `kind: explicit` = the page states it as an assumption/decision rule. `implicit` = Northstar inferred it.
 * Source passages were read from the live NexusFlow Confluence site (illustrative documents).
 */
export const ASSUMPTIONS: (AssumptionSeed & { kind: "explicit" | "implicit" })[] = [
  {
    id: "A-01", kind: "explicit",
    statement: "OpenAI API pricing for the primary model stays at $2.50 input / $10 output per million tokens for all of 2026, and nothing materially cheaper matches it.",
    pageId: "294987", pageTitle: "ADR-003: Primary LLM Provider for Atlas",
    passage: "The 2026 cost model is built on OpenAI pricing for our primary model staying at $2.50 input and $10 output per million tokens for the whole year.",
    owner: "Daniel Okafor", project: "KAN-1", dependency: "OpenAI pricing", breakCondition: "Any change to OpenAI list price for the primary model.",
    baseStatus: "holding", lastReviewed: "2026-01-29", triggers: ["llm-pricing"],
  },
  {
    id: "A-02", kind: "explicit",
    statement: "The CostDown serving layer is only worth building if tier-1 API inference stays above $2 per million tokens on 15 January 2027.",
    pageId: "66735", pageTitle: "Leadership Decision Log",
    passage: "we go ahead with the serving layer on 15 January only if API inference for our tier-1 traffic is still above $2 per million tokens that morning; below that the payback runs past our 18-month hurdle and we keep buying.",
    owner: "Karthik Iyer", project: "KAN-5", dependency: "API price check; eval gap", breakCondition: "Tier-1 API inference below $2 per million tokens on 15 Jan 2027.",
    baseStatus: "holding", lastReviewed: "2026-11-20", triggers: ["llm-pricing", "open-weight"],
  },
  {
    id: "A-03", kind: "explicit",
    statement: "Every CostDown savings figure is measured against a blended baseline of $3.10 per million tokens across Atlas traffic.",
    pageId: "196839", pageTitle: "PRD: Project CostDown, AI Infrastructure Cost Reduction",
    passage: "Today we pay a blended $3.10 per million tokens across Atlas traffic, and every savings figure in this PRD is measured against that baseline.",
    owner: "Karthik Iyer", project: "KAN-5", dependency: "Provider pricing; finance business case", breakCondition: "Blended price falls materially from $3.10.",
    baseStatus: "holding", lastReviewed: "2026-11-12", triggers: ["llm-pricing"],
  },
  {
    id: "A-04", kind: "explicit",
    statement: "API providers will not cut prices by half or more before the in-house serving layer has paid back.",
    pageId: "196839", pageTitle: "PRD: Project CostDown, AI Infrastructure Cost Reduction",
    passage: "Will the API providers cut prices by half or more before the serving layer has paid back?",
    owner: "Karthik Iyer", project: "KAN-5", dependency: "Provider pricing", breakCondition: "A provider announces a cut of 50% or more.",
    baseStatus: "review-needed", lastReviewed: "2026-11-12", triggers: ["llm-pricing"],
  },
  {
    id: "A-05", kind: "explicit",
    statement: "If an open-weight model gets within 3 points of NexusFlow's frontier model on the Atlas eval by Q1 2027, tier-1 traffic moves onto it.",
    pageId: "196839", pageTitle: "PRD: Project CostDown, AI Infrastructure Cost Reduction",
    passage: "if an open-weight model gets within 3 points of our frontier model on the Atlas eval by Q1 2027, we move tier-1 traffic onto it and the serving layer starts paying for itself.",
    owner: "Karthik Iyer", project: "KAN-5", dependency: "Open-weight model quality; Trust eval capacity", breakCondition: "Gap to frontier stays above 3 points on the full intent set.",
    baseStatus: "holding", lastReviewed: "2026-11-12", triggers: ["open-weight"],
  },
  {
    id: "A-06", kind: "explicit",
    statement: "Trust can provide an eval run for each candidate model within 5 working days.",
    pageId: "196839", pageTitle: "PRD: Project CostDown, AI Infrastructure Cost Reduction",
    passage: "Trust provides an eval run per candidate model within 5 working days.",
    owner: "Ananya Rao", project: "KAN-6", dependency: "Trust eval capacity", breakCondition: "Eval turnaround exceeds 5 working days.",
    baseStatus: "holding", lastReviewed: "2026-11-12", triggers: ["agent-evals", "open-weight"],
  },
  {
    id: "A-07", kind: "explicit",
    statement: "The hardware plan assumes one-year reserved H100 capacity on AWS at no more than $4.10 per GPU-hour.",
    pageId: "196839", pageTitle: "PRD: Project CostDown, AI Infrastructure Cost Reduction",
    passage: "The hardware plan uses one-year reserved H100 capacity on AWS at no more than $4.10 per GPU-hour.",
    owner: "Karthik Iyer", project: "KAN-5", dependency: "AWS GPU pricing and availability", breakCondition: "Better-value inference hardware becomes available in the required regions.",
    baseStatus: "holding", lastReviewed: "2026-11-12", triggers: ["inference-hw"],
  },
  {
    id: "A-08", kind: "explicit",
    statement: "Zentrik will have no voice product until the second half of 2027, so Voice beta is a real differentiator in Q1 and Q2.",
    pageId: "492042", pageTitle: "Battlecard: Zentrik",
    passage: "Zentrik has no voice product, and we hear they will not have one until the second half of 2027, so the Voice beta is a real differentiator in Q1 and Q2.",
    owner: "Jason Miller", project: "KAN-2", dependency: "Competitor roadmap (unverified hearsay)", breakCondition: "Zentrik announces voice earlier than H2 2027.",
    baseStatus: "holding", lastReviewed: "2026-11-13", triggers: ["zentrik-product"],
  },
  {
    id: "A-09", kind: "explicit",
    statement: "Zentrik's January 2027 renewals carry a ~12% list price increase (so far reported by two customers).",
    pageId: "492042", pageTitle: "Battlecard: Zentrik",
    passage: "Two Zentrik customers told us in October that their renewal quotes for January 2027 carry a list price increase of about 12%.",
    owner: "Jason Miller", project: "KAN-1", dependency: "Competitor pricing (unverified intel)", breakCondition: "Zentrik does not raise prices, or raises them by much less.",
    baseStatus: "review-needed", lastReviewed: "2026-11-13", triggers: ["zentrik-pricing"],
  },
  {
    id: "A-10", kind: "explicit",
    statement: "Outcome-based pricing wins against seat-based competitors when the seat-reduction math is shown.",
    pageId: "492042", pageTitle: "Battlecard: Zentrik",
    passage: "Outcome pricing: show the seat-reduction math.",
    owner: "Jason Miller", project: "KAN-1", dependency: "Pricing and packaging decision, 15 Dec 2026", breakCondition: "Large suite competitors price per conversation at or below NexusFlow's $0.90.",
    baseStatus: "holding", lastReviewed: "2026-11-13", triggers: ["competitor-pricing", "zentrik-pricing"],
  },
  {
    id: "A-11", kind: "explicit",
    statement: "The EU go/no-go on 1 March 2027 assumes the Commission will have published AI Act guidance on customer-service agents by then.",
    pageId: "66735", pageTitle: "Leadership Decision Log",
    passage: "the decision on 1 March assumes the Commission has published its guidance on how the AI Act applies to customer service agents by then; if it has not, the default is a limited launch with the design partners only.",
    owner: "Marc Dubois", project: "KAN-7", dependency: "EU AI Act guidance", breakCondition: "No guidance by 1 March 2027 (default becomes limited launch).",
    baseStatus: "review-needed", lastReviewed: "2026-11-20", triggers: ["eu-ai-act-guidance"],
  },
  {
    id: "A-12", kind: "explicit",
    statement: "A customer-service agent that answers questions, looks up orders and hands off to humans sits outside the AI Act's Annex III high-risk list.",
    pageId: "66410", pageTitle: "EU AI Act Readiness Assessment",
    passage: "Our reading is that a customer service agent which answers questions, looks up orders and hands off to humans sits outside the Annex III high-risk list, and becomes high-risk only if a customer uses it to evaluate creditworthiness or to decide access to essential services.",
    owner: "Sofia Brandt", project: "KAN-7", dependency: "Commission guidance", breakCondition: "Guidance classifies customer-service agents as high-risk.",
    baseStatus: "holding", lastReviewed: "2026-10-25", triggers: ["eu-ai-act-guidance"],
  },
  {
    id: "A-13", kind: "explicit",
    statement: "The SOC 2 Type II report will be in hand by 31 January 2027 so sales can attach it to Q1 enterprise contracts.",
    pageId: "66086", pageTitle: "PRD: Project Horizon, Enterprise Readiness",
    passage: "the SOC 2 Type II report will be in our hands by 31 January 2027, so sales can attach it to Q1 enterprise contracts.",
    owner: "Laura Chen", project: "KAN-3", dependency: "Certification roadmap (Elena Petrova)", breakCondition: "Audit slips past 31 Jan 2027 or buyers require additional attestations.",
    baseStatus: "holding", lastReviewed: "2026-10-30", triggers: ["us-bank-ai-vendor-reg", "mas-ai-guidelines"],
  },
  {
    id: "A-14", kind: "explicit",
    statement: "US banks are not (yet) asking for FedRAMP or an equivalent authorisation for regulated workloads, so FedRAMP stays out of FY2027 scope.",
    pageId: "66086", pageTitle: "PRD: Project Horizon, Enterprise Readiness",
    passage: "Will US banks start asking for FedRAMP or an equivalent authorisation for regulated workloads?",
    owner: "Laura Chen", project: "KAN-3", dependency: "US bank procurement requirements", breakCondition: "Banks begin requiring FedRAMP-equivalent or new AI attestations.",
    baseStatus: "review-needed", lastReviewed: "2026-10-30", triggers: ["us-bank-ai-vendor-reg"],
  },
  {
    id: "A-15", kind: "explicit",
    statement: "Banking buyers will not sign unless hallucination on their domain eval set stays below 1.5%.",
    pageId: "393242", pageTitle: "PRD: Project Trust, Accuracy, Evaluation and Monitoring",
    passage: "Banking buyers will not sign unless hallucination on their domain eval set stays below 1.5%, so that is the release bar for every Atlas build.",
    owner: "Ananya Rao", project: "KAN-6", dependency: "Domain eval sets; judge model", breakCondition: "Regulators or buyers set a different bar.",
    baseStatus: "holding", lastReviewed: "2026-10-02", triggers: ["agent-evals", "mas-ai-guidelines", "us-bank-ai-vendor-reg"],
  },
  {
    id: "A-16", kind: "implicit",
    statement: "FY2027 budget and hedge programme are set against a stable INR/USD rate (INR cost base against ~91% USD revenue). Inferred by Northstar, not stated by the owner.",
    pageId: "66735", pageTitle: "Leadership Decision Log",
    passage: "Approve FY2027 budget, hedge programme and Berlin entity",
    owner: "Meera Kulkarni", project: "KAN-5", dependency: "FY2027 Budget Plan", breakCondition: "Not stated in the source. Needs owner confirmation.",
    baseStatus: "review-needed", lastReviewed: "2026-11-20", triggers: ["fx-inr"],
  },
  {
    id: "A-17", kind: "implicit",
    statement: "Voice vendor stack (ASR + TTS) selection and pricing remain valid through the Deepgram renewal on 31 January 2027. Inferred by Northstar.",
    pageId: "66735", pageTitle: "Leadership Decision Log",
    passage: "Deepgram renewal term (1 or 2 years)",
    owner: "Tom Hendricks", project: "KAN-2", dependency: "Renewal quote", breakCondition: "Not stated in the source.",
    baseStatus: "holding", lastReviewed: "2026-11-20", triggers: ["tts-latency"],
  },
];

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "confluence", name: "Confluence", priority: "P0", mode: "live-capable",
    purpose: "Read PRDs, strategy and planning docs to extract assumptions with exact source passages.",
    scopes: [
      { scope: "read:page:confluence", why: "Read selected spaces and pages." },
      { scope: "read:space:confluence", why: "List spaces you choose to include." },
    ],
  },
  {
    id: "jira", name: "Jira", priority: "P0", mode: "live-capable",
    purpose: "Read epics, owners, status and milestone dates to understand project context and urgency.",
    scopes: [
      { scope: "read:jira-work", why: "Read epics and issues." },
      { scope: "read:jira-user", why: "Resolve owners." },
    ],
  },
  {
    id: "slack", name: "Slack", priority: "P1", mode: "demo-only",
    purpose: "Private critical alerts, owner notifications and the morning briefing, with owner responses.",
    scopes: [
      { scope: "chat:write", why: "Send briefings and alerts." },
      { scope: "im:write", why: "Message owners privately; never broadcast to broad channels." },
    ],
  },
  {
    id: "email", name: "Gmail / Outlook", priority: "P1", mode: "demo-only",
    purpose: "Deliver the morning briefing and critical alerts to your inbox.",
    scopes: [{ scope: "send-only", why: "Send briefings to you. No inbox read access." }],
  },
  {
    id: "gdrive", name: "Google Drive", priority: "P1", mode: "demo-only",
    purpose: "Read business plans, financial models and strategy decks from folders you explicitly select.",
    scopes: [{ scope: "drive.file (selected folders)", why: "Only chosen folders and files are indexed." }],
  },
  {
    id: "m365", name: "Microsoft 365", priority: "P2", mode: "demo-only",
    purpose: "Read SharePoint and OneDrive planning documents you select.",
    scopes: [{ scope: "Files.Read.Selected", why: "Selected files only." }],
  },
];
