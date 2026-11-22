// Core domain types. Keep source records, generated judgements and human decisions separate.

export type RoleId = "ceo" | "cfo" | "cto" | "coo" | "gc" | "vpp" | "vps";

export interface Role {
  id: RoleId;
  title: string;
  short: string;
  person: string;
  focus: string[];
}

export type SourceType = "primary" | "regulator" | "news" | "analyst" | "community" | "research" | "aggregator";

export interface GeoPoint {
  place: string;
  country: string; // ISO-ish display name matching world-atlas country names
  lat: number;
  lng: number;
  basis?: "text" | "entity" | "institution" | "source"; // text: a place named in coverage; entity: HQ of the company the story is about; institution: the publisher's own location; source: publisher's home country (approximate)
}

/** A raw article as ingested. Seeded articles are illustrative, not real publications. */
export interface Article {
  id: string;
  headline: string;
  summary: string;
  publisher: string;
  sourceId: string;
  sourceType: SourceType;
  publishedAt: string;
  url: string;
  illustrative: boolean;
  location?: GeoPoint | null;
  entities: string[];
  topics: string[];
  // live-ingestion provenance (absent on seeded demo articles)
  canonicalUrl?: string;
  author?: string;
  language?: string;
  firstDiscoveredAt?: string;
  fullTextAvailable?: boolean;
  connector?: string;
  /** set when the link is a redirect through an aggregator (e.g. "Google News") rather than the publisher's own URL */
  via?: string;
}

export type Category =
  | "AI & models"
  | "Cloud & infrastructure"
  | "Competitors"
  | "Regulation"
  | "Macro & currency"
  | "Security & compliance"
  | "Tools & productivity"
  | "Research"
  | "Markets";

export type Impact = "critical" | "high" | "medium" | "low";
export type Confidence = "high" | "medium" | "low";
export type Relevance = "direct" | "emerging" | "none";
export type Feed = "for-you" | "explore" | "filtered";
export type EffectKind = "challenges" | "pressures" | "supports" | "informs" | "review";
export type RecType = "reconsider" | "improve" | "investigate" | "explore-opportunity" | "monitor";

export interface AssumptionEffect {
  assumptionId: string;
  effect: EffectKind;
  rationale: string; // AI interpretation
  confidence: Confidence;
}

/** Inference only: a bounded chain of knock-on effects that runs through real assumptions and projects. Never evidence. */
export interface SecondOrderChain {
  assumptionId: string; // the first-order assumption the chain starts from
  headline: string;
  confidence: "low" | "medium";
  hops: { consequence: string; mechanism: string; assumptionId?: string; projectKey?: string }[];
}

export interface EvidenceItem {
  kind: "fact" | "internal" | "interpretation" | "recommendation";
  text: string;
  ref?: string; // article id | assumption id | page id
}

export interface RecommendationSeed {
  type: RecType;
  title: string;
  detail: string;
  steps: string[];
  ownerHint?: string;
  assumptionId?: string;
  proposesUpdate?: boolean;
  proposedText?: string; // replacement passage for a proposed document update
  timeframe?: string;
  ifAct?: string;
  ifNot?: string;
  caveats?: string[];
}

export interface QA {
  q: string;
  a: string;
  keywords: string[];
}

/** Curated analysis layer: stands in for an LLM provider in the prototype (clearly labelled seeded). */
export interface EventAnalysis {
  key: string; // cluster signature tag
  category: Category;
  headline: string;
  whatHappened: string;
  whyItMatters: string;
  implications: string[];
  affectedAreas: string[];
  affectedMarkets: string[];
  materiality: number; // 0-100 business impact, independent of coverage volume
  impact: Impact;
  urgencyDays?: number; // days until a linked decision, if any
  decision?: string;
  roleWeights: Partial<Record<RoleId, number>>; // 0-1
  strategicPriority?: 1 | 2 | 3 | 4;
  effects: AssumptionEffect[];
  projects: string[]; // Jira keys
  confidence: Confidence;
  evidenceQuality: "strong" | "moderate" | "limited";
  evidenceNote: string;
  interpretationCaveat?: string;
  recommendations: RecommendationSeed[];
  qa: QA[];
  related: string[]; // other analysis keys
  /** Explore-only: discovery framing */
  discovery?: { why: string; actions: string[] };
  /** relevance override when seeded classification is deliberate */
  relevanceNote?: string;
  /** true when a grounded internal exposure exists (e.g. cost base) so low-confidence pressure still earns For You */
  groundedExposure?: boolean;
  // progressive-disclosure fields (optional on seeded analyses; derived when absent)
  relevance?: Relevance; // engine-set relevance (live analysis); seeded analyses derive it
  /** true for topical Explore-interest events that have no NexusFlow assumption/project connection */
  discoveryOnly?: boolean;
  oneLiner?: string;
  direction?: "positive" | "negative" | "mixed" | "neutral";
  timeHorizon?: string;
  limitations?: string[];
  engine?: string;
  /** LLM-inferred knock-on effects (max 2 chains, 2 hops each), each hop anchored to a real assumption or Jira project. */
  secondOrder?: SecondOrderChain[];
}

