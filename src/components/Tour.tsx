"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, ListChecks, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNS } from "./Providers";
import { cx } from "./ui";

/**
 * Guided walkthrough for first-time visitors and reviewers. It spotlights the REAL interface (not screenshots), navigates between
 * pages, and explains what each part does and what to check. Auto-starts once per browser; replay from the header; ?tour=1 forces it.
 */
const KEY = "northstar.tour.v1";
export const TOUR_EVENT = "northstar:tour";

type Place = "right" | "left" | "bottom" | "top" | "center";
interface Step {
  id: string; group: string; title: string; body: string[]; tip?: string; path?: string; place?: Place;
  target?: () => HTMLElement | null;
}

const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.getClientRects().length > 0) ?? null;
const byHeading = (text: string, up?: string) => {
  const h = [...document.querySelectorAll<HTMLElement>("h1,h2,h3")].find((x) => x.textContent?.trim().startsWith(text));
  return (up ? (h?.closest(up) as HTMLElement | null) : h?.nextElementSibling) as HTMLElement | null;
};

function buildSteps(storyId: string | null): Step[] {
  const steps: Step[] = [
    { id: "welcome", group: "Welcome", place: "center", path: "/", title: "Welcome to Northstar", body: [
      "Northstar reads the news, connects it to what NexusFlow is actually doing, and recommends what to do next: Discover → Connect → Recommend → Act.",
      "NexusFlow is a fictional demo company. This 2-minute tour spotlights each real part of the app. Use ← → to move, Esc to leave, and replay it any time from the Tour button.",
    ] },
    { id: "nav", group: "Navigation", path: "/", place: "right", target: () => visible('nav[aria-label="Primary"]'), title: "Six sections", body: [
      "For You: what needs the executive's attention today.", "Explore: broader discovery, with the interactive globe.", "Company: what Northstar knows about NexusFlow, with sources.",
      "Actions: proposed document changes and the audit log.", "Alerts: critical and owner notifications, plus briefing previews.", "Settings: integrations, permissions and the news engine.",
    ] },
    { id: "mode", group: "Navigation", path: "/", place: "bottom", target: () => visible('[aria-label="Data source"]'), title: "Live data vs Demo data", body: [
      "Live: articles ingested from real feeds and APIs in the last hours. Demo data: seeded, illustrative stories (including a critical OpenAI price cut) so the full flow is visible even on a quiet news day.",
      "They are never mixed: Demo shows a banner and a “Demo data” badge on every story.",
    ], tip: "Try it: flip to Demo data to see a critical story, then flip back." },
    { id: "role", group: "Navigation", path: "/", place: "bottom", target: () => visible('button[aria-haspopup="listbox"]'), title: "Personalised by executive role", body: [
      "The same events are ranked differently for each leader: the CFO sees FX and margin first, the CTO sees infrastructure and model costs.",
    ], tip: "Try it: switch between CFO and CTO and watch the order change." },
    { id: "refresh", group: "For You", path: "/", place: "bottom", target: () => visible('[data-tour="refresh"]'), title: "Freshness and trust", body: [
      "The server refreshes every 10 minutes by itself. Refresh runs it now, with live progress and a summary of what was found.",
      "“Pipeline health” opens the full picture: articles fetched, duplicates removed, events created, how many were filtered as irrelevant, and each source's health versus how much content it actually yields.",
    ] },
    { id: "filters", group: "For You", path: "/", place: "bottom", target: () => visible('[aria-label="Filter developments"]'), title: "Counts that match what you see", body: [
      "All relevant, Critical, Important and Emerging filter events (not articles). Every number equals the rows listed under it.",
    ] },
    { id: "priority", group: "For You", path: "/", place: "left", target: () => visible('section[aria-label="Priority developments"]'), title: "Priority developments", body: [
      "Each card is the minimum needed to decide whether to dig in: the headline, one sentence on why it matters to NexusFlow, and three separate signals: impact (business), direction, and confidence (evidence).",
      "Source count and recency are shown but never change the impact. Click “View analysis” for the deeper layers.",
    ] },
    { id: "emerging", group: "For You", path: "/", place: "left", target: () => visible('section[aria-label="Emerging developments"]'), title: "Emerging developments", body: [
      "Connected to NexusFlow, but lower in urgency or materiality. They are listed compactly and can be expanded.",
      "Broader topics with no company connection are not mixed in here: they live in Explore. That separation is the relevance gate.",
    ] },
  ];
  if (storyId) {
    const p = `/story/${storyId}`;
    steps.push(
      { id: "story-head", group: "A story", path: p, place: "bottom", target: () => visible("main header"), title: "A story in five seconds", body: ["Headline, a one-line implication, and the three signals. Impact, direction and confidence are deliberately separate: a widely reported story is not automatically a material one."] },
      { id: "story-what", group: "A story", path: p, place: "left", target: () => document.getElementById("what"), title: "1 · What happened (facts)", body: ["Source-attributed facts only, with a link to each original publisher. It says whether a fact is “Verified at source” (primary or regulator) or “Reported by press”, and flags links that go through an aggregator such as Google News."] },
      { id: "story-why", group: "A story", path: p, place: "left", target: () => document.getElementById("why"), title: "2 · Why it matters to NexusFlow", body: ["Interpretation (labelled as such): the business connection, severity, time horizon, the decision it touches, and the strongest links to internal assumptions and projects."] },
      { id: "story-evidence", group: "A story", path: p, place: "left", target: () => document.getElementById("evidence"), title: "3 · Evidence", body: ["Every connection traces to the exact passage in an internal Confluence document (with a link), the external reporting, and the reasoning, with confidence and evidence quality. Click to expand it."], tip: "Check: the quoted passage is verbatim from the source page." },
      { id: "story-act", group: "A story", path: p, place: "left", target: () => document.getElementById("act"), title: "4 · What should we do?", body: [
        "A recommendation only when one is justified, with owner, timeframe, and what happens if you act or don't.",
        "“Generate proposed update” shows a word-level diff to approve, edit or reject. Approval only records your decision; posting a labelled comment to Confluence is a separate, optional step that is off by default. Page bodies are never edited.",
      ] },
      { id: "story-method", group: "A story", path: p, place: "left", target: () => document.getElementById("method"), title: "Limitations, in plain sight", body: ["Each analysis states what it could not see: headlines and snippets only, rule-based reasoning unless an LLM is configured, and the sync state of the internal documents."] },
    );
  }
  steps.push(
    { id: "globe", group: "Explore", path: "/explore", place: "left", target: () => (document.querySelector('[role="img"][aria-label^="Interactive 3D globe"]')?.closest(".rounded-\\[28px\\]") as HTMLElement | null), title: "The interactive globe", body: [
      "Drag to rotate, scroll to zoom, click a marker or a country. Each marker is one clustered event, not one article.",
      "Colour and core size show business impact; the outer ring shows coverage volume; brightness shows recency. Only critical events pulse. Arcs show affected markets, which are separate from where it happened.",
    ], tip: "Try it: click a marker to open its event panel." },
    { id: "explore-filters", group: "Explore", path: "/explore", place: "bottom", target: () => visible('[aria-label="Topic filter"]'), title: "Filters and discoveries", body: ["Filter by topic, impact and date. Below the globe are role-relevant discoveries with no NexusFlow connection: technology, research, regulation and tools worth a look."] },
    { id: "company", group: "Company", path: "/company", place: "bottom", target: () => visible('[role="tablist"]'), title: "What Northstar knows", body: ["Profile: editable by you, and never silently changed. Assumptions: each with its exact source passage, owner and status. Projects: Jira epics. Documents: the Confluence pages.", "A badge says whether this data is a synced snapshot or live."] },
    { id: "actions", group: "Actions", path: "/actions", place: "bottom", target: () => visible('[role="tablist"]'), title: "Proposed, never imposed", body: ["Proposed document updates awaiting your decision, all recommendations, assigned actions, your corrections, and the audit log of every consequential action."] },
    { id: "alerts", group: "Alerts", path: "/notifications", place: "bottom", target: () => visible('[role="tablist"]'), title: "Proactive, not noisy", body: ["Critical interrupts; important waits for the briefing; emerging never interrupts. Owner requests show what an assumption owner would receive and let you record their response. The briefing preview is a demo: nothing is sent."] },
    { id: "integrations", group: "Settings", path: "/settings", place: "top", target: () => byHeading("Integrations"), title: "Integrations and permissions", body: ["Confluence and Jira are read-only by default. Slack, email and Drive are clearly labelled “Demo connection” and never pretend to be live.", "The Confluence permission level can allow approved proposals to be posted as comments, but only if the server also permits it."] },
    { id: "engine", group: "Settings", path: "/settings", place: "top", target: () => byHeading("Source engine", ".ns-card"), title: "The news engine", body: ["Every source with its health and last error, enable/disable switches, and the job history. Providers that need a key show “Needs credentials” instead of faking a connection."] },
    { id: "finish", group: "Done", place: "center", path: "/", title: "Reviewer quick-check", body: [
      "1. Flip to Demo data and open the OpenAI price-cut story.", "2. Expand Evidence and compare the quoted passage with its Confluence page.", "3. Generate a proposed update, then approve or reject it and see the audit log.",
      "4. On Live, press Refresh, then open Pipeline health.", "5. Click a globe marker in Explore.",
      "Honesty labels to look for: “Demo data”, “Low confidence”, “Needs credentials”, “synced snapshot”, and “via Google News (redirect link)”.",
    ] },
  );
  return steps;
}

