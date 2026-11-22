"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { initialState, reduce, type Action } from "@/lib/state";
import { assessAssumptions, type AssumptionView } from "@/lib/pipeline/assumptions";
import { rank, scope, tierOf, type Tier } from "@/lib/pipeline/events";
import type { AppState, Article, AssumptionSeed, ConfluencePage, JiraEpic, NewsEvent, RoleId, UpcomingDecision } from "@/lib/types";
import type { NotificationItem } from "@/lib/pipeline/notifications";

export interface StaticData {
  assumptionSeeds: (AssumptionSeed & { kind: "explicit" | "implicit" })[];
  atlassian: {
    mode: "live" | "snapshot"; site: string; syncedAt: string; error?: string;
    pages: ConfluencePage[]; epics: JiraEpic[]; decisions: UpcomingDecision[];
    verification: Record<string, "snapshot" | "live-verified" | "changed">;
    spaces: { key: string; name: string; pages: number }[];
    write: { available: boolean; reason?: string };
  };
}
export interface ClientData extends StaticData {
  events: NewsEvent[];
  articles: Article[];
  notifications: NotificationItem[];
  pipeline: { ingested: number; duplicates: number; purity: number | null; stats: { forYou: number; explore: number; filtered: number } };
}
type Job = { id: string; status: "running" | "succeeded" | "partial" | "failed"; started_at: string; finished_at: string | null; trigger: string; stats: JobStats; error: string | null };
type JobStats = { phase: string; connectors: Record<string, { status: string; fetched: number; added: number; duplicates: number; error?: string }>; discovered: number; added: number; updated: number; duplicates: number; seen: number; eventsCreated: number; eventsUpdated: number; analysed: number; analysisFailed: number; filtered: number; newNotifications: number; failures: { source: string; error: string }[] };
export interface SourceHealth { lastRun?: { fetched: number; newArticles: number; updated: number; duplicates: number; status: string } | null; totalArticles?: number; id: string; kind: string; name: string; category: string | null; url: string | null; enabled: boolean; state: string; lastAttemptAt: string | null; lastSuccessAt: string | null; lastStatus: string | null; lastError: string | null; consecutiveFailures: number }
export interface Funnel { articles: { total: number; unique: number; duplicates: number }; events: { total: number; priority: number; critical: number; important: number; emerging: number; discovery: number; filtered: number; insufficient: number; failed: number; pending: number } }
export interface RefreshInfo { running: Job | null; last: Job | null; lastSuccess: Job | null; history: Job[]; sources: SourceHealth[]; scheduler: { running: boolean; nextAt: string | null; intervalMs: number }; funnel?: Funnel }

interface Ctx {
  data: ClientData;
  intelLoading: boolean;
  intelError: string | null;
  refresh: RefreshInfo | null;
  refreshJob: Job | null; // job being watched by this tab
  refreshSummary: { job: Job; at: number } | null; // last completed job summary shown to the user
  refreshNow: () => Promise<void>;
  dismissRefreshSummary: () => void;
  reloadIntel: () => Promise<void>;
  reloadState: () => Promise<void>;
  state: AppState;
  hydrated: boolean;
  dispatch: (a: Action) => void;
  assumptions: AssumptionView[];
  eventById: (id: string) => NewsEvent | undefined;
  feedFor: (feed: "for-you" | "explore") => NewsEvent[];
  /** Events of one tier, hidden-by-user excluded, ranked for the current role. Counts shown in the UI come from here, never a different query. */
  tierFeed: (tier: Tier) => NewsEvent[];
  hasFeedback: (eventId: string, kind: string) => boolean;
  toast: (msg: string) => void;
}

const NS = createContext<Ctx | null>(null);
export const useNS = () => {
  const c = useContext(NS);
  if (!c) throw new Error("useNS outside provider");
  return c;
};

