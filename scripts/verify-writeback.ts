/**
 * Confluence write-back verification against a LOCAL MOCK of the Confluence v2 comments API (a test harness, not the real site).
 * Proves the guard rails: gating, approval, idempotency, labelling, escaping, error mapping, and that nothing but a footer comment is ever sent.
 */
import http from "http";
import type { DocProposal } from "../src/lib/types";
import { buildCommentHtml, postApprovedProposal, writeCapability, WriteError } from "../src/lib/integrations/atlassian-write";

const calls: { method: string; url: string; body: string; auth: string }[] = [];
let mode: "ok" | "403" | "404" | "noid" = "ok";
const server = http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c));
  req.on("end", () => {
    calls.push({ method: req.method ?? "", url: req.url ?? "", body, auth: req.headers.authorization ?? "" });
    if (mode === "403") return void res.writeHead(403).end();
    if (mode === "404") return void res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(mode === "noid" ? {} : { id: "98765", _links: { webui: "/spaces/NXPROD/pages/196839?focusedCommentId=98765" } }));
  });
});
const results: [boolean, string, string][] = [];
const check = (ok: boolean, name: string, detail = "") => { results.push([ok, name, detail]); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const prop = (over: Partial<DocProposal> = {}): DocProposal => ({ id: "p1", eventId: "ev-x", assumptionId: "A-02", pageId: "196839", pageTitle: "PRD: CostDown", before: "old <b>text</b> & more", after: "new text", rationale: "because \"reasons\"", status: "approved", createdAt: "2026-11-22T00:00:00Z", decidedAt: "2026-11-22T01:00:00Z", ...over });
const expectErr = async (name: string, fn: () => Promise<unknown>, code: string) => { try { await fn(); check(false, name, "no error thrown"); } catch (e) { check(e instanceof WriteError && e.code === code, name, e instanceof WriteError ? `${e.code}` : String(e)); } };

(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const on = { ATLASSIAN_BASE_URL: base, ATLASSIAN_EMAIL: "svc@example.com", ATLASSIAN_API_TOKEN: "tok", ATLASSIAN_ALLOW_WRITE: "true", NODE_ENV: "test" } as unknown as NodeJS.ProcessEnv;

  check(!writeCapability({} as NodeJS.ProcessEnv).available, "1. No credentials → read-only");
  check(!writeCapability({ ...on, ATLASSIAN_ALLOW_WRITE: "false" } as NodeJS.ProcessEnv).available, "2. Credentials but ATLASSIAN_ALLOW_WRITE off → read-only");
  check(!writeCapability({ ...on, NODE_ENV: "production" } as NodeJS.ProcessEnv).available, "3. Production without a login → refused");
  check(writeCapability({ ...on, NODE_ENV: "production", NORTHSTAR_ACCESS_PASSWORD: "x" } as NodeJS.ProcessEnv).available, "3b. Production with a login → allowed");
  check(writeCapability({ ...on, NODE_ENV: "production", NORTHSTAR_ALLOW_OPEN_WRITE: "true" } as NodeJS.ProcessEnv).available, "3c. Production with explicit open-write override → allowed");

  await expectErr("4. Proposal not approved cannot be posted", () => postApprovedProposal(prop({ status: "proposed" }), "Priya Raman", { env: on }), "not-approved");
  await expectErr("4b. Rejected proposal cannot be posted", () => postApprovedProposal(prop({ status: "rejected" }), "Priya Raman", { env: on }), "not-approved");
  await expectErr("5. Disabled capability blocks posting", () => postApprovedProposal(prop(), "Priya Raman", { env: { ...on, ATLASSIAN_ALLOW_WRITE: "false" } as NodeJS.ProcessEnv }), "disabled");
  check(calls.length === 0, "5b. Nothing was sent to Atlassian by any refused attempt", `${calls.length} calls`);
  await expectErr("6. Already-posted proposal is not posted twice", () => postApprovedProposal(prop({ posted: { at: "x", commentId: "1", by: "n" } }), "Priya Raman", { env: on }), "already-posted");

  const r = await postApprovedProposal(prop(), "Priya Raman", { env: on, appUrl: "https://northstar.example/story/ev-x" });
  check(r.commentId === "98765" && !!r.url?.includes("focusedCommentId=98765"), "7. Approved proposal posts and returns the comment id + link", r.url);
  check(calls.length === 1 && calls[0].method === "POST" && calls[0].url === "/wiki/api/v2/footer-comments", "8. Exactly one request, and it is a footer-comment POST (no page edit)", `${calls[0]?.method} ${calls[0]?.url}`);
  check(calls[0].auth.startsWith("Basic "), "8b. Server-side basic auth used (credentials never from the browser)");
  const sent = JSON.parse(calls[0].body);
  check(sent.pageId === "196839" && sent.body.representation === "storage", "9. Targets the proposal's own page");
  check(sent.body.value.includes("Proposed by Northstar (AI), approved by Priya Raman") && sent.body.value.includes("The page itself has not been changed"), "10. Comment is labelled as AI-proposed and human-approved, and says the page is unchanged");
  check(!sent.body.value.includes("<b>text</b>") && sent.body.value.includes("old &lt;b&gt;text&lt;/b&gt; &amp; more"), "11. Content is HTML-escaped (no markup injection)");
  check(buildCommentHtml(prop({ status: "edited-approved" }), "Priya Raman").includes("wording edited by the approver"), "12. Edited approvals are disclosed in the comment");

  mode = "403"; await expectErr("13. Missing comment permission → clear permission error", () => postApprovedProposal(prop(), "P", { env: on }), "permission");
  mode = "404"; await expectErr("14. Deleted/invisible page → not-found error", () => postApprovedProposal(prop(), "P", { env: on }), "not-found");
  mode = "noid"; await expectErr("15. Response without a comment id is NOT treated as success", () => postApprovedProposal(prop(), "P", { env: on }), "upstream");

  const bad = results.filter((x) => !x[0]).length;
  console.log(`\nwrite-back: ${results.length - bad}/${results.length} passed`);
  server.close(); process.exit(bad ? 1 : 0);
})();
