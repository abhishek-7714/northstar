"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Check, CheckCircle2, ExternalLink, Lock, RotateCw, ShieldCheck } from "lucide-react";
import { useNS } from "@/components/Providers";
import { Badge, Button, Card, Modal, SectionTitle, cx, fmtDate } from "@/components/ui";
import SourceEngine from "@/components/SourceEngine";
import { INTEGRATIONS } from "@/lib/seed/company";
import sources from "@/lib/seed/news_sources.json";
import type { IntegrationDef } from "@/lib/types";

const LOGO: Record<string, { bg: string; t: string }> = {
  confluence: { bg: "#2684ff", t: "C" }, jira: { bg: "#0052cc", t: "J" }, slack: { bg: "#611f69", t: "S" },
  email: { bg: "#ea4335", t: "M" }, gdrive: { bg: "#1fa463", t: "D" }, m365: { bg: "#d83b01", t: "M" },
};
const Logo = ({ id }: { id: string }) => <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-lg font-bold text-white shadow-sm" style={{ background: LOGO[id].bg }}>{LOGO[id].t}</span>;

function ConnectModal({ def, onClose }: { def: IntegrationDef | null; onClose: () => void }) {
  const { dispatch, toast } = useNS();
  const [step, setStep] = useState<"consent" | "sync" | "done">("consent");
  const [pct, setPct] = useState(0);
  useEffect(() => { setStep("consent"); setPct(0); }, [def?.id]);
  useEffect(() => {
    if (step !== "sync" || !def) return;
    const t = setInterval(() => setPct((p) => { if (p >= 100) { clearInterval(t); setStep("done"); dispatch({ type: "integration", id: def.id, state: "demo-connected", resources: ["Selected resources (demo)"] }); toast(`${def.name}: demo connection created`); return 100; } return p + 12; }), 220);
    return () => clearInterval(t);
  }, [step, def, dispatch, toast]);
  if (!def) return null;
  return (
    <Modal open={!!def} onClose={onClose} title={`Connect ${def.name}`}>
      <div className="flex items-center gap-3"><Logo id={def.id} /><div><h3 className="text-lg font-semibold">Connect {def.name}</h3><Badge tone="lavender">Demo connection · simulated, no real account is accessed</Badge></div></div>
      {step === "consent" && (
        <>
          <p className="mt-4 text-sm text-muted">In production, this opens {def.name}&apos;s own sign-in and consent screen. Northstar would request only these permissions:</p>
          <ul className="mt-3 space-y-2">{def.scopes.map((s) => <li key={s.scope} className="flex gap-2.5 rounded-xl bg-[#f6f9ff] p-3 text-[13px]"><Lock size={14} className="mt-0.5 shrink-0 text-cobalt" /><span><code className="font-semibold">{s.scope}</code><br /><span className="text-muted">{s.why}</span></span></li>)}</ul>
          <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => setStep("sync")}>Approve (demo)</Button></div>
        </>
      )}
      {step === "sync" && (
        <div className="mt-6"><div className="mb-2 flex justify-between text-sm font-semibold"><span>Initial sync (simulated)</span><span>{Math.min(100, pct)}%</span></div><div className="h-2 rounded-full bg-[#eef3fb]"><motion.div className="h-2 rounded-full bg-gradient-to-r from-cyan to-cobalt" animate={{ width: `${Math.min(100, pct)}%` }} /></div></div>
      )}
      {step === "done" && (
        <div className="mt-6 text-center"><CheckCircle2 className="mx-auto text-positive" size={40} /><p className="mt-2 font-semibold">Demo connection ready</p><p className="mt-1 text-sm text-muted">Labelled “Demo connection” everywhere it appears.</p><Button className="mt-4" onClick={onClose}>Done</Button></div>
      )}
    </Modal>
  );
}

