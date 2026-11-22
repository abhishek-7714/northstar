import type { DocProposal } from "../types";

/**
 * Confluence write-back. Deliberately narrow:
 *  - it only ever creates a FOOTER COMMENT on the source page; it never edits a page body;
 *  - the comment says plainly that it was proposed by Northstar (AI) and approved by a named person;
 *  - it needs an approved proposal, an explicit server flag (ATLASSIAN_ALLOW_WRITE=true) AND the per-integration permission in the app;
 *  - in production it also requires a login (NORTHSTAR_ACCESS_PASSWORD) or an explicit NORTHSTAR_ALLOW_OPEN_WRITE=true, so an open instance cannot post with your token by accident.
 * STATUS: verified against a local mock of the Confluence v2 API; UNVERIFIED against the real site (no token available when built).
 */
export interface WriteCapability { available: boolean; reason?: string }

export function writeCapability(env: NodeJS.ProcessEnv = process.env): WriteCapability {
  if (!env.ATLASSIAN_BASE_URL || !env.ATLASSIAN_EMAIL || !env.ATLASSIAN_API_TOKEN) return { available: false, reason: "No Atlassian credentials are configured on the server, so Northstar is read-only (snapshot mode)." };
  if (env.ATLASSIAN_ALLOW_WRITE !== "true") return { available: false, reason: "Write-back is switched off on the server. Set ATLASSIAN_ALLOW_WRITE=true to allow approved proposals to be posted as comments." };
  // The data here is a demo, but the write token is real: without a login, anyone with the URL could post comments to your Atlassian as you.
  if (env.NODE_ENV === "production" && !env.NORTHSTAR_ACCESS_PASSWORD && env.NORTHSTAR_ALLOW_OPEN_WRITE !== "true") return { available: false, reason: "Write-back is refused on a public deployment with no login, because anyone with the URL could post comments to Atlassian using your token. Set NORTHSTAR_ACCESS_PASSWORD (or NORTHSTAR_ALLOW_OPEN_WRITE=true to accept that)." };
  return { available: true };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The exact text that would be posted. The UI shows this before anything is sent. */
export function buildCommentHtml(p: Pick<DocProposal, "before" | "after" | "rationale" | "decidedAt" | "status">, approver: string, appUrl?: string): string {
  const date = new Date(p.decidedAt ?? Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return [
    `<p><strong>Proposed by Northstar (AI), approved by ${esc(approver)} on ${date}${p.status === "edited-approved" ? " (wording edited by the approver)" : ""}.</strong></p>`,
    `<p>This is a suggestion for the page owner. The page itself has not been changed.</p>`,
    `<p><strong>Current passage</strong></p><blockquote><p>${esc(p.before)}</p></blockquote>`,
    `<p><strong>Proposed wording</strong></p><blockquote><p>${esc(p.after)}</p></blockquote>`,
    `<p><em>Why:</em> ${esc(p.rationale)}</p>`,
    appUrl ? `<p><em>Source analysis:</em> ${esc(appUrl)}</p>` : "",
  ].join("");
}

export class WriteError extends Error {
  constructor(public code: "not-approved" | "already-posted" | "disabled" | "permission" | "not-found" | "upstream" | "network", message: string) { super(message); }
}

export async function postApprovedProposal(p: DocProposal, approver: string, opts: { env?: NodeJS.ProcessEnv; appUrl?: string } = {}): Promise<{ commentId: string; url?: string }> {
  const env = opts.env ?? process.env;
  if (p.status !== "approved" && p.status !== "edited-approved") throw new WriteError("not-approved", "Only an approved proposal can be posted.");
  if (p.posted) throw new WriteError("already-posted", "This proposal was already posted as a comment.");
  const cap = writeCapability(env);
  if (!cap.available) throw new WriteError("disabled", cap.reason ?? "Write-back is disabled.");
  const base = env.ATLASSIAN_BASE_URL!.replace(/\/$/, "");
  const auth = "Basic " + Buffer.from(`${env.ATLASSIAN_EMAIL}:${env.ATLASSIAN_API_TOKEN}`).toString("base64");
  let res: Response;
  try {
    res = await fetch(`${base}/wiki/api/v2/footer-comments`, {
      method: "POST", headers: { Authorization: auth, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ pageId: p.pageId, body: { representation: "storage", value: buildCommentHtml(p, approver, opts.appUrl) } }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) { throw new WriteError("network", `Could not reach Atlassian: ${e instanceof Error ? e.message : String(e)}`); }
  if (res.status === 401 || res.status === 403) throw new WriteError("permission", `Atlassian refused the request (HTTP ${res.status}). The service account needs permission to add comments in this space.`);
  if (res.status === 404) throw new WriteError("not-found", "The Confluence page no longer exists or is not visible to the service account.");
  if (!res.ok) throw new WriteError("upstream", `Atlassian returned HTTP ${res.status}.`);
  const j = (await res.json()) as { id?: string; _links?: { webui?: string } };
  if (!j.id) throw new WriteError("upstream", "Atlassian accepted the request but returned no comment id, so it was not recorded as posted.");
  return { commentId: String(j.id), url: j._links?.webui ? `${base}/wiki${j._links.webui}` : `${base}/wiki/pages/viewpage.action?pageId=${p.pageId}&focusedCommentId=${j.id}` };
}
