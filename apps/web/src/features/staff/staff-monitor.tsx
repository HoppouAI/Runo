import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import type { Incident, ProcessHealth } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatBytes, formatRelative } from "@/lib/format";
import { EngineLog } from "@/features/settings/engine-log";
import { useClearIncidents, useServerMonitor } from "./use-staff";

const windows = [
  { value: "24", label: "Last 24 hours" },
  { value: "168", label: "Last 7 days" },
  { value: "720", label: "Last 30 days" },
];

const stateColor: Record<string, string> = {
  ready: "bg-accent-green",
  busy: "bg-accent-orange",
  starting: "bg-accent-warning",
  stopped: "bg-foreground-inactive",
  missing: "bg-foreground-inactive",
  error: "bg-accent-error",
};

const stateWord: Record<string, string> = { ready: "Ready", busy: "Working", starting: "Starting", stopped: "Stopped", missing: "Not installed", error: "Crashed" };

const sourceWord: Record<string, string> = { engine: "Engine", yue2: "YuE2", server: "Server" };

function uptime(seconds: number) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function Tile({ label, value, sub, dot }: { label: string; value: string; sub?: string; dot?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-background-glass-thin px-4 py-3">
      <span className="text-xs text-foreground-tertiary">{label}</span>
      <span className="flex items-center gap-2 font-mono text-lg text-foreground-primary">
        {dot && <span className={cn("size-2 shrink-0 rounded-full", dot)} />}
        <span className="truncate">{value}</span>
      </span>
      {sub && (
        <span className="truncate text-xs text-foreground-tertiary" title={sub}>
          {sub}
        </span>
      )}
    </div>
  );
}

function Health({ label, health }: { label: string; health: ProcessHealth }) {
  return <Tile label={label} value={stateWord[health.state] ?? health.state} sub={health.message || undefined} dot={stateColor[health.state]} />;
}

function IncidentRow({ incident }: { incident: Incident }) {
  const [open, setOpen] = useState(false);
  const bad = incident.kind.includes("crash") || incident.kind.includes("start");
  return (
    <div className="border-b border-border-primary last:border-b-0">
      <button type="button" onClick={() => setOpen((v) => !v)} disabled={!incident.detail} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-background-glass-thin disabled:hover:bg-transparent">
        <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", bad ? "bg-accent-error" : "bg-accent-orange")} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm break-words text-foreground-primary">{incident.message}</span>
          <span className="text-xs text-foreground-tertiary">
            {sourceWord[incident.source] ?? incident.source}, {incident.kind}, {formatRelative(incident.at)}
          </span>
        </span>
        {incident.detail && <ChevronDown size={16} className={cn("mt-0.5 shrink-0 text-foreground-tertiary transition-transform", open && "rotate-180")} />}
      </button>
      {open && <pre className="mx-4 mb-3 max-h-80 overflow-auto rounded-lg bg-background-primary p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground-secondary">{incident.detail}</pre>}
    </div>
  );
}

export function StaffMonitorTab() {
  const [hours, setHours] = useState("24");
  const monitor = useServerMonitor(Number(hours));
  const clear = useClearIncidents();
  const [openReason, setOpenReason] = useState<string | null>(null);
  const m = monitor.data;
  const finished = m ? m.window.done + m.window.failed : 0;
  const rate = m && finished > 0 ? Math.round((m.window.done / finished) * 100) : null;
  const top = m?.failures[0]?.count ?? 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-medium">Health</h2>
        <Select size="sm" ariaLabel="Time window" value={hours} onChange={setHours} options={windows} />
      </div>
      {!m && <p className="text-sm text-foreground-tertiary">Checking the server</p>}
      {m && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Health label="Engine" health={m.engine} />
            <Health label="YuE2" health={m.yue2} />
            <Tile label="Server uptime" value={uptime(m.uptime)} />
            <Tile label="Server memory" value={formatBytes(m.memory.rss)} sub={`${formatBytes(m.memory.heap)} heap`} />
            <Tile label="Success rate" value={rate === null ? "n/a" : `${rate}%`} sub={`${m.window.done.toLocaleString()} finished`} dot={rate === null ? undefined : rate >= 95 ? "bg-accent-green" : rate >= 80 ? "bg-accent-warning" : "bg-accent-error"} />
            <Tile label="Failed" value={m.window.failed.toLocaleString()} sub={`${m.window.cancelled.toLocaleString()} cancelled`} />
          </div>

          <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-medium">Why things failed</h2>
              <p className="text-xs text-foreground-tertiary">Failed jobs grouped by their error, most common first. Numbers and file paths are ignored when grouping.</p>
            </div>
            <div className="rounded-xl bg-background-glass-thin">
              {m.failures.length === 0 && <p className="px-4 py-6 text-center text-sm text-foreground-tertiary">Nothing failed in this window.</p>}
              {m.failures.map((f) => (
                <div key={f.reason} className="border-b border-border-primary last:border-b-0">
                  <button type="button" onClick={() => setOpenReason(openReason === f.reason ? null : f.reason)} className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-background-glass-thin">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 text-sm break-words text-foreground-primary">{f.reason}</span>
                      <span className="shrink-0 font-mono text-sm text-foreground-primary">{f.count}</span>
                    </span>
                    <span className="h-1 overflow-hidden rounded-full bg-background-glass-thick">
                      <span className="block h-full rounded-full bg-accent-error/70" style={{ width: `${(f.count / top) * 100}%` }} />
                    </span>
                    <span className="text-xs text-foreground-tertiary">
                      {f.users === 1 ? "1 person" : `${f.users} people`}, last {formatRelative(f.lastSeen)}
                    </span>
                  </button>
                  {openReason === f.reason && f.example !== f.reason && <p className="mx-4 mb-3 rounded-lg bg-background-primary p-3 font-mono text-[11px] break-words text-foreground-secondary">{f.example}</p>}
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 className="text-base font-medium">Crashes and errors</h2>
                <p className="text-xs text-foreground-tertiary">Engine crashes, failed starts, failed jobs and server errors. Click one to see the log from that moment.</p>
              </div>
              <Button variant="tertiary" size="sm" disabled={m.incidents.length === 0 || clear.isPending} onClick={() => clear.mutate(undefined, { onSuccess: () => toast.success("Cleared"), onError: (e) => toast.error(e.message) })}>
                <Trash2 size={14} />
                Clear
              </Button>
            </div>
            <div className="rounded-xl bg-background-glass-thin">
              {m.incidents.length === 0 && <p className="px-4 py-6 text-center text-sm text-foreground-tertiary">No crashes or errors recorded yet. New ones show up here as they happen.</p>}
              {m.incidents.map((i) => (
                <IncidentRow key={i.id} incident={i} />
              ))}
            </div>
          </section>
        </>
      )}
      <EngineLog />
    </div>
  );
}
