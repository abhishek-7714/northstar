"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, CalendarPlus, EyeOff, Flag, Share2, ThumbsDown, UserPlus, Bell, BellRing, FileEdit, Check, X, Pencil, ExternalLink } from "lucide-react";
import type { DocProposal, NewsEvent, RecommendationSeed } from "@/lib/types";
import { ROLES } from "@/lib/seed/company";
import { useNS } from "./Providers";
import { Badge, Button, Drawer, Modal, cx, fmtDate, statusTone } from "./ui";
import { STATUS_LABEL } from "@/lib/pipeline/assumptions";
import { ROLE_BY_ID } from "@/lib/seed/company";

/* ---------- word diff (LCS) ---------- */
function diffWords(a: string, b: string) {
  const x = a.split(/(\s+)/), y = b.split(/(\s+)/);
  const m = x.length, n = y.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { t: "same" | "del" | "add"; s: string }[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (x[i] === y[j]) { out.push({ t: "same", s: x[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: "del", s: x[i++] });
    else out.push({ t: "add", s: y[j++] });
  }
  while (i < m) out.push({ t: "del", s: x[i++] });
  while (j < n) out.push({ t: "add", s: y[j++] });
  return out;
}

export function Diff({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => diffWords(before, after), [before, after]);
  return (
    <p className="rounded-xl border border-line bg-[#fbfcff] p-4 text-[14px] leading-7">
      {parts.map((p, i) => (
        <span key={i} className={cx(p.t === "del" && "rounded bg-[#fbe6e9] text-[#b13a4a] line-through decoration-[#d95766]/60", p.t === "add" && "rounded bg-[#e3f6ef] text-[#0f7a59]")}>{p.s}</span>
      ))}
    </p>
  );
}

/* ---------- action bar ---------- */
export function ActionBar({ event, compact }: { event: NewsEvent; compact?: boolean }) {
  const { dispatch, hasFeedback, toast, state } = useNS();
  const [assignOpen, setAssignOpen] = useState(false);
  const [wrongOpen, setWrongOpen] = useState(false);
  const toggle = (kind: "save" | "follow", on: string, off: string) => {
    if (hasFeedback(event.id, kind)) { dispatch({ type: "undoFeedback", eventId: event.id, kind }); toast(off); }
    else { dispatch({ type: "feedback", eventId: event.id, kind }); toast(on); }
  };
  const saved = hasFeedback(event.id, "save");
  const followed = hasFeedback(event.id, "follow");
  const btn = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-soft hover:text-ink";
  return (
    <>
      <div className="flex flex-wrap items-center gap-0.5">
        <button className={cx(btn, saved && "bg-soft text-deep")} onClick={() => toggle("save", "Saved to your briefing shelf", "Removed from saved")} aria-pressed={saved}>
          {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}{!compact && (saved ? "Saved" : "Save")}
        </button>
        <button className={cx(btn, followed && "bg-soft text-deep")} onClick={() => toggle("follow", `Following “${event.category}” developments`, "Unfollowed")} aria-pressed={followed}>
          {followed ? <BellRing size={14} /> : <Bell size={14} />}{!compact && (followed ? "Following" : "Follow")}
        </button>
        <button className={btn} onClick={() => { navigator.clipboard?.writeText(`${location.origin}/story/${event.id}`).catch(() => undefined); dispatch({ type: "feedback", eventId: event.id, kind: "share" }); toast("Story link copied"); }}>
          <Share2 size={14} />{!compact && "Share"}
        </button>
        <button className={btn} onClick={() => setAssignOpen(true)}><UserPlus size={14} />{!compact && "Assign"}</button>
        <button className={btn} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "agenda", note: "Added to leadership meeting agenda" }); toast("Added to the next leadership agenda"); }}>
          <CalendarPlus size={14} />{!compact && "Agenda"}
        </button>
        <span className="mx-1 hidden h-4 w-px bg-line sm:block" />
        <button className={btn} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "dismiss" }); toast("Dismissed. It will not resurface unless it materially changes"); }}><EyeOff size={14} />{!compact && "Dismiss"}</button>
        <button className={btn} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "irrelevant", note: "Marked irrelevant" }); toast("Noted. Northstar will weight similar stories lower"); }}><ThumbsDown size={14} />{!compact && "Not relevant"}</button>
        <button className={btn} onClick={() => setWrongOpen(true)}><Flag size={14} />{!compact && "Correct"}</button>
      </div>
      <AssignModal open={assignOpen} onClose={() => setAssignOpen(false)} event={event} />
      <CorrectModal open={wrongOpen} onClose={() => setWrongOpen(false)} event={event} />
      <span className="sr-only">{state.role}</span>
    </>
  );
}

