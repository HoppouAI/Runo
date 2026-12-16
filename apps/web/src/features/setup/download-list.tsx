import { useEffect, useRef, useState } from "react";
import type { DownloadItem } from "@runo/shared";
import { Check, CircleAlert, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";

function useRate(received: number) {
  const samples = useRef<{ t: number; b: number }[]>([]);
  const [rate, setRate] = useState(0);
  useEffect(() => {
    const now = Date.now();
    const list = [...samples.current.filter((s) => now - s.t < 8000), { t: now, b: received }];
    samples.current = list;
    const first = list[0]!;
    const span = (now - first.t) / 1000;
    setRate(span > 1 ? Math.max(0, (received - first.b) / span) : 0);
  }, [received]);
  return rate;
}

function eta(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  if (seconds < 60) return "under a minute left";
  const m = Math.round(seconds / 60);
  if (m < 60) return `about ${m} min left`;
  return `about ${Math.floor(m / 60)} h ${m % 60} min left`;
}

export function DownloadList({ items }: { items: DownloadItem[] }) {
  const total = items.reduce((n, i) => n + i.bytes, 0);
  const received = items.reduce((n, i) => n + (i.state === "done" ? i.bytes : i.received), 0);
  const pct = total ? Math.min(100, (received / total) * 100) : 0;
  const rate = useRate(received);
  const done = items.filter((i) => i.state === "done").length;
  const models = items.filter((i) => i.id.startsWith("model:"));
  const engine = items.filter((i) => !i.id.startsWith("model:"));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-border-primary bg-background-glass-thin p-5">
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-display text-4xl leading-none font-bold tabular-nums text-foreground-primary">{Math.floor(pct)}%</span>
            <span className="text-xs tabular-nums text-foreground-tertiary">
              {formatBytes(received)} of {formatBytes(total)} · {done} of {items.length} files
            </span>
          </div>
          <div className="flex flex-col items-end gap-1 text-xs tabular-nums text-foreground-tertiary">
            {rate > 0 && <span className="text-foreground-secondary">{formatBytes(rate)}/s</span>}
            <span>{eta((total - received) / rate)}</span>
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-background-glass-thick">
          <div className="aura h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(1, pct)}%` }} />
        </div>
      </div>
      {models.length > 0 && <Group title="Models" items={models} />}
      {engine.length > 0 && <Group title="Engine files" items={engine} compact />}
    </div>
  );
}

function Group({ title, items, compact }: { title: string; items: DownloadItem[]; compact?: boolean }) {
  const done = items.filter((i) => i.state === "done").length;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-0.5 text-xs">
        <span className="font-medium text-foreground-secondary">{title}</span>
        <span className="tabular-nums text-foreground-tertiary">
          {done} of {items.length}
        </span>
      </div>
      <ul className={cn("flex flex-col divide-y divide-border-primary overflow-y-auto rounded-2xl border border-border-primary bg-background-glass-thin px-4", compact ? "max-h-44" : "max-h-80")}>
        {items.map((item) => {
          const pct = item.bytes ? Math.min(100, (item.received / item.bytes) * 100) : 0;
          return (
            <li key={item.id} className="flex flex-col gap-1.5 py-2.5">
              <div className="flex items-center gap-3 text-sm">
                <StateIcon item={item} />
                <span className={cn("min-w-0 flex-1 truncate", item.state === "done" ? "text-foreground-tertiary" : "text-foreground-primary", compact && "font-mono text-xs")}>{item.label}</span>
                <span className="shrink-0 text-xs tabular-nums text-foreground-tertiary">
                  {item.state === "downloading" ? `${formatBytes(item.received)} / ${formatBytes(item.bytes)}` : item.state === "error" ? "Failed" : item.bytes ? formatBytes(item.bytes) : ""}
                </span>
              </div>
              {item.state === "downloading" && item.bytes > 0 && (
                <div className="ml-6.5 h-1 overflow-hidden rounded-full bg-background-glass-thick">
                  <div className="h-full rounded-full bg-foreground-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
                </div>
              )}
              {item.state === "error" && <span className="ml-6.5 text-xs wrap-anywhere text-accent-error">{item.error}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StateIcon({ item }: { item: DownloadItem }) {
  if (item.state === "done") return <Check size={14} strokeWidth={2.5} className="shrink-0 text-accent-success" />;
  if (item.state === "error") return <CircleAlert size={14} className="shrink-0 text-accent-error" />;
  if (item.state === "downloading") return <Loader2 size={14} className="shrink-0 animate-spin text-foreground-primary" />;
  return <span className="inline-block size-3.5 shrink-0 rounded-full border border-border-secondary" />;
}
