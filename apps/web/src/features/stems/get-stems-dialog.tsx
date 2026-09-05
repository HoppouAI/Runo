import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Check, Layers, X } from "lucide-react";
import { stemLabels, stemPresets, stemTracks, tierInfo, modelTiers, type ModelTier, type Song, type StemTrack } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCreate } from "@/features/songs/use-songs";

type Props = { song: Song; open: boolean; onOpenChange: (open: boolean) => void };

const sameSet = (a: StemTrack[], b: StemTrack[]) => a.length === b.length && a.every((t) => b.includes(t));

export function useStemTiers() {
  const status = useEngineStatus();
  const settings = useSettings();
  const installed = status.data?.installedTiers ?? [];
  const tiers = modelTiers.filter((t) => tierInfo[t].stems && installed.includes(t));
  const current = settings.data?.modelTier;
  const preferred = current && tiers.includes(current) ? current : tiers[0] ?? null;
  return { tiers, preferred, loading: status.isLoading || settings.isLoading };
}

export function GetStemsDialog({ song, open, onOpenChange }: Props) {
  const [tracks, setTracks] = useState<StemTrack[]>(["vocals"]);
  const [tier, setTier] = useState<ModelTier | null>(null);
  const { tiers, preferred, loading } = useStemTiers();
  const create = useCreate();

  useEffect(() => {
    if (!open) return;
    setTracks(["vocals"]);
    setTier(null);
  }, [open]);

  const chosen = tier && tiers.includes(tier) ? tier : preferred;
  const ordered = useMemo(() => stemTracks.filter((t) => tracks.includes(t)), [tracks]);

  const toggle = (t: StemTrack) => setTracks((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  const submit = () => {
    if (!chosen || ordered.length === 0) return;
    create.mutate(
      { mode: "advanced", workspaceId: song.workspaceId, modelTier: chosen, audio: { source: { songId: song.id }, mode: "stems", tracks: ordered } },
      {
        onSuccess: () => {
          toast.success(`Splitting ${song.title} into ${ordered.length} ${ordered.length === 1 ? "stem" : "stems"}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label="Get Stems" className="max-w-xl rounded-2xl border border-border-primary">
      <div className="flex items-start justify-between gap-4 p-5 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <img src={songArtUrl(song.artSeed)} alt="" className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-border-primary" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="flex items-center gap-2 text-lg font-medium text-foreground-primary">
              <Layers size={18} strokeWidth={1.75} />
              Get Stems
            </h2>
            <p className="truncate text-sm text-foreground-tertiary">Pull separate tracks out of {song.title}</p>
          </div>
        </div>
        <Button variant="tertiary" size="icon-xs" aria-label="Close" onClick={() => onOpenChange(false)}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-foreground-tertiary">Quick picks</span>
          {stemPresets.map((p) => {
            const active = sameSet(p.tracks, tracks);
            return (
              <Button key={p.id} variant={active ? "primary" : "standard"} size="xs" aria-pressed={active} onClick={() => setTracks([...p.tracks])}>
                {p.label}
                <span className={cn("text-[10px] tabular-nums", active ? "text-background-primary/70" : "text-foreground-tertiary")}>{p.tracks.length}</span>
              </Button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Stems to extract">
          {stemTracks.map((t) => {
            const on = tracks.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t)}
                className={cn(
                  "flex h-11 items-center gap-2.5 rounded-xl px-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
                  on ? "bg-background-tertiary text-foreground-primary ring-1 ring-accent-brand/70 ring-inset" : "bg-background-glass-thin text-foreground-secondary hover:bg-background-glass-thick",
                )}
              >
                <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors", on ? "border-accent-brand bg-accent-brand text-white" : "border-border-primary")}>{on && <Check size={12} strokeWidth={3} />}</span>
                <span className="truncate">{stemLabels[t]}</span>
              </button>
            );
          })}
        </div>

        {tiers.length > 0 ? (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-background-glass-thin px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground-primary">Model</span>
              <span className="text-xs text-foreground-tertiary">Only the Studio models can pull stems apart. XL Studio is cleaner and roughly twice as slow.</span>
            </div>
            <Select ariaLabel="Stems model" value={chosen ?? tiers[0]!} onChange={setTier} variant="standard" size="sm" options={tiers.map((t) => ({ value: t, label: tierInfo[t].label }))} />
          </div>
        ) : (
          <div className="flex flex-col gap-1 rounded-xl border border-accent-warning/30 bg-accent-warning/10 px-4 py-3 text-sm">
            <span className="font-medium text-foreground-primary">{loading ? "Checking installed models" : "Stems need a Studio model"}</span>
            {!loading && (
              <span className="text-foreground-secondary">
                Download <Link to="/settings/models" className="text-accent-brand hover:underline" onClick={() => onOpenChange(false)}>Studio</Link> ({tierInfo.studio.sizeGb} GB) or XL Studio under Settings, Models, then come back here.
              </span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-xs text-foreground-tertiary">
            {ordered.length === 0 ? "Pick at least one stem" : `${ordered.length} ${ordered.length === 1 ? "stem" : "stems"}, each one is a full ${chosen ? tierInfo[chosen].label : "Studio"} render of the whole song`}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="aura" size="md" onClick={submit} disabled={!chosen || ordered.length === 0 || create.isPending}>
              <Layers size={16} strokeWidth={2} />
              {create.isPending ? "Starting" : ordered.length > 1 ? `Get ${ordered.length} stems` : "Get stem"}
            </Button>
          </div>
        </div>
      </div>
    </DialogShell>
  );
}