export function AssignModal({ open, onClose, event }: { open: boolean; onClose: () => void; event: NewsEvent }) {
  const { dispatch, toast } = useNS();
  const [who, setWho] = useState(ROLES[1].person);
  const [note, setNote] = useState("");
  return (
    <Modal open={open} onClose={onClose} title="Assign an action">
      <h3 className="text-lg font-semibold">Assign a follow-up</h3>
      <p className="mt-1 text-sm text-muted">Northstar records the request and notifies the owner. It never acts for them.</p>
      <label className="mt-4 block text-xs font-semibold text-muted">Assign to
        <select value={who} onChange={(e) => setWho(e.target.value)} className="mt-1 w-full rounded-[10px] border border-line bg-white px-3 py-2.5 text-sm text-ink">
          {ROLES.map((r) => <option key={r.id}>{r.person}</option>)}
        </select>
      </label>
      <label className="mt-3 block text-xs font-semibold text-muted">What should they do?
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={event.analysis.recommendations[0]?.title ?? "Review this development"} className="mt-1 w-full rounded-[10px] border border-line px-3 py-2.5 text-sm text-ink" />
      </label>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "assign", note: `${who}: ${note || event.analysis.recommendations[0]?.title || "Review"}` }); toast(`Assigned to ${who}`); onClose(); }}>Assign</Button>
      </div>
    </Modal>
  );
}

export function CorrectModal({ open, onClose, event }: { open: boolean; onClose: () => void; event: NewsEvent }) {
  const { dispatch, toast } = useNS();
  const [target, setTarget] = useState("relevance");
  const [note, setNote] = useState("");
  const targets = [
    ["relevance", "This isn't relevant to us"],
    ["interpretation", "The interpretation is wrong"],
    ["connection", "Wrong internal document or assumption"],
    ["source", "Source quality is poor"],
    ["company-context", "Company context is out of date"],
    ["missed", "Northstar missed something related"],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Correct this insight">
      <h3 className="text-lg font-semibold">Correct this insight</h3>
      <p className="mt-1 text-sm text-muted">Corrections are recorded and improve ranking and matching. They never silently change verified company facts or assumptions.</p>
      <div className="mt-4 grid gap-2">
        {targets.map(([k, l]) => (
          <label key={k} className={cx("flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm", target === k ? "border-cobalt bg-soft" : "border-line")}>
            <input type="radio" name="t" checked={target === k} onChange={() => setTarget(k)} className="accent-[#3567f6]" />{l}
          </label>
        ))}
      </div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="What should Northstar know? (optional)" className="mt-3 w-full rounded-[10px] border border-line px-3 py-2.5 text-sm" />
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={() => { dispatch({ type: "correct", target, eventId: event.id, note: note || targets.find((t) => t[0] === target)![1] }); toast("Correction recorded. Thank you"); onClose(); setNote(""); }}>Submit correction</Button>
      </div>
    </Modal>
  );
}

