import type { AppState, AssumptionStatus, AuditEntry, ConnState, DocProposal, FeedbackKind, OwnerResponse, RoleId } from "./types";
import { NOW_ISO } from "./types";

/** Shared reducer: runs optimistically in the browser and authoritatively on the server (persisted to .data/state.json). */

export const initialState = (): AppState => ({
  role: "ceo",
  dataMode: "live",
  feedback: [],
  proposals: [],
  ownerResponses: [],
  assumptionOverrides: {},
  assumptionDecisions: {},
  integrations: {
    confluence: { state: "connected" },
    jira: { state: "connected" },
    slack: { state: "disconnected" },
    email: { state: "disconnected" },
    gdrive: { state: "disconnected" },
    m365: { state: "disconnected" },
  },
  integrationPermissions: { confluence: "read" },
  profileEdits: {},
  corrections: [],
  followedTopics: [],
  audit: [],
  notificationPrefs: { critical: "instant", important: "briefing", emerging: "digest", channel: "in-app" },
  readNotifications: [],
});

export type Action =
  | { type: "setRole"; role: RoleId }
  | { type: "setMode"; mode: "live" | "demo" }
  | { type: "feedback"; eventId: string; kind: FeedbackKind; note?: string }
  | { type: "undoFeedback"; eventId: string; kind: FeedbackKind }
  | { type: "createProposal"; proposal: Omit<DocProposal, "status" | "createdAt"> }
  | { type: "decideProposal"; id: string; decision: "approved" | "rejected" | "edited-approved"; after?: string }
  | { type: "ownerRespond"; notificationId: string; assumptionId: string; response: OwnerResponse; note?: string }
  | { type: "correct"; target: string; eventId?: string; note: string }
  | { type: "follow"; topic: string; on: boolean }
  | { type: "integration"; id: string; state: ConnState; resources?: string[] }
  | { type: "prefs"; prefs: Partial<AppState["notificationPrefs"]> }
  | { type: "read"; ids: string[] }
  | { type: "profileEdit"; field: string; value: unknown }
  | { type: "profileReset"; field: string }
  | { type: "setPermission"; id: string; permission: "read" | "read-comment" }
  | { type: "proposalPosted"; id: string; commentId: string; url?: string }
  | { type: "reset" };

/** Actions the browser may never send: they record facts only the server can establish. */
export const SERVER_ONLY_ACTIONS: Action["type"][] = ["proposalPosted"];

const nowIso = () => new Date().toISOString();
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;
const audit = (s: AppState, actor: string, action: string, target: string, detail?: string): AuditEntry[] => [
  { id: uid("au"), at: nowIso(), actor, action, target, detail },
  ...s.audit,
];

const RESPONSE_STATUS: Partial<Record<OwnerResponse, AssumptionStatus>> = {
  holds: "holding",
  "under-review": "review-needed",
  "needs-revision": "review-needed",
};

