import type { NewsEvent, RoleId } from "../types";
import { ASSUMPTIONS, ROLES } from "../seed/company";

export type Tier = "critical" | "important" | "emerging";

export interface NotificationItem {
  id: string;
  tier: Tier;
  audience: "me" | "owner";
  to: string; // person name
  toRole?: RoleId;
  eventId: string;
  assumptionId?: string;
  title: string;
  body: string;
  requestedResponse?: boolean;
  at: string;
}

const personRole = (name: string) => ROLES.find((r) => r.person === name)?.id;

/**
 * Notification policy (anti-fatigue):
 *  - Critical: critical-impact AND direct relevance -> immediate, to the decision owners.
 *  - Important: direct relevance -> next briefing / in-app.
 *  - Emerging: explore items -> digest only, never interrupts.
 *  - Owners are only pinged when one of their assumptions is challenged or pressured (not for supportive evidence).
 *  - One notification per (owner, event): multiple assumptions are grouped.
 */
export function generateNotifications(events: NewsEvent[]): NotificationItem[] {
  const out: NotificationItem[] = [];
  for (const e of events) {
    if (e.feed === "filtered") continue;
    const tier: Tier = e.feed === "for-you" ? (e.impact === "critical" ? "critical" : "important") : "emerging";
    out.push({
      id: `n-me-${e.id}`, tier, audience: "me", to: "You", eventId: e.id,
      title: e.headline,
      body: tier === "critical" ? `Critical: ${e.analysis.whyItMatters.split(". ")[0]}.` : e.summary,
      at: e.lastUpdated,
    });
    const pressured = e.analysis.effects.filter((x) => x.effect === "challenges" || x.effect === "pressures");
    const byOwner = new Map<string, typeof pressured>();
    for (const eff of pressured) {
      const a = ASSUMPTIONS.find((x) => x.id === eff.assumptionId);
      if (!a) continue;
      byOwner.set(a.owner, [...(byOwner.get(a.owner) ?? []), eff]);
    }
    for (const [owner, effs] of byOwner) {
      const first = effs[0];
      const a = ASSUMPTIONS.find((x) => x.id === first.assumptionId)!;
      out.push({
        id: `n-owner-${e.id}-${owner.replace(/\s/g, "")}`, tier: tier === "emerging" ? "important" : tier, audience: "owner",
        to: owner, toRole: personRole(owner), eventId: e.id, assumptionId: first.assumptionId, requestedResponse: true,
        title: `Assumption under pressure: ${a.statement}`,
        body: `${effs.length > 1 ? `${effs.length} of your assumptions are affected. ` : ""}${first.rationale}`,
        at: e.lastUpdated,
      });
    }
  }
  return out.sort((a, b) => +new Date(b.at) - +new Date(a.at));
}
