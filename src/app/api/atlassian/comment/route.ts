import { NextResponse } from "next/server";
import { z } from "zod";
import { applyAction, loadState } from "@/lib/server-state";
import { postApprovedProposal, WriteError } from "@/lib/integrations/atlassian-write";
import { ROLE_BY_ID } from "@/lib/seed/company";

export const dynamic = "force-dynamic";
const inflight = new Set<string>(); // a double click must not post twice

/** POST { proposalId }: posts ONE footer comment for an approved proposal. Never edits a page body. */
export async function POST(req: Request) {
  const body = z.object({ proposalId: z.string() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const id = body.data.proposalId;
  if (inflight.has(id)) return NextResponse.json({ error: "A post for this proposal is already in progress." }, { status: 409 });
  inflight.add(id);
  try {
    // The proposal, its approval and the permission are all read from the server's own state, never trusted from the request.
    const state = await loadState();
    const p = state.proposals.find((x) => x.id === id);
    if (!p) return NextResponse.json({ error: "Unknown proposal" }, { status: 404 });
    if (state.integrationPermissions.confluence !== "read-comment") return NextResponse.json({ error: "The Confluence integration is set to read-only. Change it under Settings → Integrations." }, { status: 403 });
    const approver = ROLE_BY_ID[state.role]?.person ?? "an executive";
    const origin = req.headers.get("origin") ?? new URL(req.url).origin;
    const r = await postApprovedProposal(p, approver, { appUrl: `${origin}/story/${p.eventId}` });
    const next = await applyAction({ type: "proposalPosted", id, commentId: r.commentId, url: r.url });
    return NextResponse.json({ ok: true, posted: next.proposals.find((x) => x.id === id)?.posted });
  } catch (e) {
    if (e instanceof WriteError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.code === "disabled" || e.code === "permission" ? 403 : e.code === "already-posted" ? 409 : e.code === "not-approved" ? 400 : 502 });
    return NextResponse.json({ error: "Unexpected error while posting." }, { status: 500 });
  } finally {
    inflight.delete(id);
  }
}
