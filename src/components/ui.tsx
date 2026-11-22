"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Confidence, Impact, AssumptionStatus, EvidenceItem } from "@/lib/types";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "blue" | "green" | "amber" | "red" | "lavender"; className?: string }) {
  const tones = {
    neutral: "bg-[#f1f5fb] text-muted",
    blue: "bg-soft text-deep",
    green: "bg-[#e3f6ef] text-[#0f7a59]",
    amber: "bg-[#fdf1dc] text-[#9a6410]",
    red: "bg-[#fbe6e9] text-[#b13a4a]",
    lavender: "bg-lavender text-[#4a43b8]",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export const impactTone = (i: Impact) => (i === "critical" ? "red" : i === "high" ? "amber" : i === "medium" ? "blue" : "neutral") as "red" | "amber" | "blue" | "neutral";
export const impactColor: Record<Impact, string> = { critical: "#d95766", high: "#e5a23b", medium: "#3567f6", low: "#8aa0c8" };

export function ImpactBadge({ impact }: { impact: Impact }) {
  return (
    <Badge tone={impactTone(impact)}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: impactColor[impact] }} />
      {impact[0].toUpperCase() + impact.slice(1)} impact
    </Badge>
  );
}

export function ConfidenceBadge({ level, label = "Confidence" }: { level: Confidence; label?: string }) {
  const tone = level === "high" ? "green" : level === "medium" ? "amber" : "neutral";
  return <Badge tone={tone}>{label}: {level}</Badge>;
}

export const statusTone = (s: AssumptionStatus) => (s === "holding" ? "green" : s === "under-pressure" ? "amber" : s === "broken" ? "red" : "lavender") as "green" | "amber" | "red" | "lavender";

export function Button({
  children, onClick, variant = "primary", size = "md", disabled, className, type = "button", "aria-label": ariaLabel,
}: {
  children: React.ReactNode; onClick?: () => void; variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md"; disabled?: boolean;
  className?: string; type?: "button" | "submit"; "aria-label"?: string;
}) {
  const v = {
    primary: "bg-cobalt text-white hover:bg-deep shadow-[0_6px_16px_rgba(53,103,246,0.28)]",
    secondary: "bg-white text-ink border border-line hover:border-[#c9d8f1] hover:bg-soft",
    ghost: "text-muted hover:bg-soft hover:text-ink",
    danger: "bg-white text-[#b13a4a] border border-[#f1ccd2] hover:bg-[#fbe6e9]",
  }[variant];
  return (
    <button
      type={type} onClick={onClick} disabled={disabled} aria-label={ariaLabel}
      className={cx("inline-flex items-center justify-center gap-1.5 rounded-[10px] font-semibold transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]", size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm", v, className)}
    >
      {children}
    </button>
  );
}

export function Card({ children, className, hover }: { children: React.ReactNode; className?: string; hover?: boolean }) {
  return <div className={cx("ns-card", hover && "ns-card-hover", className)}>{children}</div>;
}

export function SectionTitle({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <div className="ns-eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[30px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

const KIND_STYLE: Record<EvidenceItem["kind"], { label: string; dot: string; bg: string }> = {
  fact: { label: "Reported fact", dot: "#159b72", bg: "#eefaf5" },
  internal: { label: "Internal context", dot: "#3567f6", bg: "#eef5ff" },
  interpretation: { label: "AI interpretation", dot: "#7a6df0", bg: "#f2f0ff" },
  recommendation: { label: "Recommendation", dot: "#e5a23b", bg: "#fff6e6" },
};
export function KindTag({ kind, label }: { kind: EvidenceItem["kind"]; label?: string }) {
  const k = KIND_STYLE[kind];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: k.bg, color: "#2b3a57" }}>
      <span className="h-2 w-2 rounded-full" style={{ background: k.dot }} />
      {label ?? k.label}
    </span>
  );
}
export const kindBg = (k: EvidenceItem["kind"]) => KIND_STYLE[k].bg;

export function Drawer({ open, onClose, children, title, wide }: { open: boolean; onClose: () => void; children: React.ReactNode; title: string; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[60] bg-[#17233b]/25 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            role="dialog" aria-modal="true" aria-label={title}
            className={cx("ns-scroll fixed right-0 top-0 z-[70] h-full w-full overflow-y-auto border-l border-line bg-white shadow-2xl", wide ? "max-w-[720px]" : "max-w-[520px]")}
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 32, stiffness: 320 }}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white/90 px-6 py-4 backdrop-blur">
              <h2 className="text-base font-semibold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-muted hover:bg-soft hover:text-ink"><X size={18} /></button>
            </div>
            <div className="p-6">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function Modal({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: React.ReactNode; title: string }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#17233b]/30 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
            className="ns-scroll max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[20px] border border-line bg-white p-6 shadow-2xl"
            initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 12 }} transition={{ type: "spring", damping: 28, stiffness: 340 }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="ns-card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-soft text-cobalt">★</div>
      <div className="text-base font-semibold">{title}</div>
      {sub && <div className="mt-1 max-w-sm text-sm text-muted">{sub}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("ns-skeleton", className)} />;
}

/** Live data ages against the real clock; seeded demo data ages against its fixed demo clock so the demo is reproducible. */
export const clock = (origin: "live" | "demo" = "live") => (origin === "demo" ? +new Date("2026-11-22T04:30:00.000Z") : Date.now());
export const timeAgo = (iso: string, origin: "live" | "demo" = "live") => {
  const h = (clock(origin) - +new Date(iso)) / 3600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 24) return `${Math.round(h)}h ago`;
  return `${Math.round(h / 24)}d ago`;
};
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });


/** Progressive disclosure: a titled section that reveals its body on demand. */
export function Disclosure({ title, tag, summary, defaultOpen = false, children, id }: { title: React.ReactNode; tag?: React.ReactNode; summary?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode; id?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section id={id} className="ns-card overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left">
        <span className="min-w-0">
          <span className="block text-[17px] font-semibold tracking-[-0.01em]">{title}</span>
          {!open && summary && <span className="mt-0.5 block truncate text-[13px] text-muted">{summary}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-3">{tag}<ChevronDown size={18} className={cx("text-muted transition-transform duration-300", open && "rotate-180")} /></span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="border-t border-line px-6 pb-6 pt-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export const directionMeta: Record<"positive" | "negative" | "mixed" | "neutral", { label: string; arrow: string }> = {
  positive: { label: "Positive", arrow: "↗" }, negative: { label: "Negative", arrow: "↘" }, mixed: { label: "Mixed", arrow: "↔" }, neutral: { label: "Neutral", arrow: "–" },
};
export function DirectionChip({ direction = "neutral" }: { direction?: "positive" | "negative" | "mixed" | "neutral" }) {
  const m = directionMeta[direction];
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2b3a57]"><span aria-hidden>{m.arrow}</span>{m.label} direction</span>;
}
export function ConfidenceMeter({ level }: { level: Confidence }) {
  const n = level === "high" ? 3 : level === "medium" ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
      <span className="flex gap-0.5" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className={cx("h-1.5 w-3 rounded-full", i < n ? "bg-cobalt" : "bg-[#dbe4f3]")} />)}</span>
      {level[0].toUpperCase() + level.slice(1)} confidence
    </span>
  );
}