export default function Settings() {
  const { state, data, dispatch, toast } = useNS();
  const [connect, setConnect] = useState<IntegrationDef | null>(null);
  const at = data.atlassian;
  const p0 = sources.filter((s) => s.prototype_priority === "P0");
  const byAccess = sources.reduce<Record<string, number>>((m, s) => ({ ...m, [s.access]: (m[s.access] ?? 0) + 1 }), {});
  const prefs = state.notificationPrefs;
  const Seg = <T extends string>({ value, opts, onChange, label }: { value: T; opts: [T, string][]; onChange: (v: T) => void; label: string }) => (
    <div className="flex items-center justify-between gap-3 py-3"><span className="text-sm font-semibold">{label}</span>
      <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-line bg-white p-0.5">{opts.map(([k, l]) => <button key={k} role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={cx("rounded-full px-3 py-1.5 text-xs font-semibold", value === k ? "bg-cobalt text-white" : "text-muted hover:text-ink")}>{l}</button>)}</div></div>
  );

  return (
    <div>
      <SectionTitle eyebrow="Settings" title="Integrations & preferences" sub="One-tap connections to the tools you already use. Simulated connections are always labelled; they never pretend to be live." />

      <h2 className="mb-3 text-lg font-semibold">Integrations</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {INTEGRATIONS.map((def) => {
          const st = state.integrations[def.id]?.state ?? "disconnected";
          const real = def.id === "confluence" || def.id === "jira";
          return (
            <Card key={def.id} className="p-5">
              <div className="flex items-start gap-3"><Logo id={def.id} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{def.name}</span><Badge tone="neutral">{def.priority}</Badge>
                    {real && st !== "disconnected" && (at.error ? <Badge tone="amber"><AlertTriangle size={11} />Needs attention</Badge> : at.mode === "live" ? <Badge tone="green"><Check size={11} />Connected · live</Badge> : <Badge tone="blue">Connected · synced snapshot</Badge>)}
                    {!real && st === "demo-connected" && <Badge tone="lavender">Demo connection</Badge>}
                    {st === "disconnected" && <Badge tone="neutral">Not connected</Badge>}
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{def.purpose}</p>
                </div>
              </div>
              {real && st !== "disconnected" && (
                <div className="mt-3 rounded-xl bg-[#f6f9ff] p-3 text-xs leading-relaxed text-muted">
                  <div><b className="text-ink">Site:</b> {at.site} · <b className="text-ink">Last sync:</b> {new Date(at.syncedAt).toLocaleString("en-GB")}</div>
                  {def.id === "confluence" ? <div><b className="text-ink">Spaces:</b> {at.spaces.map((s, i) => <span key={s.key}>{i > 0 && ", "}<a href={`https://${at.site}/wiki/spaces/${s.key}/overview`} target="_blank" rel="noreferrer" className="font-semibold text-cobalt hover:underline">{s.name}</a> ({s.pages})</span>)}</div> : <div><b className="text-ink">Project:</b> KAN, {at.epics.length} epics (KAN-1 to KAN-8)</div>}
                  <div className="mt-1">{at.mode === "live" ? "Read live through the server-side connector." : "Real data captured from this site through the Atlassian connector. Live REST mode switches on when server credentials are configured (see .env.example)."}</div>
                  {at.error && <div className="mt-1 font-semibold text-[#9a6410]">Live sync failed ({at.error}); showing the snapshot.</div>}
                </div>
              )}
              {st !== "disconnected" && def.id === "confluence" && (
                <div className="mt-3 rounded-xl border border-line p-3 text-xs">
                  <div className="mb-1.5 font-semibold text-ink">Permission level</div>
                  <div role="radiogroup" aria-label="Confluence permission level" className="inline-flex rounded-full border border-line bg-white p-0.5">
                    {([["read", "Read-only"], ["read-comment", "Read + comment on approval"]] as const).map(([k, l]) => (
                      <button key={k} role="radio" aria-checked={(state.integrationPermissions.confluence ?? "read") === k} onClick={() => { dispatch({ type: "setPermission", id: "confluence", permission: k }); toast(k === "read" ? "Confluence is now read-only" : at.write.available ? "Approved proposals can now be posted as comments (you confirm each one)" : "Saved, but the server still blocks writing (see note)"); }} className={cx("rounded-full px-3 py-1.5 font-semibold", (state.integrationPermissions.confluence ?? "read") === k ? "bg-cobalt text-white" : "text-muted hover:text-ink")}>{l}</button>
                    ))}
                  </div>
                  <p className="mt-2 leading-relaxed text-muted">{at.write.available ? "The server allows comments. Each post still needs your explicit confirmation, creates a labelled comment only, and never edits the page." : at.write.reason}</p>
                </div>
              )}
              {st !== "disconnected" && <div className="mt-3 text-xs text-muted"><b className="text-ink">Granted scopes:</b> {def.scopes.map((s) => s.scope).join(", ")}{def.id === "confluence" && (state.integrationPermissions.confluence === "read-comment" && at.write.available) ? ", write:comment:confluence" : ""}</div>}
              <div className="mt-4 flex gap-2">
                {st === "disconnected" ? <Button size="sm" onClick={() => (real ? dispatch({ type: "integration", id: def.id, state: "connected" }) : setConnect(def))}>Connect</Button> : (
                  <>
                    {real && <a href={def.id === "confluence" ? `https://${at.site}/wiki/home` : `https://${at.site}/browse/KAN`} target="_blank" rel="noreferrer" title="Opens the real Atlassian workspace; sign-in and access required" className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:border-[#c9d8f1] hover:bg-soft">Open in {def.name} <ExternalLink size={12} /></a>}
                    {real && <Button size="sm" variant="secondary" onClick={() => toast(at.mode === "live" ? "Re-synced from Atlassian" : "Snapshot re-read. Add credentials for live sync")}><RotateCw size={13} />Sync now</Button>}
                    <Button size="sm" variant="danger" onClick={() => { dispatch({ type: "integration", id: def.id, state: "disconnected" }); toast(`${def.name} disconnected. Access revoked in Northstar`); }}>Disconnect</Button>
                  </>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-1 text-lg font-semibold">Notification policy</h2>
          <p className="mb-2 text-[13px] text-muted">Route by relevance, severity and ownership to avoid fatigue.</p>
          <div className="divide-y divide-line">
            <Seg label="Critical" value={prefs.critical} opts={[["instant", "Instant"], ["digest", "Digest"]]} onChange={(v) => dispatch({ type: "prefs", prefs: { critical: v } })} />
            <Seg label="Important" value={prefs.important} opts={[["briefing", "Briefing"], ["digest", "Digest"]]} onChange={(v) => dispatch({ type: "prefs", prefs: { important: v } })} />
            <Seg label="Emerging" value={prefs.emerging} opts={[["digest", "Digest"], ["off", "Off"]]} onChange={(v) => dispatch({ type: "prefs", prefs: { emerging: v } })} />
            <Seg label="Channel" value={prefs.channel} opts={[["in-app", "In-app"], ["slack", "Slack"], ["email", "Email"]]} onChange={(v) => dispatch({ type: "prefs", prefs: { channel: v } })} />
          </div>
          {prefs.channel !== "in-app" && state.integrations[prefs.channel === "email" ? "email" : "slack"].state === "disconnected" && <p className="mt-3 rounded-xl bg-[#fff6e6] px-3 py-2 text-xs text-[#7a5410]">This channel isn&apos;t connected yet, so alerts stay in-app until it is.</p>}
        </Card>
        <Card className="p-6">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={18} className="text-cobalt" />Data, trust & safety</h2>
          <ul className="mt-2 space-y-2 text-[13px] leading-relaxed text-muted">
            <li>• Atlassian credentials stay on the server and are never sent to the browser.</li>
            <li>• Read-only scopes. Approved document changes are recorded in the audit log; Northstar does not write to Confluence in this prototype.</li>
            <li>• Source facts, AI interpretations and human decisions are stored separately.</li>
            <li>• Seeded news and NexusFlow figures are fictional and illustrative.</li>
          </ul>
          <Button variant="danger" size="sm" className="mt-4" onClick={() => { dispatch({ type: "reset" }); toast("Demo state reset"); }}>Reset demo state</Button>
        </Card>
      </div>

      <div className="mt-5"><SourceEngine /></div>

      <Card className="mt-5 p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Pipeline (current view)</h2><Badge tone="lavender">Seeded illustrative articles · adapters ready</Badge></div>
        <div className="grid gap-3 sm:grid-cols-4">
          {[["Sources configured", sources.length], ["P0 sources", p0.length], ["Articles ingested", data.pipeline.ingested], ["Events after dedupe + clustering", data.events.length]].map(([k, v]) => <div key={String(k)} className="rounded-xl bg-[#f6f9ff] p-3"><div className="text-xs text-muted">{k}</div><div className="text-2xl font-semibold">{v}</div></div>)}
        </div>
        <p className="mt-3 text-[13px] text-muted">{data.pipeline.duplicates} syndicated duplicate removed · adapters by access method: {Object.entries(byAccess).map(([k, v]) => `${k} ${v}`).join(", ")}.</p>
        <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-cobalt">P0 sources ({p0.length})</summary>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">{p0.map((s) => <div key={s.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-xs"><span className="font-semibold">{s.name}</span><span className="text-muted">{s.access} · {s.source_type}</span></div>)}</div></details>
        <p className="mt-3 text-[11px] text-muted">Pipeline last run {fmtDate("2026-11-22")} on a fixed demo clock for reproducibility. Live feed ingestion is a documented next step.</p>
      </Card>
      <ConnectModal def={connect} onClose={() => setConnect(null)} />
    </div>
  );
}
