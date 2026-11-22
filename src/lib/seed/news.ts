import type { Article, GeoPoint, SourceType } from "../types";
import { NOW_ISO } from "../types";
import sources from "./news_sources.json";

/**
 * ILLUSTRATIVE seeded news. These articles describe fictional future developments written for the NexusFlow demo.
 * They are NOT real publications. Publishers and source types come from the supplied source list (news_sources.json).
 * Article links open the publisher's homepage because no real article exists.
 */

const P = {
  sf: { place: "San Francisco", country: "United States of America", lat: 37.77, lng: -122.42 },
  austin: { place: "Austin", country: "United States of America", lat: 30.27, lng: -97.74 },
  dc: { place: "Washington, D.C.", country: "United States of America", lat: 38.9, lng: -77.04 },
  nyc: { place: "New York", country: "United States of America", lat: 40.71, lng: -74.0 },
  houston: { place: "Houston", country: "United States of America", lat: 29.76, lng: -95.37 },
  brussels: { place: "Brussels", country: "Belgium", lat: 50.85, lng: 4.35 },
  paris: { place: "Paris", country: "France", lat: 48.86, lng: 2.35 },
  london: { place: "London", country: "United Kingdom", lat: 51.51, lng: -0.13 },
  zurich: { place: "Zurich", country: "Switzerland", lat: 47.37, lng: 8.54 },
  frankfurt: { place: "Frankfurt", country: "Germany", lat: 50.11, lng: 8.68 },
  mumbai: { place: "Mumbai", country: "India", lat: 19.08, lng: 72.88 },
  telaviv: { place: "Tel Aviv", country: "Israel", lat: 32.08, lng: 34.78 },
  singapore: { place: "Singapore", country: "Singapore", lat: 1.35, lng: 103.82 },
  brasilia: { place: "Brasília", country: "Brazil", lat: -15.79, lng: -47.88 },
} satisfies Record<string, GeoPoint>;

const src = new Map(sources.map((s) => [s.id, s]));
const now = new Date(NOW_ISO).getTime();
const ago = (h: number) => new Date(now - h * 3600_000).toISOString();

let n = 0;
function art(
  sourceId: string,
  hoursAgo: number,
  headline: string,
  summary: string,
  loc: GeoPoint,
  entities: string[],
  topics: string[],
): Article {
  const s = src.get(sourceId);
  if (!s) throw new Error(`unknown source ${sourceId}`);
  n += 1;
  return {
    id: `art-${String(n).padStart(3, "0")}`,
    headline,
    summary,
    publisher: s.name,
    sourceId,
    sourceType: s.source_type as SourceType,
    publishedAt: ago(hoursAgo),
    url: s.url,
    illustrative: true,
    location: loc,
    entities,
    topics,
  };
}

