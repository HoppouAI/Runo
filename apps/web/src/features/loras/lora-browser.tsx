import { useMemo, useState } from "react";
import { Loader2, Plus, RefreshCw, Search } from "lucide-react";
import { bakedLoraClash, loraFamilyLabels, type CustomModel, type Lora, type LoraFamily } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { AddLoraDialog } from "./add-lora-dialog";
import { inCatalog } from "./catalog";
import { LoraCard } from "./lora-card";
import { LoraCatalog } from "./lora-catalog";
import { useLoraDownloads, useLoraMutations, useLoras } from "./use-loras";

type Tab = "all" | "favorites" | "browse";

const tabLabels: Record<Tab, string> = { all: "All LoRAs", favorites: "Favorites", browse: "Recommended" };

type Props = {
  selectedId?: string | null;
  onSelect?: (lora: Lora) => void;
  family?: LoraFamily;
  baked?: CustomModel | null;
  onlyFitting?: boolean;
  tierLabel?: string;
  columns?: string;
  className?: string;
  listClassName?: string;
};

function mismatch(lora: Lora, family?: LoraFamily, baked?: CustomModel | null) {
  if (baked && bakedLoraClash(lora.id, baked)) return `Already baked into ${baked.name}, pick the plain model to use it`;
  if (lora.family === "v1") return "Made for ACE-Step 1.0, the engine only runs 1.5 models";
  if (!family || lora.family === family) return undefined;
  if (family === "flash-dit") return lora.family === "flash" ? "Made for Flash's composer, pick it in the LoRA row" : "Not made for Flash's DiT";
  if (family === "flash" && lora.family === "flash-dit") return "Made for Flash's DiT, pick it in the DiT LoRA row";
  if (lora.family === "unknown") return undefined;
  return `Made for the ${loraFamilyLabels[lora.family]} models, the picked sound model is ${loraFamilyLabels[family]}`;
}

