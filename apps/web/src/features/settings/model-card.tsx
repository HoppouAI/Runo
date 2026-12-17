import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { Check, Download as DownloadIcon, Loader2 } from "lucide-react";
import type { DownloadItem } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";

type Props = {
  title: string;
  blurb: string;
  meta: string;
  selected: boolean;
  installed: boolean;
  otherInstalled?: string[];
  tag?: ReactNode;
  onClick?: () => void;
  onDownload?: () => void;
  download?: DownloadItem;
};

function Status({ installed, selected, other }: { installed: boolean; selected: boolean; other: string[] }) {
  const [dot, text, label] = installed
    ? ["bg-accent-success", "text-foreground-secondary", "Installed"]
    : other.length > 0
      ? ["bg-accent-warning", "text-foreground-secondary", `Have ${other.join(", ")}`]
      : selected
        ? ["bg-accent-error", "text-accent-error", "Missing"]
        : ["bg-foreground-inactive", "text-foreground-tertiary", "Not installed"];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium whitespace-nowrap", text)}>
      <span className={cn("size-1.5 rounded-full", dot)} />
      {label}
    </span>
  );
}

export function ModelCard({ title, blurb, meta, selected, installed, otherInstalled = [], tag, onClick, onDownload, download }: Props) {
  const isDownloading = download?.state === "downloading" || download?.state === "pending";
  const pct = download?.bytes ? Math.min(100, Math.round((download.received / download.bytes) * 100)) : 0;

  const handleDownload = (e: MouseEvent) => {
    e.stopPropagation();
    onDownload?.();
  };

  const pick = onClick && {
    role: "button",
    tabIndex: 0,
    "aria-pressed": selected,
    onClick,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onClick();
      }
    },
  };

  return (
    <div
      {...pick}
      className={cn(
        "relative flex min-h-36 flex-col gap-3 rounded-2xl border p-4 text-left transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
        selected ? "border-foreground-primary/80 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin",
        onClick && !selected && "hover:border-border-secondary hover:bg-background-glass-thick",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-5 min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold text-foreground-primary">{title}</span>
          {tag}
        </div>
        <div className="-mr-1 flex h-5 shrink-0 items-center gap-1.5">
          {!installed && !isDownloading && onDownload && (
            <Button variant="tertiary" size="icon-sm" onClick={handleDownload} aria-label={`Download ${title}`} title="Download" className="size-8 text-foreground-secondary hover:text-foreground-primary">
              <DownloadIcon size={15} strokeWidth={2} />
            </Button>
          )}
          {isDownloading && (
            <span className="inline-flex h-8 items-center gap-1.5 px-1 text-xs font-medium tabular-nums text-foreground-primary">
              <Loader2 size={13} className="animate-spin" />
              {pct > 0 ? `${pct}%` : "Starting"}
            </span>
          )}
          {selected && (
            <span className="mr-1 flex size-5 items-center justify-center rounded-full bg-foreground-primary text-background-primary">
              <Check size={12} strokeWidth={3} />
            </span>
          )}
        </div>
      </div>

      <p className="line-clamp-3 flex-1 text-xs leading-5 text-foreground-tertiary">{blurb}</p>

      <div className="flex items-center justify-between gap-3 border-t border-border-primary pt-3">
        <Status installed={installed} selected={selected} other={otherInstalled} />
        {meta && <span className="truncate text-[11px] tabular-nums text-foreground-tertiary">{meta}</span>}
      </div>

      {isDownloading && (
        <div className="flex flex-col gap-1">
          <div className="h-1 w-full overflow-hidden rounded-full bg-background-glass-thick">
            <div style={{ width: `${Math.max(4, pct)}%` }} className="h-full bg-foreground-primary transition-[width] duration-300" />
          </div>
          {download?.bytes ? <span className="text-[10px] tabular-nums text-foreground-tertiary">{formatBytes(download.received)} of {formatBytes(download.bytes)}</span> : null}
        </div>
      )}
    </div>
  );
}

export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @3xl:grid-cols-3">{children}</div>
    </div>
  );
}