/* ---------- Assumption chip ---------- */
export function AssumptionChip({ id }: { id: string }) {
  const { assumptions } = useNS();
  const a = assumptions.find((x) => x.id === id);
  if (!a) return null;
  return (
    <Link href={`/company#${a.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:border-cobalt">
      <span className={cx("h-1.5 w-1.5 rounded-full", a.effectiveStatus === "holding" ? "bg-positive" : a.effectiveStatus === "broken" ? "bg-critical" : a.effectiveStatus === "under-pressure" ? "bg-caution" : "bg-[#8d83f5]")} />
      {a.statement.split(" ").slice(0, 6).join(" ")}… · {STATUS_LABEL[a.effectiveStatus]}
    </Link>
  );
}

/* ---------- Confluence hand-off (after approval) ---------- */
function ConfluenceHandoff({ p }: { p: DocProposal }) {
  const { data, state, toast, reloadState } = useNS();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const write = data.atlassian.write;
  const allowed = state.integrationPermissions.confluence === "read-comment";
  const approver = ROLE_BY_ID[state.role].person;
  const copy = () => { navigator.clipboard?.writeText(p.after).catch(() => undefined); toast("Approved wording copied. Paste it into the page yourself"); };
  const post = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/atlassian/comment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ proposalId: p.id }) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Posting failed"); return; }
      toast("Comment posted to Confluence"); await reloadState(); setConfirming(false);
    } catch { setErr("Could not reach the server."); } finally { setBusy(false); }
  };
  if (p.posted) return (
    <div className="rounded-xl border border-[#bfe8d9] bg-[#eefaf5] p-4 text-sm">
      <b>Posted to Confluence as a comment</b> on {fmtDate(p.posted.at)}. The page body was not edited; the owner applies the change.
      {p.posted.url && <a href={p.posted.url} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 font-semibold text-cobalt"><ExternalLink size={13} />Open on Confluence</a>}
    </div>
  );
  return (
    <div className="rounded-xl border border-line p-4 text-sm">
      <div className="mb-1 font-semibold">Hand off to the document owner</div>
      {!write.available ? (
        <p className="text-muted">{write.reason} Until then, copy the approved wording and give it to the owner.</p>
      ) : !allowed ? (
        <p className="text-muted">Confluence is set to <b>read-only</b>. <Link href="/settings" className="font-semibold text-cobalt hover:underline">Allow comments on approved proposals in Settings</Link> to post this.</p>
      ) : confirming ? (
        <div>
          <p className="text-muted">This exact comment will be added to <b className="text-ink">{p.pageTitle}</b>. The page itself is not changed.</p>
          <div className="mt-2 rounded-lg bg-[#f6f9ff] p-3 text-[13px] leading-relaxed">
            <b>Proposed by Northstar (AI), approved by {approver}{p.status === "edited-approved" ? " (wording edited by the approver)" : ""}.</b><br />This is a suggestion for the page owner. The page itself has not been changed.<br />
            <span className="text-muted">Current:</span> “{p.before}”<br /><span className="text-muted">Proposed:</span> “{p.after}”
          </div>
          {err && <p className="mt-2 text-[13px] font-semibold text-critical">{err}</p>}
          <div className="mt-3 flex gap-2"><Button size="sm" onClick={post} disabled={busy}>{busy ? "Posting…" : "Confirm and post comment"}</Button><Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button></div>
        </div>
      ) : (
        <p className="text-muted">Optionally post this as a clearly labelled comment on the source page so the owner sees it where they work.</p>
      )}
      {!confirming && (
        <div className="mt-3 flex flex-wrap gap-2">
          {write.available && allowed && <Button size="sm" onClick={() => setConfirming(true)}>Review and post comment…</Button>}
          <Button size="sm" variant="secondary" onClick={copy}>Copy approved wording</Button>
        </div>
      )}
    </div>
  );
}

/* ---------- Proposal drawer ---------- */
export function ProposalDrawer({ proposalId, onClose }: { proposalId: string | null; onClose: () => void }) {
  const { state, dispatch, toast, data } = useNS();
  const p = state.proposals.find((x) => x.id === proposalId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const page = data.atlassian.pages.find((pg) => pg.id === p?.pageId);
  return (
    <Drawer open={!!p} onClose={() => { setEditing(false); onClose(); }} title="Proposed document update" wide>
      {p && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={p.status === "proposed" ? "amber" : p.status === "rejected" ? "red" : "green"}>
              {p.status === "proposed" ? "Awaiting your decision" : p.status === "rejected" ? "Rejected" : p.status === "edited-approved" ? "Approved with edits" : "Approved"}
            </Badge>
            <Badge tone="lavender">Draft by Northstar (AI)</Badge>
          </div>
          <div>
            <div className="ns-eyebrow mb-1">Target document</div>
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              {p.pageTitle}
              {page && <a href={page.url} target="_blank" rel="noreferrer" className="text-cobalt" aria-label="Open in Confluence"><ExternalLink size={14} /></a>}
            </div>
          </div>
          <div>
            <div className="ns-eyebrow mb-2">Preview of change · deletions in red, additions in green</div>
            {editing ? (
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={7} className="w-full rounded-xl border border-cobalt p-4 text-[14px] leading-7" />
            ) : (
              <Diff before={p.before} after={p.after} />
            )}
          </div>
          <div className="rounded-xl bg-[#f2f0ff] p-4 text-sm leading-relaxed">
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[#4a43b8]">Why Northstar proposes this (AI interpretation)</div>
            {p.rationale}
          </div>
          <div className="rounded-xl border border-dashed border-line p-4 text-xs leading-relaxed text-muted">
            <b className="text-ink">Safety:</b> Nothing is written to Confluence. In this prototype the Atlassian connection is read-only. Approving records your decision and the final text in Northstar&apos;s audit log so the owner can apply it. Northstar never posts AI text as if human-authored.
          </div>
          {p.status === "proposed" ? (
            <div className="flex flex-wrap gap-2">
              {editing ? (
                <>
                  <Button onClick={() => { dispatch({ type: "decideProposal", id: p.id, decision: "edited-approved", after: draft }); toast("Approved with your edits"); setEditing(false); }}><Check size={15} />Approve edited version</Button>
                  <Button variant="ghost" onClick={() => setEditing(false)}>Cancel edit</Button>
                </>
              ) : (
                <>
                  <Button onClick={() => { dispatch({ type: "decideProposal", id: p.id, decision: "approved" }); toast("Approved and recorded"); }}><Check size={15} />Approve</Button>
                  <Button variant="secondary" onClick={() => { setDraft(p.after); setEditing(true); }}><Pencil size={15} />Edit</Button>
                  <Button variant="danger" onClick={() => { dispatch({ type: "decideProposal", id: p.id, decision: "rejected" }); toast("Rejected. Feedback recorded"); }}><X size={15} />Reject</Button>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3"><p className="text-sm text-muted">Decided {p.decidedAt ? fmtDate(p.decidedAt) : ""}. Recorded as outcome feedback and in the audit log.</p>{p.status !== "rejected" && <ConfluenceHandoff p={p} />}</div>
          )}
        </div>
      )}
    </Drawer>
  );
}

/** Create (or reuse) a proposal for a recommendation and return its id. */
export function useProposalCreator() {
  const { state, dispatch, assumptions } = useNS();
  return (event: NewsEvent, rec: RecommendationSeed): string | null => {
    if (!rec.assumptionId || !rec.proposedText) return null;
    const a = assumptions.find((x) => x.id === rec.assumptionId);
    if (!a) return null;
    const existing = state.proposals.find((p) => p.eventId === event.id && p.assumptionId === a.id);
    if (existing) return existing.id;
    const id = `pr-${event.key}-${a.id}`;
    dispatch({
      type: "createProposal",
      proposal: { id, eventId: event.id, assumptionId: a.id, pageId: a.pageId, pageTitle: a.pageTitle, before: a.passage, after: rec.proposedText, rationale: rec.detail } as Omit<DocProposal, "status" | "createdAt">,
    });
    return id;
  };
}

export function GenerateUpdateButton({ event, rec, onOpen, size = "md" }: { event: NewsEvent; rec: RecommendationSeed; onOpen: (id: string) => void; size?: "sm" | "md" }) {
  const create = useProposalCreator();
  const { state } = useNS();
  if (!rec.proposesUpdate) return null;
  const existing = state.proposals.find((p) => p.eventId === event.id && p.assumptionId === rec.assumptionId);
  return (
    <Button size={size} onClick={() => { const id = create(event, rec); if (id) onOpen(id); }}>
      <FileEdit size={size === "sm" ? 13 : 15} />
      {existing ? (existing.status === "proposed" ? "Review proposed update" : "View decision") : "Generate proposed update"}
    </Button>
  );
}

export { statusTone };


/* ---------- Discovery actions (Explore) ---------- */
export function DiscoveryActions({ event }: { event: NewsEvent }) {
  const { dispatch, toast, data, hasFeedback } = useNS();
  const [open, setOpen] = useState<null | "connect" | "opportunity">(null);
  const [epic, setEpic] = useState(data.atlassian.epics.find((e) => !e.shelved)?.key ?? "");
  const [text, setText] = useState("");
  const done = (k: "investigate" | "assess") => hasFeedback(event.id, k);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={done("investigate")} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "investigate", note: "Asked Northstar to investigate" }); toast("Northstar will investigate and report in your next briefing"); }}>{done("investigate") ? "Investigation requested" : "Ask Northstar to investigate"}</Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen("connect")}>Connect to a project</Button>
        <Button size="sm" variant="secondary" disabled={done("assess")} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "assess", note: "Requested productivity assessment" }); toast("Productivity assessment requested"); }}>{done("assess") ? "Assessment requested" : "Request productivity assessment"}</Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen("opportunity")}>Create opportunity</Button>
      </div>
      <Modal open={open === "connect"} onClose={() => setOpen(null)} title="Connect to a project">
        <h3 className="text-lg font-semibold">Connect to a project</h3>
        <p className="mt-1 text-sm text-muted">Links this discovery to a Jira epic so future related developments are tracked against it. No Jira changes are made.</p>
        <select value={epic} onChange={(e) => setEpic(e.target.value)} className="mt-4 w-full rounded-[10px] border border-line px-3 py-2.5 text-sm">
          {data.atlassian.epics.filter((e) => !e.shelved).map((e) => <option key={e.key} value={e.key}>{e.key} · {e.name} ({e.owner})</option>)}
        </select>
        <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(null)}>Cancel</Button><Button onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "connect", note: `Connected to ${epic}` }); toast(`Connected to ${epic}`); setOpen(null); }}>Connect</Button></div>
      </Modal>
      <Modal open={open === "opportunity"} onClose={() => setOpen(null)} title="Create an opportunity">
        <h3 className="text-lg font-semibold">Create an opportunity or proposed assumption</h3>
        <p className="mt-1 text-sm text-muted">Recorded as a proposal for review. It does not become a company assumption until an owner accepts it.</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={`e.g. Evaluate ${event.headline.split(" ").slice(0, 4).join(" ")}…`} className="mt-4 w-full rounded-[10px] border border-line px-3 py-2.5 text-sm" />
        <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(null)}>Cancel</Button><Button onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "opportunity", note: text || event.analysis.recommendations[0]?.title || "Opportunity" }); toast("Opportunity added to Actions"); setOpen(null); setText(""); }}>Create</Button></div>
      </Modal>
    </>
  );
}


/** Decision actions for the "What should we do?" layer. Nothing here executes a consequential action by itself. */
export function StoryActions({ event }: { event: NewsEvent }) {
  const { dispatch, toast, hasFeedback } = useNS();
  const [assignOpen, setAssignOpen] = useState(false);
  const [wrongOpen, setWrongOpen] = useState(false);
  const monitored = hasFeedback(event.id, "follow");
  const b = "inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-white px-3 py-2 text-[13px] font-semibold text-[#2b3a57] transition-colors hover:border-cobalt hover:bg-soft";
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button className={b} onClick={() => setAssignOpen(true)}><UserPlus size={14} />Assign owner</button>
        <button className={b} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "agenda", note: "Added to leadership meeting agenda" }); toast("Added to the next leadership agenda"); }}><CalendarPlus size={14} />Add to agenda</button>
        <button className={cx(b, monitored && "border-cobalt bg-soft text-deep")} aria-pressed={monitored} onClick={() => { if (monitored) { dispatch({ type: "undoFeedback", eventId: event.id, kind: "follow" }); toast("Stopped monitoring"); } else { dispatch({ type: "feedback", eventId: event.id, kind: "follow", note: "Monitor" }); toast("Monitoring. You'll be told if it materially changes"); } }}>{monitored ? <BellRing size={14} /> : <Bell size={14} />}{monitored ? "Monitoring" : "Monitor"}</button>
        <button className={b} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "dismiss" }); toast("Dismissed. It won't resurface unless it materially changes"); }}><EyeOff size={14} />Dismiss</button>
        <button className={b} onClick={() => { dispatch({ type: "feedback", eventId: event.id, kind: "irrelevant", note: "Marked irrelevant" }); toast("Noted. Northstar will weight similar stories lower"); }}><ThumbsDown size={14} />Not relevant</button>
        <button className={b} onClick={() => setWrongOpen(true)}><Flag size={14} />Correct the analysis</button>
      </div>
      <AssignModal open={assignOpen} onClose={() => setAssignOpen(false)} event={event} />
      <CorrectModal open={wrongOpen} onClose={() => setWrongOpen(false)} event={event} />
    </>
  );
}
