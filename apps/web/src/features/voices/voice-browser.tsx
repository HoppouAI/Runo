import { useMemo, useState } from "react";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import type { Voice } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useVoices } from "./use-voices";
import { VoiceCard } from "./voice-card";
import { CreateVoiceDialog } from "./create-voice-dialog";

type Tab = "mine" | "favorites";
type Sort = "newest" | "name" | "used";

const sortLabels: Record<Sort, string> = { newest: "Newest first", name: "Name", used: "Most used" };

function VoiceBlobIcon() {
  return (
    <svg viewBox="0 0 100 100" width={50} height={50} fill="none" aria-hidden className="shrink-0">
      <path d="M50 5C63 1 79 7 87 19c8 12 4 26 9 39s-3 27-15 34-27 4-40 1S15 88 8 76 3 50 8 38 20 15 31 10c7-3 12-2 19-5z" stroke="currentColor" strokeWidth={3} />
      <path d="M50 36v28M36 50h28" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
    </svg>
  );
}

type Props = { selectedId?: string | null; onSelect?: (voice: Voice) => void; columns?: string; className?: string; listClassName?: string };

export function VoiceBrowser({ selectedId, onSelect, columns = "grid-cols-2", className, listClassName }: Props) {
  const voices = useVoices();
  const [tab, setTab] = useState<Tab>("mine");
  const [sort, setSort] = useState<Sort>("newest");
  const [query, setQuery] = useState("");
  const [create, setCreate] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (voices.data ?? []).filter((v) => (tab === "favorites" ? v.favorite : true)).filter((v) => !q || v.name.toLowerCase().includes(q) || v.description.toLowerCase().includes(q));
    if (sort === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "used") return [...list].sort((a, b) => b.songCount - a.songCount || b.createdAt.localeCompare(a.createdAt));
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [voices.data, tab, sort, query]);

  return (
    <div className={cn("flex min-h-0 flex-col gap-4", className)}>
      <div className="flex flex-col gap-3 px-4">
        <div role="tablist" className="flex h-10 w-full max-w-lg items-center rounded-[6.25rem] border border-white/10 p-1">
          {(["mine", "favorites"] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn("flex h-full flex-1 items-center justify-center rounded-full text-sm font-medium transition-colors", tab === t ? "bg-background-tertiary text-foreground-primary" : "text-foreground-secondary hover:text-foreground-primary")}
            >
              {t === "mine" ? "My Voices" : "Favorites"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <BaseMenu.Root>
            <BaseMenu.Trigger
              render={
                <Button variant="standard" size="icon" aria-label="Sort voices">
                  <SlidersHorizontal size={16} strokeWidth={1.75} />
                </Button>
              }
            />
            <BaseMenu.Portal>
              <BaseMenu.Positioner align="start" side="bottom" sideOffset={6} className="z-60 outline-none">
                <BaseMenu.Popup className="popup min-w-44 p-1">
                  <BaseMenu.RadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>
                    {(Object.keys(sortLabels) as Sort[]).map((s) => (
                      <BaseMenu.RadioItem key={s} value={s} className="flex h-9 cursor-default items-center gap-2.5 rounded-lg pr-2 pl-2.5 text-sm outline-none select-none data-highlighted:bg-background-glass-thick">
                        <BaseMenu.RadioItemIndicator className="size-1.5 rounded-full bg-accent-brand data-unchecked:opacity-0" keepMounted />
                        {sortLabels[s]}
                      </BaseMenu.RadioItem>
                    ))}
                  </BaseMenu.RadioGroup>
                </BaseMenu.Popup>
              </BaseMenu.Positioner>
            </BaseMenu.Portal>
          </BaseMenu.Root>
          <div className="relative flex-1">
            <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-tertiary" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search voices" className="h-10 w-full rounded-full bg-background-tertiary pr-3 pl-10 text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary focus:ring-2 focus:ring-border-focus/50" />
          </div>
        </div>
      </div>
      <div className={cn("flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-4", listClassName)}>
        <button
          type="button"
          onClick={() => setCreate(true)}
          className="flex w-full items-center gap-3 rounded-2xl bg-background-tertiary py-2 pr-4 pl-2 text-left shadow-[inset_0_0_20px_rgba(255,78,39,0.8)] transition-shadow hover:shadow-[inset_0_0_28px_rgba(255,78,39,0.95)]"
        >
          <VoiceBlobIcon />
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Create Voice</span>
              <span className="rounded-[0.5em] bg-accent-brand px-1 text-xs font-medium text-foreground-button-primary">New</span>
            </div>
            <span className="text-xs text-foreground-tertiary">Record or upload your voice</span>
          </div>
          <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-foreground-secondary" />
        </button>
        {shown.length > 0 ? (
          <div className={cn("grid gap-2", columns)}>
            {shown.map((v) => (
              <VoiceCard key={v.id} voice={v} selected={selectedId === v.id} onSelect={onSelect} />
            ))}
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center py-10 text-center text-sm text-foreground-tertiary">
            {voices.isLoading ? "Loading voices" : tab === "favorites" ? "No favorite voices yet, open a voice's menu and pick Add to favorites" : query ? "No voices match that search" : "No voices yet, make one from any song with vocals"}
          </div>
        )}
      </div>
      <CreateVoiceDialog open={create} onOpenChange={setCreate} onCreated={onSelect} />
    </div>
  );
}