export function reduce(s: AppState, a: Action): AppState {
  switch (a.type) {
    case "setRole":
      return { ...s, role: a.role };
    case "setMode":
      return { ...s, dataMode: a.mode };
    case "feedback": {
      const rec = { id: uid("fb"), at: nowIso(), eventId: a.eventId, kind: a.kind, note: a.note };
      return { ...s, feedback: [rec, ...s.feedback], audit: audit(s, "You", `feedback:${a.kind}`, a.eventId, a.note) };
    }
    case "undoFeedback":
      return { ...s, feedback: s.feedback.filter((f) => !(f.eventId === a.eventId && f.kind === a.kind)) };
    case "createProposal": {
      if (s.proposals.some((p) => p.eventId === a.proposal.eventId && p.assumptionId === a.proposal.assumptionId && p.status === "proposed")) return s;
      const p: DocProposal = { ...a.proposal, status: "proposed", createdAt: nowIso() };
      return { ...s, proposals: [p, ...s.proposals], audit: audit(s, "Northstar", "proposal:created", p.pageTitle, "Draft only. Nothing written to Confluence.") };
    }
    case "decideProposal": {
      const proposals = s.proposals.map((p) =>
        p.id === a.id ? { ...p, status: a.decision, after: a.after ?? p.after, decidedAt: nowIso(), decidedBy: "You" } : p,
      );
      const p = proposals.find((x) => x.id === a.id)!;
      const feedback = [
        { id: uid("fb"), at: nowIso(), eventId: p.eventId, kind: "useful" as FeedbackKind, note: `Outcome: proposal ${a.decision}` },
        ...s.feedback,
      ];
      // A human decision is recorded separately from Northstar's assessment; approval marks the assumption as revised-by-human.
      const decisions = { ...s.assumptionDecisions };
      const overrides = { ...s.assumptionOverrides };
      if (a.decision !== "rejected") {
        decisions[p.assumptionId] = `Update approved ${new Date().toLocaleDateString("en-GB")}: ${p.pageTitle}`;
        overrides[p.assumptionId] = "review-needed";
      } else {
        decisions[p.assumptionId] = `Proposed update rejected ${new Date().toLocaleDateString("en-GB")}`;
      }
      return {
        ...s, proposals, feedback, assumptionDecisions: decisions, assumptionOverrides: overrides,
        audit: audit(s, "You", `proposal:${a.decision}`, p.pageTitle, "Recorded in Northstar. Confluence is read-only in this prototype; no write was made."),
      };
    }
    case "ownerRespond": {
      const rec = { id: uid("or"), at: nowIso(), notificationId: a.notificationId, assumptionId: a.assumptionId, response: a.response, note: a.note };
      const overrides = { ...s.assumptionOverrides };
      const st = RESPONSE_STATUS[a.response];
      if (st) overrides[a.assumptionId] = st;
      return {
        ...s, ownerResponses: [rec, ...s.ownerResponses.filter((r) => r.notificationId !== a.notificationId)], assumptionOverrides: overrides,
        audit: audit(s, "Owner (demo)", `owner-response:${a.response}`, a.assumptionId, a.note),
      };
    }
    case "correct": {
      const c = { id: uid("co"), at: nowIso(), target: a.target, eventId: a.eventId, note: a.note, status: "recorded" as const };
      return { ...s, corrections: [c, ...s.corrections], audit: audit(s, "You", `correction:${a.target}`, a.eventId ?? "company", a.note) };
    }
    case "follow":
      return {
        ...s,
        followedTopics: a.on ? [...new Set([...s.followedTopics, a.topic])] : s.followedTopics.filter((t) => t !== a.topic),
        audit: audit(s, "You", a.on ? "follow" : "unfollow", a.topic),
      };
    case "integration":
      return {
        ...s,
        integrations: { ...s.integrations, [a.id]: { state: a.state, connectedAt: a.state === "disconnected" ? undefined : nowIso(), resources: a.resources } },
        audit: audit(s, "You", a.state === "disconnected" ? "integration:disconnect" : "integration:connect", a.id, a.state === "demo-connected" ? "Demo connection" : undefined),
      };
    case "prefs":
      return { ...s, notificationPrefs: { ...s.notificationPrefs, ...a.prefs }, audit: audit(s, "You", "notification-prefs", "settings") };
    case "read":
      return { ...s, readNotifications: [...new Set([...s.readNotifications, ...a.ids])] };
    case "profileEdit":
      return { ...s, profileEdits: { ...s.profileEdits, [a.field]: a.value }, audit: audit(s, "You", "profile:edit", a.field) };
    case "profileReset": {
      const { [a.field]: _removed, ...rest } = s.profileEdits;
      void _removed;
      return { ...s, profileEdits: rest, audit: audit(s, "You", "profile:reset", a.field) };
    }
    case "setPermission":
      return { ...s, integrationPermissions: { ...s.integrationPermissions, [a.id]: a.permission }, audit: audit(s, "You", "integration:permission", a.id, a.permission === "read" ? "Read-only" : "Read + comment on approved proposals") };
    case "proposalPosted": {
      const proposals = s.proposals.map((p) => (p.id === a.id ? { ...p, posted: { at: nowIso(), commentId: a.commentId, url: a.url, by: "Northstar (on your approval)" } } : p));
      const p = proposals.find((x) => x.id === a.id);
      return { ...s, proposals, audit: audit(s, "Northstar", "confluence:comment-posted", p?.pageTitle ?? a.id, `Comment ${a.commentId} created on the page. The page body was not edited.`) };
    }
    case "reset":
      return initialState();
  }
}

export { NOW_ISO };
