import type { AssumptionStatus, NewsEvent, AssumptionSeed, AppState, EffectKind } from "../types";

export interface AssumptionView extends AssumptionSeed {
  kind: "explicit" | "implicit";
  assessedStatus: AssumptionStatus; // Northstar's assessment (AI)
  effectiveStatus: AssumptionStatus; // after human decision
  humanDecision?: string;
  evidence: { eventId: string; headline: string; effect: EffectKind; rationale: string; confidence: string }[];
  passageVerified: "snapshot" | "live-verified" | "changed";
}

/** Assess assumption status from event effects. Source facts and human decisions are stored separately. */
export function assessAssumptions(
  seeds: (AssumptionSeed & { kind?: "explicit" | "implicit" })[],
  events: NewsEvent[],
  state: Pick<AppState, "assumptionOverrides" | "assumptionDecisions">,
  verification: Record<string, "snapshot" | "live-verified" | "changed"> = {},
): AssumptionView[] {
  return seeds.map((s) => {
    const evidence = events
      .filter((e) => e.feed !== "filtered")
      .flatMap((e) =>
        e.analysis.effects
          .filter((x) => x.assumptionId === s.id)
          .map((x) => ({ eventId: e.id, headline: e.headline, effect: x.effect, rationale: x.rationale, confidence: x.confidence })),
      );
    let assessed: AssumptionStatus = s.baseStatus;
    for (const ev of evidence) {
      if (ev.effect === "challenges") assessed = ev.confidence === "high" ? "broken" : "under-pressure";
      else if (ev.effect === "pressures" && assessed !== "broken") assessed = "under-pressure";
      else if (ev.effect === "supports" && assessed === "review-needed" && ev.confidence === "high") assessed = "holding";
    }
    const verified = verification[s.id] ?? "snapshot";
    if (verified === "changed") assessed = "review-needed";
    return {
      ...s,
      kind: s.kind ?? "explicit",
      assessedStatus: assessed,
      effectiveStatus: state.assumptionOverrides[s.id] ?? assessed,
      humanDecision: state.assumptionDecisions[s.id],
      evidence,
      passageVerified: verified,
    };
  });
}

export const STATUS_LABEL: Record<AssumptionStatus, string> = {
  holding: "Holding",
  "under-pressure": "Under pressure",
  broken: "Broken",
  "review-needed": "Review needed",
};