export default function Providers({ data: staticData, children }: { data: StaticData; children: React.ReactNode }) {
  const [state, localDispatch] = useReducer((s: AppState, a: Action | { type: "__replace"; state: AppState }) => (a.type === "__replace" ? a.state : reduce(s, a)), initialState());
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [intel, setIntel] = useState<{ events: NewsEvent[]; articles: Article[]; notifications: NotificationItem[]; pipeline: ClientData["pipeline"]; mode: string; aliases?: Record<string, string> } | null>(null);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState<RefreshInfo | null>(null);
  const [refreshJob, setRefreshJob] = useState<Job | null>(null);
  const [refreshSummary, setRefreshSummary] = useState<{ job: Job; at: number } | null>(null);

  useEffect(() => {
    fetch("/api/state").then((r) => r.json()).then((s: AppState) => { localDispatch({ type: "__replace", state: s }); setHydrated(true); }).catch(() => setHydrated(true));
  }, []);

  const dispatch = useCallback((a: Action) => {
    localDispatch(a);
    // Persist in order; the server runs the same reducer.
    queue.current = queue.current.then(() => fetch("/api/state", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) }).catch(() => undefined));
  }, []);

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const mode = state.dataMode;

  // One watcher follows whichever refresh job is running, whoever started it (this tab, the scheduler, another viewer),
  // so the progress is always live and can never get stuck on a stale snapshot. Nothing is called "successful" before the backend says so.
  const watching = useRef<string | null>(null);
  const manualJob = useRef<string | null>(null);
  const reloadRef = useRef<() => Promise<void>>(async () => undefined);
  const watchJob = useCallback(async (jobId: string) => {
    if (watching.current) return;
    watching.current = jobId;
    try {
      for (;;) {
        const j: Job | null = await fetch(`/api/refresh?job=${jobId}`, { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        if (!j) break;
        setRefreshJob(j);
        if (j.status !== "running") {
          await reloadRef.current();
          // A refresh you asked for always reports its outcome; a background one only speaks up if something changed or broke.
          if (manualJob.current === jobId || j.stats.added > 0 || j.stats.failures.length > 0 || j.status === "failed") setRefreshSummary({ job: j, at: Date.now() });
          break;
        }
        await new Promise((res) => setTimeout(res, 1000));
      }
    } finally {
      watching.current = null; manualJob.current = null; setRefreshJob(null);
    }
  }, []);

  const reloadIntel = useCallback(async () => {
    try {
      const r = await fetch(`/api/intel?mode=${mode}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      setIntel({ events: j.events, articles: j.articles, notifications: j.notifications, pipeline: j.pipeline, mode: j.mode, aliases: j.aliases });
      setRefresh(j.refresh);
      setIntelError(null);
      if (j.refresh?.running) void watchJob(j.refresh.running.id);
    } catch (e) {
      setIntelError(e instanceof Error ? e.message : "Failed to load intelligence");
    }
  }, [mode, watchJob]);
  useEffect(() => { reloadRef.current = reloadIntel; }, [reloadIntel]);
  useEffect(() => { if (hydrated) { setIntel(null); void reloadIntel(); } }, [hydrated, reloadIntel]);
  // Passive status poll: picks up scheduled refreshes that start while the page is open.
  useEffect(() => {
    if (!hydrated) return;
    const t = setInterval(async () => {
      try {
        const r: RefreshInfo = await fetch("/api/refresh", { cache: "no-store" }).then((x) => x.json());
        setRefresh(r);
        if (r.running) void watchJob(r.running.id);
      } catch { /* status poll is best-effort */ }
    }, 10000);
    return () => clearInterval(t);
  }, [hydrated, watchJob]);

  const refreshNow = useCallback(async () => {
    if (mode !== "live") return;
    const r = await fetch("/api/refresh", { method: "POST" }).then((x) => x.json());
    setRefreshSummary(null);
    manualJob.current = r.jobId; // joins an already-running job if there is one (requests coalesce)
    await watchJob(r.jobId);
  }, [mode, watchJob]);

  const data: ClientData = useMemo(() => ({
    ...staticData,
    events: intel?.events ?? [], articles: intel?.articles ?? [], notifications: intel?.notifications ?? [],
    pipeline: intel?.pipeline ?? { ingested: 0, duplicates: 0, purity: null, stats: { forYou: 0, explore: 0, filtered: 0 } },
  }), [staticData, intel]);
  const intelLoading = intel === null && !intelError;

  const assumptions = useMemo(() => assessAssumptions(data.assumptionSeeds, data.events, state, data.atlassian.verification), [data, state]);
  const aliases = intel?.aliases;
  const eventById = useCallback((id: string) => data.events.find((e) => e.id === id) ?? data.events.find((e) => e.id === aliases?.[id]), [data.events, aliases]);
  const hasFeedback = useCallback((id: string, kind: string) => state.feedback.some((f) => f.eventId === id && f.kind === kind), [state.feedback]);

  const feedFor = useCallback(
    (feed: "for-you" | "explore") => {
      const hidden = new Set(state.feedback.filter((f) => f.kind === "dismiss" || f.kind === "irrelevant").map((f) => f.eventId));
      const role = state.role as RoleId;
      const list = data.events.filter((e) => e.feed === feed && !hidden.has(e.id));
      if (feed === "for-you") {
        return list
          .filter((e) => (e.analysis.roleWeights[role] ?? 0.1) >= 0.3 || scope(e) === "company-wide")
          .sort((a, b) => rank(b, role).total - rank(a, role).total)
          .slice(0, 10);
      }
      return list.sort((a, b) => (b.analysis.roleWeights[role] ?? 0.1) * 100 + b.materiality * 0.3 - ((a.analysis.roleWeights[role] ?? 0.1) * 100 + a.materiality * 0.3));
    },
    [data.events, state.feedback, state.role],
  );

  const tierFeed = useCallback(
    (tier: Tier) => {
      const hidden = new Set(state.feedback.filter((f) => f.kind === "dismiss" || f.kind === "irrelevant").map((f) => f.eventId));
      const role = state.role as RoleId;
      return data.events.filter((e) => tierOf(e) === tier && !hidden.has(e.id)).sort((a, b) => rank(b, role).total - rank(a, role).total);
    },
    [data.events, state.feedback, state.role],
  );

  const reloadState = useCallback(async () => { const s: AppState = await fetch("/api/state", { cache: "no-store" }).then((r) => r.json()); localDispatch({ type: "__replace", state: s }); }, []);

  const value: Ctx = { reloadState, tierFeed, data, intelLoading, intelError, refresh, refreshJob, refreshSummary, refreshNow, dismissRefreshSummary: () => setRefreshSummary(null), reloadIntel, state, hydrated, dispatch, assumptions, eventById, feedFor, hasFeedback, toast };
  return (
    <NS.Provider value={value}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
      <div className="pointer-events-none fixed bottom-20 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2 md:bottom-6" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="ns-glass pointer-events-auto rounded-full px-4 py-2 text-sm font-medium text-ink shadow-lg">
            {t.msg}
          </div>
        ))}
      </div>
    </NS.Provider>
  );
}