export function LoraBrowser({ selectedId, onSelect, family, baked, onlyFitting, tierLabel, columns = "grid-cols-2", className, listClassName }: Props) {
  const list = useLoras();
  const downloads = useLoraDownloads();
  const { rescan } = useLoraMutations();
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [add, setAdd] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const loras = list.data?.loras ?? [];
  const folder = list.data?.folder ?? "";

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return loras
      .filter((l) => (tab === "favorites" ? l.favorite : true))
      .filter((l) => !q || l.name.toLowerCase().includes(q) || l.id.toLowerCase().includes(q) || l.notes.toLowerCase().includes(q))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));
  }, [loras, tab, query]);
  const fitting = matching.filter((l) => !mismatch(l, family, baked));
  const hidden = onlyFitting && !showAll ? matching.length - fitting.length : 0;
  const shown = hidden ? fitting : matching;
  const modelName = family ? loraFamilyLabels[family] : "this model";
  const curated = family !== "flash-dit";
  const tabs = (Object.keys(tabLabels) as Tab[]).filter((t) => curated || t !== "browse");
  const strip = tab === "browse" ? downloads.filter((d) => !inCatalog(d)) : downloads;

  const doRescan = () =>
    rescan.mutate(undefined, {
      onSuccess: (data) => toast.success(data.loras.length === 0 ? "No LoRAs found in the folder" : `Found ${data.loras.length} LoRA${data.loras.length === 1 ? "" : "s"}`),
      onError: (err) => toast.error(err.message),
    });

  return (
    <div className={cn("flex min-h-0 flex-col gap-4", className)}>
      <div className="flex flex-col gap-3 px-4">
        <div className="flex items-center gap-2">
          <div role="tablist" className="flex h-10 items-center rounded-[6.25rem] border border-white/10 p-1">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn("flex h-full items-center justify-center rounded-full px-4 text-sm font-medium transition-colors", tab === t ? "bg-background-tertiary text-foreground-primary" : "text-foreground-secondary hover:text-foreground-primary")}
              >
                {tabLabels[t]}
              </button>
            ))}
          </div>
          <div className="relative flex-1">
            <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-tertiary" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search LoRAs" className="h-10 w-full rounded-full bg-background-tertiary pr-3 pl-10 text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary focus:ring-2 focus:ring-border-focus/50" />
          </div>
          <Button variant="standard" size="icon" aria-label="Rescan the LoRAs folder" title="Rescan the LoRAs folder" onClick={doRescan} disabled={rescan.isPending}>
            <RefreshCw size={16} strokeWidth={1.75} className={cn(rescan.isPending && "animate-spin")} />
          </Button>
          <Button variant="primary" size="md" onClick={() => setAdd(true)} className="gap-1.5">
            <Plus size={16} strokeWidth={2} />
            Add LoRA
          </Button>
        </div>
      </div>
      <div className={cn("flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4", listClassName)}>
        {strip.length > 0 && (
          <div className="flex flex-col gap-2 rounded-2xl bg-background-glass-thin p-3">
            {strip.map((d) => {
              const pct = d.bytes ? Math.min(100, Math.round((d.received / d.bytes) * 100)) : 0;
              return (
                <div key={d.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-foreground-primary">
                      {d.state !== "error" && <Loader2 size={12} className="shrink-0 animate-spin text-accent-brand" />}
                      {d.label}
                    </span>
                    <span className="shrink-0 tabular-nums text-foreground-tertiary">{d.state === "error" ? d.error || "Failed" : d.bytes ? `${formatBytes(d.received)} of ${formatBytes(d.bytes)}` : "Starting"}</span>
                  </div>
                  {d.state !== "error" && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-glass-thick">
                      <div style={{ width: `${Math.max(3, pct)}%` }} className="h-full bg-accent-brand transition-[width] duration-300" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {tab === "browse" ? (
          <LoraCatalog query={query} family={family} tierLabel={tierLabel} installed={loras} downloads={downloads} columns={columns} />
        ) : shown.length > 0 ? (
          <>
            <div className={cn("grid gap-2", columns)}>
              {shown.map((l) => (
                <LoraCard key={l.id} lora={l} selected={selectedId === l.id} disabledReason={mismatch(l, family, baked)} onSelect={onSelect} />
              ))}
            </div>
            {(hidden > 0 || (onlyFitting && showAll)) && (
              <button type="button" onClick={() => setShowAll(!showAll)} className="self-center text-xs text-foreground-tertiary underline-offset-2 transition-colors hover:text-foreground-primary hover:underline">
                {showAll ? `Only show LoRAs for ${modelName}` : `Show ${hidden} more made for other models`}
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center text-sm text-foreground-tertiary">
            {list.isLoading ? (
              "Loading LoRAs"
            ) : hidden > 0 ? (
              <>
                <span>{curated ? `No LoRAs for ${modelName} yet. Grab one from the Recommended tab, or train one in LoRA Lab.` : "No DiT LoRAs yet. Press Add LoRA to bring one in from a file or HuggingFace."}</span>
                {curated && (
                  <button type="button" onClick={() => setTab("browse")} className="text-xs text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
                    Open Recommended
                  </button>
                )}
                <button type="button" onClick={() => setShowAll(true)} className="text-xs text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
                  Show the {hidden} made for other models
                </button>
              </>
            ) : tab === "favorites" ? (
              "No favorite LoRAs yet, open a card's menu and pick Add to favorites"
            ) : query ? (
              "No LoRAs match that search"
            ) : (
              <>
                <span>No LoRAs yet. Grab some from the Recommended tab, add one from a file or HuggingFace, or drop it into the folder and rescan.</span>
                {folder && <span className="font-mono text-xs break-all text-foreground-inactive">{folder}</span>}
              </>
            )}
          </div>
        )}
      </div>
      <AddLoraDialog open={add} onOpenChange={setAdd} folder={folder} />
    </div>
  );
}
