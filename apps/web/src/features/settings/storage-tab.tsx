import { useState } from "react";
import { Copy, FolderOpen, HardDrive, RotateCw } from "lucide-react";
import type { StorageFolder, StorageFolderKey } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { LocationsSection } from "./locations-section";
import { SectionSplit, type SplitItem } from "./section-split";
import { SettingsSection } from "./settings-section";
import { useClearStorage, useStorage } from "./use-storage";

const folderColors: Record<StorageFolderKey, string> = {
  songs: "bg-accent-brand",
  models: "bg-accent-purple",
  llama: "bg-accent-red",
  whisper: "bg-foreground-primary",
  adapters: "bg-accent-pink",
  engine: "bg-accent-blue",
  uploads: "bg-accent-orange",
  voiceModels: "bg-accent-green",
  voiceTraining: "bg-accent-green/60",
  voices: "bg-accent-warning",
  studio: "bg-accent-purple",
  accounts: "bg-accent-pink",
  wav: "bg-accent-green",
  peaks: "bg-accent-success",
  shareVideos: "bg-accent-brand/60",
  abc: "bg-accent-blue",
  stems: "bg-accent-orange",
  logs: "bg-foreground-inactive",
  tmp: "bg-foreground-tertiary",
};

export function StorageTab() {
  const { data, isLoading, isFetching, refetch } = useStorage();
  const clearMutation = useClearStorage();
  const [target, setTarget] = useState<StorageFolder | null>(null);
  const [open, setOpen] = useState(false);

  const ask = (folder: StorageFolder) => {
    setTarget(folder);
    setOpen(true);
  };

  const copyPath = () => {
    if (!data?.dataDir) return;
    void navigator.clipboard.writeText(data.dataDir).then(() => toast.success("Data path copied"));
  };

  const onConfirmClear = () => {
    if (!target) return;
    clearMutation.mutate(
      { key: target.key, label: target.label },
      {
        onSettled: () => setOpen(false),
      },
    );
  };

  const total = data?.totalBytes ?? 0;
  const folders = data?.folders ?? [];

  const space = (
    <>
      <div className="flex flex-col gap-4 rounded-2xl border border-border-primary bg-background-glass-thin p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs font-medium text-foreground-tertiary">Data folder</span>
            <div className="flex items-center gap-2">
              <span className="truncate font-mono text-xs text-foreground-secondary">{data?.dataDir || "..."}</span>
              <button type="button" onClick={copyPath} aria-label="Copy data folder path" className="flex size-6 shrink-0 items-center justify-center rounded-md text-foreground-tertiary transition-colors hover:bg-background-glass-thick hover:text-foreground-primary">
                <Copy size={14} strokeWidth={1.75} />
              </button>
            </div>
          </div>
          <div className="flex shrink-0 flex-col whitespace-nowrap sm:items-end">
            <span className="text-xs text-foreground-tertiary">Total storage</span>
            <span className="font-display text-3xl font-bold text-foreground-primary">{formatBytes(total)}</span>
          </div>
        </div>

        <div className="flex h-3 w-full overflow-hidden rounded-full bg-background-glass-thick">
          {folders.map((f) => {
            if (f.bytes <= 0 || total <= 0) return null;
            const pct = (f.bytes / total) * 100;
            return <div key={f.key} style={{ width: `${pct}%` }} className={cn("h-full", folderColors[f.key])} title={`${f.label}: ${formatBytes(f.bytes)}`} />;
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs">
          {folders.map((f) => (
            <div key={f.key} className="flex items-center gap-1.5 text-foreground-secondary">
              <span className={cn("size-2 rounded-full", folderColors[f.key])} />
              <span className="font-medium">{f.label}</span>
              <span className="tabular-nums text-foreground-tertiary">{formatBytes(f.bytes)}</span>
            </div>
          ))}
        </div>
      </div>

      <SettingsSection
        title="What is using space"
        body="Everything Runo keeps in the data folder. Caches can be cleared safely, they fill back up as needed."
        action={
          <Button variant="tertiary" size="sm" aria-label="Refresh storage" onClick={() => void refetch()} disabled={isFetching} className="gap-1.5 text-xs">
            <RotateCw size={14} strokeWidth={1.75} className={cn(isFetching && "animate-spin")} />
            Refresh
          </Button>
        }
      >
        {isLoading && (
          <div className="flex flex-col gap-3 py-4">
            <div className="h-10 w-full animate-pulse rounded-lg bg-background-glass-thick" />
            <div className="h-10 w-full animate-pulse rounded-lg bg-background-glass-thick" />
            <div className="h-10 w-full animate-pulse rounded-lg bg-background-glass-thick" />
          </div>
        )}

        {!isLoading &&
          folders.map((f) => (
            <div key={f.key} className="flex items-center justify-between gap-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className={cn("size-2.5 shrink-0 rounded-full", folderColors[f.key])} />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground-primary">{f.label}</span>
                  <span className="truncate text-xs text-foreground-tertiary">{f.body}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <span className="hidden text-xs tabular-nums text-foreground-tertiary sm:inline">
                  {f.files} {f.files === 1 ? "file" : "files"}
                </span>
                <span className="w-18 text-right text-sm tabular-nums font-medium text-foreground-primary">{formatBytes(f.bytes)}</span>
                <div className="w-16 text-right">
                  {f.clearable && (
                    <Button variant="tertiary" size="sm" onClick={() => ask(f)} disabled={clearMutation.isPending && target?.key === f.key}>
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
      </SettingsSection>
    </>
  );

  const items: SplitItem[] = [
    { id: "space", label: "Space used", blurb: total ? formatBytes(total) : "What takes up room", icon: HardDrive, panel: space },
    { id: "folders", label: "Folders", blurb: "Where models and LoRAs live", icon: FolderOpen, panel: <LocationsSection /> },
  ];

  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1">
      <SectionSplit label="Storage" items={items} />

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={target ? `Clear ${target.label}?` : "Clear folder"}
        description={target ? `${target.body}. This cannot be undone.` : undefined}
        footer={
          <>
            <Button variant="secondary" size="md" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="md" onClick={onConfirmClear} disabled={clearMutation.isPending}>
              Clear
            </Button>
          </>
        }
      >
        <p className="text-sm text-foreground-secondary">{target && `${fCount(target.files)} taking up ${formatBytes(target.bytes)} will be removed.`}</p>
      </Dialog>
    </div>
  );
}

function fCount(count: number) {
  if (count === 1) return "1 file";
  return `${count} files`;
}
