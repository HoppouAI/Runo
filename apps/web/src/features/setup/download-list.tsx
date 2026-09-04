import type { DownloadItem } from "@opensuno/shared";
import { Check, CircleAlert, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export function formatBytes(bytes: number) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  if (bytes >= 1e3) return `${Math.round(bytes / 1e3)} KB`;
  return `${bytes} B`;
}

export function DownloadList({ items }: { items: DownloadItem[] }) {
  const total = items.reduce((n, i) => n + i.bytes, 0);
  const received = items.reduce((n, i) => n + (i.state === "done" ? i.bytes : i.received), 0);
  const pct = total ? Math.min(100, Math.round((received / total) * 100)) : 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-xs text-foreground-tertiary">
        <span>
          {formatBytes(received)} of {formatBytes(total)}
        </span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
        <div className="h-full rounded-full aura transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm">
            <StateIcon item={item} />
            <span className={cn("flex-1 truncate", item.state === "done" ? "text-foreground-tertiary" : "text-foreground-primary")}>{item.label}</span>
            <span className="text-xs tabular-nums text-foreground-tertiary">
              {item.state === "error" ? item.error : item.state === "downloading" ? `${formatBytes(item.received)} / ${formatBytes(item.bytes)}` : formatBytes(item.bytes)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StateIcon({ item }: { item: DownloadItem }) {
  if (item.state === "done") return <Check size={14} className="text-accent-green" />;
  if (item.state === "error") return <CircleAlert size={14} className="text-accent-error" />;
  if (item.state === "downloading") return <Loader2 size={14} className="animate-spin text-accent-brand" />;
  return <span className="inline-block h-3.5 w-3.5 rounded-full border border-border-secondary" />;
}