export type AnalysisStatus = "analysed" | "insufficient" | "failed" | "filtered";
export type DataOrigin = "demo" | "live";

export interface NewsEvent {
  origin: DataOrigin;
  analysisStatus: AnalysisStatus;
  id: string;
  key: string;
  headline: string;
  summary: string;
  category: Category;
  location: GeoPoint | null;
  affectedMarkets: string[];
  articleIds: string[];
  articleCount: number;
  sourceCount: number;
  publishers: string[];
  firstSeen: string;
  lastUpdated: string;
  impact: Impact;
  materiality: number;
  relevance: Relevance;
  feed: Feed;
  analysis: EventAnalysis;
  duplicatesRemoved: number;
  tags: string[];
}

// ---------- Company intelligence ----------
export type AssumptionStatus = "holding" | "under-pressure" | "broken" | "review-needed";

export interface AssumptionSeed {
  id: string;
  statement: string;
  pageId: string;
  pageTitle: string;
  passage: string; // exact text expected in the source page
  owner: string;
  project: string; // Jira key
  dependency?: string;
  breakCondition?: string;
  baseStatus: AssumptionStatus;
  lastReviewed: string; // page last updated
  triggers: string[];
  kind?: "explicit" | "implicit";
}

export interface ConfluencePage {
  id: string;
  title: string;
  space: string;
  spaceKey: string;
  url: string;
  owner?: string;
  status?: string;
  updated: string;
  version?: number;
}

export interface JiraEpic {
  key: string;
  name: string;
  summary: string;
  status: string;
  owner: string;
  milestone: string;
  milestoneDate?: string;
  prdPageId?: string;
  url: string;
  shelved?: boolean;
}

export interface UpcomingDecision {
  date: string;
  decision: string;
  decider: string;
  epic: string;
  dependsOn: string;
}

// ---------- Integrations ----------
export type ConnState = "connected" | "demo-connected" | "disconnected" | "needs-attention";

export interface IntegrationDef {
  id: string;
  name: string;
  priority: "P0" | "P1" | "P2";
  purpose: string;
  scopes: { scope: string; why: string }[];
  mode: "live-capable" | "demo-only";
}

// ---------- User state / decisions ----------
export type FeedbackKind = "save" | "dismiss" | "irrelevant" | "follow" | "share" | "correct" | "useful" | "agenda" | "assign" | "investigate" | "connect" | "opportunity" | "assess";

export interface FeedbackRecord {
  id: string;
  at: string;
  eventId: string;
  kind: FeedbackKind;
  note?: string;
}

export type ProposalStatus = "proposed" | "approved" | "rejected" | "edited-approved";

export interface DocProposal {
  id: string;
  eventId: string;
  assumptionId: string;
  pageId: string;
  pageTitle: string;
  before: string;
  after: string;
  rationale: string;
  status: ProposalStatus;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  /** set only by the server after a comment was actually created in Confluence */
  posted?: { at: string; commentId: string; url?: string; by: string };
}

export type OwnerResponse = "holds" | "under-review" | "needs-revision" | "incorrect" | "escalate";

export interface OwnerResponseRecord {
  id: string;
  at: string;
  notificationId: string;
  assumptionId: string;
  response: OwnerResponse;
  note?: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  detail?: string;
}

export interface AppState {
  role: RoleId;
  dataMode: DataOrigin;
  feedback: FeedbackRecord[];
  proposals: DocProposal[];
  ownerResponses: OwnerResponseRecord[];
  assumptionOverrides: Record<string, AssumptionStatus>;
  assumptionDecisions: Record<string, string>;
  integrations: Record<string, { state: ConnState; connectedAt?: string; resources?: string[] }>;
  /** per-integration permission choice; effective only if the server also allows it (ATLASSIAN_ALLOW_WRITE) */
  integrationPermissions: Record<string, "read" | "read-comment">;
  profileEdits: Record<string, unknown>;
  corrections: { id: string; at: string; target: string; eventId?: string; note: string; status: "recorded" }[];
  followedTopics: string[];
  audit: AuditEntry[];
  notificationPrefs: { critical: "instant" | "digest"; important: "briefing" | "digest"; emerging: "digest" | "off"; channel: "in-app" | "slack" | "email" };
  readNotifications: string[];
}

export const NOW_ISO = "2026-11-22T04:30:00.000Z"; // fixed demo clock: 22 Nov 2026, 10:00 IST