export default function Tour() {
  const { tierFeed, hydrated, intelLoading } = useNS();
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [menu, setMenu] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [card, setCard] = useState({ w: 380, h: 300 });
  const cardRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const storyId = useMemo(() => {
    for (const t of ["critical", "important", "emerging", "discovery"] as const) { const e = tierFeed(t)[0]; if (e) return e.id; }
    return null;
  }, [tierFeed]);
  const steps = useMemo(() => buildSteps(storyId), [storyId]);
  const step = steps[Math.min(i, steps.length - 1)];

  const finish = useCallback(() => { try { localStorage.setItem(KEY, "done"); } catch { /* storage may be blocked */ } setOpen(false); setMenu(false); setRect(null); if (location.pathname !== "/") router.push("/"); }, [router]);
  const skip = useCallback(() => { try { localStorage.setItem(KEY, "done"); } catch { /* ignore */ } setOpen(false); setMenu(false); setRect(null); }, []);

  // Start: first visit (once data is ready), ?tour=1, or the header button.
  useEffect(() => {
    const start = (e?: Event) => { setI(Math.max(0, Number((e as CustomEvent | undefined)?.detail ?? 0))); setMenu(false); setOpen(true); };
    window.addEventListener(TOUR_EVENT, start);
    return () => window.removeEventListener(TOUR_EVENT, start);
  }, []);
  useEffect(() => {
    if (!hydrated || intelLoading || open) return;
    const q = new URLSearchParams(location.search).get("tour");
    let seen = false; try { seen = localStorage.getItem(KEY) === "done"; } catch { /* treat as unseen */ }
    if (q === "0") return;
    if ((q === "1" || !seen) && location.pathname === "/") { const t = setTimeout(() => { setI(0); setOpen(true); }, 700); return () => clearTimeout(t); }
  }, [hydrated, intelLoading, open]);

  // Go to the step's page, wait for its target, then measure it.
  useEffect(() => {
    if (!open || !step) return;
    let cancelled = false;
    setRect(null);
    if (step.path && pathname !== step.path) router.push(step.path);
    const started = Date.now();
    const find = () => {
      if (cancelled) return;
      if (step.path && location.pathname !== step.path) { if (Date.now() - started < 4500) return void setTimeout(find, 120); }
      const el = step.target?.() ?? null;
      if (!el && step.target && Date.now() - started < 3500) return void setTimeout(find, 120);
      if (!el) { setRect(null); return; }
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      setTimeout(() => !cancelled && setRect(el.getBoundingClientRect()), reduce ? 0 : 380);
      const upd = () => !cancelled && setRect(el.getBoundingClientRect());
      window.addEventListener("resize", upd); window.addEventListener("scroll", upd, true);
      cleanup = () => { window.removeEventListener("resize", upd); window.removeEventListener("scroll", upd, true); };
    };
    let cleanup = () => undefined as void;
    const t = setTimeout(find, step.path && pathname !== step.path ? 250 : 50);
    return () => { cancelled = true; clearTimeout(t); cleanup(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i, steps.length]);

  useEffect(() => { if (open && cardRef.current) { const b = cardRef.current.getBoundingClientRect(); setCard({ w: b.width, h: b.height }); cardRef.current.focus(); } }, [open, i, menu, rect]);

  const next = useCallback(() => (i >= steps.length - 1 ? finish() : setI((x) => x + 1)), [i, steps.length, finish]);
  const back = useCallback(() => setI((x) => Math.max(0, x - 1)), []);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") skip(); else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); next(); } else if (e.key === "ArrowLeft") back(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, next, back, skip]);

  if (!mounted || !open || !step) return null;

  // Card placement: preferred side, else the side with room, else a viewport corner. Always clamped on-screen.
  const vw = window.innerWidth, vh = window.innerHeight, pad = 14, gap = 18;
  let style: React.CSSProperties;
  const center = step.place === "center" || !rect;
  // Computed coordinates, not a CSS transform: the entrance animation owns `transform`, which would silently undo a translate(-50%).
  if (center) style = { left: Math.max(pad, (vw - card.w) / 2), top: Math.max(pad, (vh - card.h) / 2) };
  else {
    const r = rect!;
    const fits: Record<Exclude<Place, "center">, boolean> = { right: r.right + gap + card.w + pad < vw, left: r.left - gap - card.w > pad, bottom: r.bottom + gap + card.h + pad < vh, top: r.top - gap - card.h > pad };
    const order = [step.place as Exclude<Place, "center">, "right", "left", "bottom", "top"].filter(Boolean) as Exclude<Place, "center">[];
    const side = order.find((s) => fits[s]);
    const clampX = (x: number) => Math.min(Math.max(pad, x), vw - card.w - pad);
    const clampY = (y: number) => Math.min(Math.max(pad, y), vh - card.h - pad);
    if (side === "right") style = { left: r.right + gap, top: clampY(r.top) };
    else if (side === "left") style = { left: r.left - gap - card.w, top: clampY(r.top) };
    else if (side === "bottom") style = { left: clampX(r.left), top: r.bottom + gap };
    else if (side === "top") style = { left: clampX(r.left), top: r.top - gap - card.h };
    else style = { right: 24, bottom: 24 };
  }

  const progress = ((i + 1) / steps.length) * 100;
  return createPortal(
    <div className="fixed inset-0 z-[200]" role="presentation">
      {/* Blocks interaction with the page underneath while the tour is open */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      {rect && step.place !== "center" ? (
        <motion.div aria-hidden className="pointer-events-none fixed rounded-[20px] ring-2 ring-white/90"
          initial={false} animate={{ top: rect.top - 8, left: rect.left - 8, width: rect.width + 16, height: rect.height + 16 }}
          transition={reduce ? { duration: 0 } : { type: "spring", damping: 30, stiffness: 260 }}
          style={{ boxShadow: "0 0 0 9999px rgba(23,35,59,0.58), 0 0 0 4px rgba(53,103,246,0.55)" }} />
      ) : (
        <div aria-hidden className="pointer-events-none fixed inset-0 bg-[#17233b]/60 backdrop-blur-[2px]" />
      )}
      <AnimatePresence mode="wait">
        <motion.div key={step.id + menu} ref={cardRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-title"
          initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduce ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.22 }}
          className="ns-scroll fixed max-h-[calc(100vh-28px)] w-[min(380px,calc(100vw-28px))] overflow-y-auto rounded-[22px] border border-white/80 bg-white p-5 shadow-[0_24px_70px_rgba(23,35,59,0.35)] outline-none" style={style}>
          <div className="mb-3 h-1 overflow-hidden rounded-full bg-[#e9effa]"><motion.div className="h-1 rounded-full bg-gradient-to-r from-cyan to-cobalt" animate={{ width: `${progress}%` }} transition={{ duration: reduce ? 0 : 0.35 }} /></div>
          <div className="mb-1 flex items-center justify-between">
            <span className="ns-eyebrow">{step.group} · {i + 1} of {steps.length}</span>
            <button onClick={skip} aria-label="Close tour" className="rounded-full p-1 text-muted hover:bg-soft hover:text-ink"><X size={16} /></button>
          </div>
          {menu ? (
            <>
              <h2 id="tour-title" className="text-[17px] font-semibold">Jump to a step</h2>
              <ul className="ns-scroll mt-2 max-h-[300px] space-y-0.5 overflow-y-auto pr-1">
                {steps.map((s, idx) => (
                  <li key={s.id}><button onClick={() => { setI(idx); setMenu(false); }} className={cx("flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-soft", idx === i && "bg-soft font-semibold")}>
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#eef3fb] text-[10px] font-bold text-muted">{idx < i ? <Check size={11} /> : idx + 1}</span><span className="min-w-0 truncate"><span className="text-muted">{s.group} · </span>{s.title}</span></button></li>
                ))}
              </ul>
              <button onClick={() => setMenu(false)} className="mt-3 text-[13px] font-semibold text-cobalt hover:underline">Back to this step</button>
            </>
          ) : (
            <>
              <h2 id="tour-title" className="text-[19px] font-semibold leading-snug tracking-[-0.01em]">{step.title}</h2>
              <div className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-[#2b3a57]">{step.body.map((b, k) => <p key={k}>{b}</p>)}</div>
              {step.tip && <p className="mt-3 rounded-xl bg-soft px-3 py-2 text-[12.5px] font-semibold text-deep">{step.tip}</p>}
              <div className="mt-4 flex items-center justify-between gap-2">
                <button onClick={() => setMenu(true)} className="inline-flex items-center gap-1.5 rounded-[10px] px-2 py-2 text-[12.5px] font-semibold text-muted hover:bg-soft hover:text-ink"><ListChecks size={14} />Steps</button>
                <div className="flex items-center gap-2">
                  {i > 0 && <button onClick={back} className="inline-flex items-center gap-1 rounded-[10px] border border-line px-3 py-2 text-[13px] font-semibold hover:border-cobalt"><ArrowLeft size={14} />Back</button>}
                  <button onClick={next} className="inline-flex items-center gap-1.5 rounded-[10px] bg-cobalt px-4 py-2 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(53,103,246,0.3)] hover:bg-deep">{i >= steps.length - 1 ? "Finish" : "Next"}{i < steps.length - 1 && <ArrowRight size={14} />}</button>
                </div>
              </div>
              {i === 0 && <button onClick={skip} className="mt-2 w-full text-center text-[12px] font-semibold text-muted hover:text-ink">Skip the tour</button>}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body,
  );
}
