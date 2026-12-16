import { useState } from "react";
import { Link } from "react-router";
import { Check } from "lucide-react";
import { stemLabels, stemTracks, type SongSummary, type StemTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreate } from "@/features/songs/use-songs";
import { useStemModels } from "./use-stem-models";

const starting: StemTrack[] = ["vocals", "drums", "bass", "guitar", "keyboard"];

export function StudioExtract({ song, onDone }: { song: SongSummary; onDone: () => void }) {
  const [tracks, setTracks] = useState<StemTrack[]>(starting);
  const [pick, setPick] = useState<string | null>(null);
  const { models, preferred, loading } = useStemModels({ extract: true });
  const create = useCreate();
  const chosen = models.find((m) => m.value === pick) ?? preferred;
  const ordered = stemTracks.filter((t) => tracks.includes(t));
  const toggle = (t: StemTrack) => setTracks((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const ready = !!chosen && ordered.length > 0 && !create.isPending;

  const submit = () => {
    if (!ready || !chosen) return;
    create.mutate(
      {
        mode: "advanced",
        styles: "",
        workspaceId: song.workspaceId,
        modelTier: chosen.modelTier,
        customModel: chosen.customModel,
        audio: { source: { songId: song.id }, mode: "stems", tracks: ordered },
      },
      {
        onSuccess: () => {
          toast.success(`Extracting ${ordered.length} ${ordered.length === 1 ? "stem" : "stems"} from ${song.title} with ${chosen.label}`);
          onDone();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  if (models.length === 0) {
    return (
      <p className="mt-3 text-xs text-accent-warning">
        {loading ? "Checking installed models" : <>Extracting with a model needs XL Studio or Studio, the Turbo Studio models only hand back the whole song. Get one under <Link to="/settings/models" className="text-accent-brand hover:underline" onClick={onDone}>Settings, Models</Link> or use the UVR models.</>}
      </p>
    );
  }

  return (
    <>
      <div className="mt-3 grid grid-cols-4 gap-1.5" role="group" aria-label="Stems to extract">
        {stemTracks.map((t) => {
          const on = tracks.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(t)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-left text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
                on ? "bg-background-tertiary text-foreground-primary ring-1 ring-accent-brand/70 ring-inset" : "bg-background-glass-thick text-foreground-secondary hover:text-foreground-primary",
              )}
            >
              <span className={cn("flex size-3.5 shrink-0 items-center justify-center rounded-full border", on ? "border-accent-brand bg-accent-brand text-white" : "border-border-primary")}>{on && <Check size={9} strokeWidth={3} />}</span>
              <span className="truncate">{stemLabels[t]}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-foreground-primary/40">The model rebuilds each part from the mix instead of cutting it out, so a stem can drift from the original a little.</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <Select ariaLabel="Extract model" className="min-w-0" value={chosen?.value ?? models[0]!.value} onChange={setPick} variant="standard" size="sm" options={models.map(({ value, label, description }) => ({ value, label, description }))} />
        <Button variant="aura" size="sm" onClick={submit} disabled={!ready} className="h-8 w-[6.75rem] shrink-0 text-xs">
          {create.isPending ? "Starting" : "Extract"}
        </Button>
      </div>
    </>
  );
}
