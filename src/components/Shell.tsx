"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Building2, PlayCircle, ChevronDown, Compass, Globe2, Newspaper, Settings, Sparkles, ListChecks } from "lucide-react";
import { useMemo, useState } from "react";
import { ROLES, ROLE_BY_ID } from "@/lib/seed/company";
import { useNS } from "./Providers";
import { cx } from "./ui";
import Tour, { TOUR_EVENT } from "./Tour";

const NAV = [
  { href: "/", label: "For You", icon: Sparkles },
  { href: "/explore", label: "Explore", icon: Globe2 },
  { href: "/company", label: "Company", icon: Building2 },
  { href: "/actions", label: "Actions", icon: ListChecks },
  { href: "/notifications", label: "Alerts", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { state, dispatch, data } = useNS();
  const [roleOpen, setRoleOpen] = useState(false);
  const role = ROLE_BY_ID[state.role];

  const unread = useMemo(() => {
    const mine = data.notifications.filter((n) => n.audience === "me" && n.tier !== "emerging");
    return mine.filter((n) => !state.readNotifications.includes(n.id)).length;
  }, [data.notifications, state.readNotifications]);

  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/story") : path.startsWith(href));
  const pendingProposals = state.proposals.filter((p) => p.status === "proposed").length;

  return (
    <div className="min-h-screen md:pl-[92px]">
      {/* Desktop rail */}
      <nav aria-label="Primary" className="ns-glass fixed left-3 top-3 bottom-3 z-40 hidden w-[76px] flex-col items-center rounded-[24px] py-4 md:flex">
        <Link href="/" aria-label="Northstar home" className="mb-5 block">
          <Image src="/logo.svg" alt="Northstar" width={38} height={38} priority />
        </Link>
        <div className="flex w-full flex-1 flex-col items-center gap-1.5 px-2">
          {NAV.map((n) => {
            const Icon = n.icon;
            const on = active(n.href);
            const badge = n.href === "/notifications" ? unread : n.href === "/actions" ? pendingProposals : 0;
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={cx("group relative flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-2.5 transition-colors", on ? "bg-cobalt text-white shadow-[0_8px_18px_rgba(53,103,246,0.35)]" : "text-muted hover:bg-soft hover:text-ink")}>
                <Icon size={19} strokeWidth={on ? 2.2 : 1.8} />
                <span className="text-[10px] font-semibold leading-none">{n.label}</span>
                {badge > 0 && <span className="absolute right-2 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-critical px-1 text-[9px] font-bold text-white">{badge}</span>}
              </Link>
            );
          })}
        </div>
        <div className="text-[9px] font-semibold uppercase tracking-wider text-muted/70">Demo</div>
      </nav>

      {/* Top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 py-3 md:px-8 md:pt-5">
        <div className="flex items-center gap-2.5 md:hidden">
          <Image src="/logo.svg" alt="" width={30} height={30} />
          <span className="text-[17px] font-bold tracking-tight">Northstar</span>
        </div>
        <div className="hidden items-center gap-2 text-sm text-muted md:flex">
          <Compass size={15} />
          <span className="font-medium">NexusFlow</span>
          <span className="rounded-full bg-lavender px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#4a43b8]">Fictional demo company</span>
        </div>
        <div className="relative flex items-center gap-2">
          <button onClick={() => window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: 0 }))} className="ns-glass hidden items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold text-deep hover:text-cobalt sm:flex" aria-label="Take the guided tour"><PlayCircle size={15} />Tour</button>
          <div role="radiogroup" aria-label="Data source" className="ns-glass hidden items-center rounded-full p-0.5 text-xs font-semibold sm:flex">
            {([["live", "Live"], ["demo", "Demo data"]] as const).map(([k, l]) => (
              <button key={k} role="radio" aria-checked={state.dataMode === k} onClick={() => dispatch({ type: "setMode", mode: k })} className={cx("rounded-full px-3 py-1.5 transition-colors", state.dataMode === k ? (k === "live" ? "bg-positive text-white" : "bg-[#7a6df0] text-white") : "text-muted hover:text-ink")}>{l}</button>
            ))}
          </div>
          <Link href="/notifications" aria-label={`Notifications, ${unread} unread`} className="ns-glass relative grid h-10 w-10 place-items-center rounded-full text-muted hover:text-ink">
            <Bell size={17} />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-critical ring-2 ring-white" />}
          </Link>
          <button onClick={() => setRoleOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={roleOpen} className="ns-glass flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3 text-left">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-cyan to-cobalt text-xs font-bold text-white">{role.person.split(" ").map((x) => x[0]).join("")}</span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-[13px] font-semibold">{role.person}</span>
              <span className="block text-[11px] text-muted">Viewing as {role.short}</span>
            </span>
            <ChevronDown size={14} className="text-muted" />
          </button>
          <AnimatePresence>
            {roleOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setRoleOpen(false)} />
                <motion.ul role="listbox" aria-label="Switch executive role" initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className="ns-card absolute right-0 top-12 z-50 w-72 p-2">
                  <div className="ns-eyebrow px-3 pb-1 pt-2">Personalise as</div>
                  {ROLES.map((r) => (
                    <li key={r.id} role="option" aria-selected={r.id === state.role}>
                      <button onClick={() => { dispatch({ type: "setRole", role: r.id }); setRoleOpen(false); }} className={cx("flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-soft", r.id === state.role && "bg-soft")}>
                        <span><span className="block font-semibold">{r.person}</span><span className="block text-xs text-muted">{r.title}</span></span>
                        {r.id === state.role && <span className="text-cobalt">●</span>}
                      </button>
                    </li>
                  ))}
                </motion.ul>
              </>
            )}
          </AnimatePresence>
        </div>
      </header>

      {state.dataMode === "demo" && <div className="mx-4 mb-2 rounded-xl bg-lavender px-4 py-2 text-center text-[12.5px] font-semibold text-[#3d3790] md:mx-8">Demo data: seeded, illustrative stories for the fictional NexusFlow, not live news. Switch to Live for real reporting.</div>}
      <main className="px-4 pb-28 pt-2 md:px-8 md:pb-14">
        <motion.div key={path} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-[1280px]">
          {children}
        </motion.div>
      </main>

      {/* Mobile tab bar */}
      <nav aria-label="Primary" className="ns-glass fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-[22px] px-1 py-1.5 md:hidden">
        {NAV.map((n) => {
          const Icon = n.icon;
          const on = active(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={cx("flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-2 text-[10px] font-semibold", on ? "bg-cobalt text-white" : "text-muted")}>
              <Icon size={18} />
              {n.label}
            </Link>
          );
        })}
      </nav>
      <Tour />
    </div>
  );
}

export { Newspaper };
