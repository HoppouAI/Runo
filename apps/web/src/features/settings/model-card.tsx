import type { MouseEvent } from "react";
import { Check, Download as DownloadIcon, Loader2 } from "lucide-react";
import type { DownloadItem } from "@opensuno/shared";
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
  onClick: () => void;
  onDownload?: () => void;
  download?: DownloadItem;
};

export function ModelCard({ title, blurb, meta, selected, installed, otherInstalled = [], onClick, onDownload, download }: Props) {
  const isDownloading = download?.state === "downloading" || download?.state === "pending";
  const pct = download?.bytes ? Math.min(100, Math.round((download.received / download.bytes) * 100)) : 0;

  const handleDownload = (e: MouseEvent) => {
    e.stopPropagation();
    onDownload?.();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className={cn(
        "relative flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
        selected ? "border-accent-brand/60 bg-background-glass-thin ring-2 ring-accent-brand" : "border-border-primary bg-background-glass-thin hover:bg-background-glass-thick",
      )}
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground-primary">{title}</span>
            {selected && (
              <span className="flex size-4 items-center justify-center rounded-full bg-accent-brand text-background-primary">
                <Check size={11} strokeWidth={3} />
              </span>
            )}
          </div>
          {installed ? (
            <span className="inline-flex items-center rounded-full bg-accent-success/10 px-2 py-0.5 text-xs font-medium text-accent-success">
              Installed
            </span>
          ) : otherInstalled.length > 0 ? (
            <span className="inline-flex items-center rounded-full bg-background-glass-thick px-2 py-0.5 text-xs text-foreground-secondary">
              Installed at {otherInstalled.join(", ")}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-background-glass-thick px-2 py-0.5 text-xs text-foreground-tertiary">
              Not installed
            </span>
          )}
        </div>

        <p className="text-xs text-foreground-tertiary">{blurb}</p>
      </div>

      <div className="flex flex-col gap-2 pt-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="tabular-nums text-foreground-tertiary">{meta}</span>

          {!installed && !isDownloading && onDownload && (
            <Button variant="primary" size="sm" onClick={handleDownload} className="gap-1.5 h-7 px-2.5 text-xs">
              <DownloadIcon size={13} strokeWidth={2} />
              Download
            </Button>
          )}

          {isDownloading && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-brand">
              <Loader2 size={12} className="animate-spin" />
              {pct > 0 ? `${pct}%` : "Starting"}
            </span>
          )}
        </div>

        {isDownloading && (
          <div className="flex flex-col gap-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-glass-thick">
              <div style={{ width: `${Math.max(4, pct)}%` }} className="h-full bg-accent-brand transition-[width] duration-300" />
            </div>
            {download?.bytes ? (
              <span className="text-[10px] tabular-nums text-foreground-tertiary">
                {formatBytes(download.received)} of {formatBytes(download.bytes)}
              </span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