export const ARTICLES: Article[] = [
  // ---- Event: LLM provider cuts inference prices (6 distinct + 1 syndicated duplicate) ----
  art("openai", 20, "OpenAI cuts flagship model API prices by 55%, effective 1 December",
    "OpenAI announced that input pricing for its flagship model falls from $2.50 to $1.10 per million tokens and output pricing from $10 to $4.40, with batch and cached-input discounts unchanged.",
    P.sf, ["OpenAI", "API pricing", "inference", "tokens"], ["llm-pricing"]),
  art("techcrunch", 19, "OpenAI slashes API prices, putting pressure on rivals",
    "The price cut lands weeks before enterprise budget cycles close and is expected to force Anthropic and Google to respond.",
    P.sf, ["OpenAI", "API pricing", "inference", "Anthropic", "Google"], ["llm-pricing"]),
  art("googlenews", 18.5, "OpenAI slashes API prices, putting pressure on rivals",
    "Syndicated copy of the TechCrunch report.",
    P.sf, ["OpenAI", "API pricing", "inference", "Anthropic", "Google"], ["llm-pricing"]),
  art("verge", 17, "What OpenAI's 55% API price cut means for developers and AI startups",
    "Developers building agent products on frontier models may see gross margins improve sharply, but lock-in questions remain.",
    P.sf, ["OpenAI", "API pricing", "inference", "tokens"], ["llm-pricing"]),
  art("aws_blog", 12, "Amazon Bedrock adjusts hosted frontier-model pricing following OpenAI announcement",
    "AWS said it will pass through lower per-token prices for hosted frontier models from 1 December.",
    P.sf, ["AWS", "Bedrock", "API pricing", "inference", "OpenAI"], ["llm-pricing"]),
  art("et_tech", 9, "Cheaper AI inference: Indian SaaS firms rework unit economics after OpenAI price cut",
    "Bengaluru and Pune SaaS companies that resell AI features are re-running cost-of-revenue models after the announcement.",
    P.mumbai, ["OpenAI", "API pricing", "inference", "India", "SaaS"], ["llm-pricing"]),
  art("hn", 8, "Ask HN: With OpenAI's price cut, does self-hosting open-weight models still pay back?",
    "Community thread with 600+ comments debating GPU utilisation break-evens versus API pricing.",
    P.sf, ["OpenAI", "API pricing", "inference", "self-hosting", "open-weight"], ["llm-pricing"]),

  // ---- Event: Zentrik list price increase ----
  art("competitor_sites", 30, "Zentrik pricing page updated: per-seat list price up about 12% from 1 January 2027",
    "Archived diff of Zentrik's public pricing page shows revised per-seat list prices for its mid-market tiers effective 1 January 2027.",
    P.austin, ["Zentrik", "per-seat pricing", "price increase", "banking"], ["zentrik-pricing"]),
  art("cxtoday", 26, "Zentrik confirms 2027 price increase for per-seat AI support plans",
    "Zentrik told customers that renewals from January carry a list price increase, citing infrastructure and model costs.",
    P.austin, ["Zentrik", "per-seat pricing", "price increase", "banking"], ["zentrik-pricing"]),
  art("americanbanker", 22, "Credit unions weigh Zentrik price rise as AI support costs climb",
    "Several mid-market banks and credit unions say they will re-open vendor comparisons before January renewals.",
    P.austin, ["Zentrik", "price increase", "banking", "credit unions"], ["zentrik-pricing"]),

  // ---- Event: EU Commission AI Act guidance on customer-service agents ----
  art("eu_press", 14, "Commission publishes guidelines on the application of the AI Act to customer-service AI systems",
    "The guidelines state that AI systems that answer customer queries and escalate to humans are not high-risk under Annex III unless used for creditworthiness or access to essential services.",
    P.brussels, ["European Commission", "AI Act", "customer service", "high-risk", "guidelines"], ["eu-ai-act-guidance"]),
  art("ft", 11, "Brussels clarifies AI Act treatment of customer-service chatbots",
    "Vendors that held back EU launches pending clarity are expected to move quickly; credit and insurance use cases remain restricted.",
    P.brussels, ["European Commission", "AI Act", "customer service", "chatbots", "high-risk"], ["eu-ai-act-guidance"]),

  // ---- Event: Open-weight model release ----
  art("mistral", 36, "Meridian Labs releases 70B open-weight model within two points of frontier on support benchmarks",
    "Meridian Labs published weights under a permissive licence; its customer-support benchmark score trails a leading proprietary model by 1.9 points.",
    P.paris, ["Meridian Labs", "open-weight", "benchmark", "customer support"], ["open-weight"]),
  art("venturebeat", 33, "Meridian's open-weight model narrows the gap with frontier models on agentic support tasks",
    "Early evaluations show strong tool-calling reliability; inference cost per resolved task is a fraction of API pricing at high utilisation.",
    P.paris, ["Meridian Labs", "open-weight", "benchmark", "tool calling"], ["open-weight"]),
  art("hf_blog", 32, "Meridian Labs open-weight model: weights, evals and serving recipe",
    "Model card, serving configuration for vLLM and reproducible eval harness released.",
    P.paris, ["Meridian Labs", "open-weight", "benchmark", "vLLM"], ["open-weight"]),
  art("verge", 30, "Open-weight models are catching up fast, and enterprises are noticing",
    "CIOs ask whether in-house serving now beats paying API rates for routine workloads.",
    P.paris, ["Meridian Labs", "open-weight", "enterprise", "self-hosting"], ["open-weight"]),
  art("et_tech", 28, "India's AI teams test Meridian's open-weight model for support automation",
    "Engineering leads in Bengaluru report promising first results, with data-residency benefits for regulated customers.",
    P.mumbai, ["Meridian Labs", "open-weight", "India", "customer support"], ["open-weight"]),

  // ---- Event: INR strengthens ----
  art("rbi_fx", 6, "RBI reference rate: rupee at 81.9 per US dollar, up about 2.1% in a week",
    "The reference rate moved from roughly 83.7 to 81.9 over five sessions.",
    P.mumbai, ["Indian rupee", "USD/INR", "RBI", "currency"], ["fx-inr"]),
  art("et_markets", 5, "Rupee posts strongest weekly gain in two years on dollar weakness and inflows",
    "Analysts attribute the move to foreign portfolio inflows and softer US yields; opinions differ on whether it persists.",
    P.mumbai, ["Indian rupee", "USD/INR", "currency", "inflows"], ["fx-inr"]),
  art("mint", 4, "Rupee rally: what a stronger currency means for IT and SaaS cost bases",
    "Companies with INR cost bases and USD revenue face margin pressure unless hedged.",
    P.mumbai, ["Indian rupee", "USD/INR", "SaaS", "hedging", "currency"], ["fx-inr"]),

  // ---- Event: US interagency AI vendor guidance ----
  art("reuters", 16, "US banking agencies issue guidance on AI vendor risk, signalling expectations of SOC 2 Type II and AI control attestations",
    "Federal banking agencies said regulated institutions should expect third-party AI providers to evidence independent security attestations and AI-specific controls before onboarding.",
    P.dc, ["US banking agencies", "AI vendor risk", "SOC 2", "banking", "third-party risk"], ["us-bank-ai-vendor-reg"]),
  art("americanbanker", 13, "Banks to tighten third-party AI diligence under new interagency guidance",
    "Compliance teams expect procurement questionnaires to add AI governance, evaluation evidence and audit-log requirements.",
    P.dc, ["US banking agencies", "AI vendor risk", "SOC 2", "banking", "third-party risk"], ["us-bank-ai-vendor-reg"]),

  // ---- Event: Agentforce price cut ----
  art("techcrunch", 40, "Salesforce cuts Agentforce service price to $1.25 per conversation",
    "Salesforce said the new price applies to new service deployments from January and includes bundled evaluation tooling.",
    P.sf, ["Salesforce", "Agentforce", "per-conversation pricing", "customer service"], ["competitor-pricing"]),
  art("cxtoday", 39, "Agentforce price cut resets expectations for AI customer service pricing",
    "Analysts say per-conversation pricing is converging towards $1.",
    P.sf, ["Salesforce", "Agentforce", "per-conversation pricing", "customer service"], ["competitor-pricing"]),
  art("verge", 38, "Salesforce drops Agentforce pricing as AI agent competition intensifies",
    "The company framed the move as a response to customer demand for predictable costs.",
    P.sf, ["Salesforce", "Agentforce", "per-conversation pricing"], ["competitor-pricing"]),
  art("cnbc", 37, "Salesforce lowers AI agent price to defend service cloud share",
    "Investors are watching for margin implications.",
    P.sf, ["Salesforce", "Agentforce", "per-conversation pricing", "margins"], ["competitor-pricing"]),
  art("forbes", 36, "Salesforce's Agentforce cut: winners and losers in AI customer service",
    "Smaller vendors with seat-based pricing may feel pressure first.",
    P.sf, ["Salesforce", "Agentforce", "per-conversation pricing", "customer service"], ["competitor-pricing"]),
  art("businessinsider", 35, "Salesforce is cutting Agentforce prices again",
    "Business Insider counts the third pricing change in 18 months.",
    P.sf, ["Salesforce", "Agentforce", "per-conversation pricing"], ["competitor-pricing"]),
  art("venturebeat", 34, "Agentforce at $1.25: how enterprises are re-pricing support automation",
    "Procurement leaders are asking incumbents to match.",
    P.sf, ["Salesforce", "Agentforce", "per-conversation pricing", "customer service"], ["competitor-pricing"]),

  // ---- Event: agent evaluation research ----
  art("arxiv", 44, "Calibrated abstention for tool-using agents: detecting hallucinations with 40% fewer judge calls",
    "Researchers at ETH Zurich propose a calibration method that flags uncertain agent turns for review, reducing LLM-as-judge cost.",
    P.zurich, ["ETH Zurich", "agent evaluation", "hallucination detection", "LLM-as-judge"], ["agent-evals"]),
  art("hf_papers", 42, "Daily Papers: calibrated abstention for agents tops the list",
    "Community discussion highlights open-source evaluation harness.",
    P.zurich, ["ETH Zurich", "agent evaluation", "hallucination detection"], ["agent-evals"]),
  art("mittr", 24, "A cheaper way to catch AI agents making things up",
    "The approach could make continuous production monitoring of customer-facing agents economical.",
    P.zurich, ["ETH Zurich", "agent evaluation", "hallucination detection", "LLM-as-judge"], ["agent-evals"]),

  // ---- Event: AI finance modelling tool ----
  art("techcrunch", 27, "LedgerLens launches agentic FP&A copilot for mid-market finance teams",
    "The tool connects to ERP and billing systems, builds driver-based forecasts and drafts variance commentary.",
    P.london, ["LedgerLens", "FP&A", "finance", "forecasting", "CFO"], ["ai-finance-tool"]),
  art("venturebeat", 25, "LedgerLens says its finance agent cut forecast cycle time by 60% in pilots",
    "Early customers include several SaaS companies with multi-currency exposure.",
    P.london, ["LedgerLens", "FP&A", "finance", "forecasting", "multi-currency"], ["ai-finance-tool"]),

  // ---- Event: Developer productivity platform ----
  art("techcrunch", 48, "Forge raises $180M for agentic code review and migration platform",
    "Forge says its agents complete framework migrations and review pull requests with human sign-off.",
    P.telaviv, ["Forge", "developer productivity", "code review", "agents", "funding"], ["dev-productivity"]),
  art("verge", 46, "Forge wants AI agents to do your boring engineering migrations",
    "Early users report fewer review cycles on TypeScript and Python services.",
    P.telaviv, ["Forge", "developer productivity", "code review", "agents"], ["dev-productivity"]),
  art("inc42", 45, "Indian engineering teams pilot Forge as developer productivity race heats up",
    "Teams cite faster migrations from Python 3.9 and legacy Node services.",
    P.mumbai, ["Forge", "developer productivity", "code review", "India"], ["dev-productivity"]),

  // ---- Event: AWS inference accelerators in Mumbai ----
  art("aws_whatsnew", 52, "New inference-optimised accelerator instances now generally available in Asia Pacific (Mumbai)",
    "AWS said the instances deliver higher tokens per second per dollar for open-weight model serving.",
    P.mumbai, ["AWS", "inference accelerators", "Mumbai region", "GPU", "open-weight"], ["inference-hw"]),
  art("et_tech", 49, "AWS brings new AI inference hardware to Mumbai region, easing data-residency worries",
    "Indian banks and SaaS firms get local capacity for model serving.",
    P.mumbai, ["AWS", "inference accelerators", "Mumbai region", "GPU", "data residency"], ["inference-hw"]),

  // ---- Event: MAS AI risk guidelines ----
  art("fe", 60, "MAS finalises AI risk management guidelines for financial institutions",
    "Singapore's regulator sets expectations for governance, testing and vendor oversight of AI used in customer-facing services.",
    P.singapore, ["MAS", "AI risk management", "financial institutions", "Singapore", "vendor oversight"], ["mas-ai-guidelines"]),
  art("finextra", 56, "Singapore's MAS publishes final AI risk guidelines; third-party AI vendors in scope",
    "Banks must evidence model testing and human escalation for customer-facing AI.",
    P.singapore, ["MAS", "AI risk management", "financial institutions", "Singapore", "vendor oversight"], ["mas-ai-guidelines"]),

  // ---- Event: ElevenLabs TTS ----
  art("speech_vendors", 58, "ElevenLabs ships sub-150ms streaming speech model and cuts price 30%",
    "Changelog lists lower latency for conversational voice agents and revised per-minute pricing.",
    P.nyc, ["ElevenLabs", "text-to-speech", "latency", "voice agents", "pricing"], ["tts-latency"]),
  art("theinformation", 55, "ElevenLabs' latency leap could reshape the voice-agent market",
    "Voice-agent builders say response delay has been the main barrier to customer adoption.",
    P.nyc, ["ElevenLabs", "text-to-speech", "latency", "voice agents"], ["tts-latency"]),

  // ---- Noise: high coverage, no meaningful NexusFlow relevance ----
  art("bloomberg", 21, "Brazil's central bank holds benchmark rate as inflation expectations ease",
    "Policymakers cited services inflation and a resilient labour market.",
    P.brasilia, ["Banco Central do Brasil", "interest rates", "inflation"], ["brazil-rates"]),
  art("economist", 20, "Why Brazil's central bank is in no hurry to cut rates",
    "Analysis of the policy outlook.",
    P.brasilia, ["Banco Central do Brasil", "interest rates", "inflation"], ["brazil-rates"]),
  art("cnbc", 19, "Brazilian real steadies after rate decision",
    "Currency steady after the announcement.",
    P.brasilia, ["Banco Central do Brasil", "interest rates", "real"], ["brazil-rates"]),
  art("ft", 33, "European airline merger clears final regulatory hurdle",
    "Two regional carriers will combine under one brand.",
    P.frankfurt, ["airline merger", "aviation", "regulators"], ["airline-merger"]),
  art("reuters", 32, "Airline merger approved: what travellers can expect",
    "Route networks will be consolidated next summer.",
    P.frankfurt, ["airline merger", "aviation", "regulators"], ["airline-merger"]),
  art("wsj", 31, "Merged European carrier to retire two brands",
    "Branding and fleet plans announced.",
    P.frankfurt, ["airline merger", "aviation", "branding"], ["airline-merger"]),
  art("cnbc", 30, "Airline merger creates third-largest European carrier",
    "Shares jump on the news.",
    P.frankfurt, ["airline merger", "aviation", "shares"], ["airline-merger"]),
  art("bloomberg", 10, "Texas heatwave strains grid as demand hits record",
    "Operators asked consumers to conserve power.",
    P.houston, ["ERCOT", "heatwave", "power grid"], ["texas-grid"]),
  art("cnbc", 9, "Texas power prices spike amid record demand",
    "Wholesale prices surged during the afternoon peak.",
    P.houston, ["ERCOT", "heatwave", "power grid"], ["texas-grid"]),
  art("reuters", 8, "Texas grid operator issues conservation appeal",
    "Utilities report outages in some regions.",
    P.houston, ["ERCOT", "heatwave", "power grid"], ["texas-grid"]),
];
