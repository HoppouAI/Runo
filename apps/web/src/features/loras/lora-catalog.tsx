import { useMemo, useState } from "react";
import { Check, Download, Loader2 } from "lucide-react";
import { loraFamilyLabels, type DownloadItem, type Lora, type LoraFamily } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { loraCatalog, type CatalogEntry } from "./catalog";
import { FamilyBadge } from "./lora-card";
import { useLoraMutations } from "./use-loras";

type Filter = "all" | "2b" | "xl";

type Props = {
  query: string;
  family?: LoraFamily;
  installed: Lora[];
  downloads: DownloadItem[];
  columns?: string;
};

type State = "installed" | "downloading" | "missing";

function stateFor(entry: CatalogEntry, ids: Set<string>, downloads: DownloadItem[]): State {
  if (entry.ids.every((id) => ids.has(id))) return "installed";
  if (downloads.some((d) => d.state !== "error" && entry.ids.some((id) => d.id.startsWith(`lora:${id}`)))) return "downloading";
  return "missing";
}

export function LoraCatalog({ query, family, installed, downloads, columns = "grid-cols-2" }: Props) {
  const { fetchLora } = useLoraMutations();
  const [filter, setFilter] = useState<Filter>(family === "2b" || family === "xl" ? family : "all");
  const ids = useMemo(() => new Set(installed.map((l) => l.id)), [installed]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return loraCatalog
      .filter((e) => filter === "all" || e.family === filter)
      .filter((e) => !q || e.name.toLowerCase().includes(q) || e.author.toLowerCase().includes(q) || e.about.toLowerCase().includes(q) || (e.trigger ?? "").toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [filter, query]);

  const download = (entry: CatalogEntry) =>
    fetchLora.mutate(entry.source, {
      onSuccess: () => toast.success(`Downloading ${entry.name}`),
      onError: (err) => toast.error(err.message),
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "2b", "xl"] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn("h-8 rounded-full px-3 text-xs font-medium transition-colors", filter === f ? "bg-background-tertiary text-foreground-primary" : "text-foreground-secondary hover:text-foreground-primary")}
          >
            {f === "all" ? "Everything" : `${loraFamilyLabels[f]} models`}
          </button>
        ))}
        <span className="ml-auto text-xs text-foreground-tertiary">Community LoRAs from HuggingFace, one click each</span>
      </div>
      {shown.length > 0 ? (
        <div className={cn("grid gap-2", columns)}>
          {shown.map((entry) => {
            const state = stateFor(entry, ids, downloads);
            const wrong = family && family !== "unknown" && entry.family !== family;
            return (
              <div key={entry.key} className={cn("flex flex-col gap-2 rounded-2xl bg-background-glass-thin p-3", wrong && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium text-foreground-primary">{entry.name}</span>
                    <span className="truncate text-xs text-foreground-tertiary">by {entry.author}</span>
                  </div>
                  <FamilyBadge family={entry.family} className="mt-0.5 shrink-0" />
                </div>
                <p className="text-xs leading-relaxed text-foreground-secondary">{entry.about}</p>
                {(entry.trigger || entry.strength) && (
                  <div className="flex flex-col gap-0.5 text-xs text-foreground-tertiary">
                    {entry.trigger && (
                      <span>
                        Caption tag: <span className="font-mono text-foreground-secondary">{entry.trigger}</span>
                      </span>
                    )}
                    {entry.strength && <span>Author's strength: {entry.strength}</span>}
                  </div>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs tabular-nums text-foreground-tertiary">
                    {formatBytes(entry.mb * 1024 * 1024)}
                    {entry.ids.length > 1 ? `, ${entry.ids.length} files` : ""}
                  </span>
                  {state === "installed" ? (
                    <span className="flex items-center gap-1 text-xs text-accent-success">
                      <Check size={14} strokeWidth={2} />
                      Installed
                    </span>
                  ) : state === "downloading" ? (
                    <span className="flex items-center gap-1 text-xs text-foreground-secondary">
                      <Loader2 size={14} className="animate-spin text-accent-brand" />
                      Downloading
                    </span>
                  ) : (
                    <Button variant="standard" size="xs" onClick={() => download(entry)} disabled={fetchLora.isPending}>
                      <Download size={14} strokeWidth={2} />
                      Download
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center text-sm text-foreground-tertiary">Nothing in the catalog matches that search</div>
      )}
    </div>
  );
}
