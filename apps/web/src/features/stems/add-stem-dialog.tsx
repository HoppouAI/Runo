import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Check, ListPlus, X } from "lucide-react";
import { modelTiers, stemLabels, stemTracks, tierInfo, type ModelTier, type Song, type StemTrack } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCreate } from "@/features/songs/use-songs";

type Props = { song: Song; open: boolean; onOpenChange: (open: boolean) => void };

export function useStemTiers() {
  const status = useEngineStatus();
  const settings = useSettings();
  const installed = status.data?.installedTiers ?? [];
  const tiers = modelTiers.filter((t) => tierInfo[t].stems && installed.includes(t));
  const current = settings.data?.modelTier;
  const preferred = current && tiers.includes(current) ? current : tiers[0] ?? null;
  return { tiers, preferred, loading: status.isLoading || settings.isLoading };
}

const ideas: Partial<Record<StemTrack, string>> = {
  vocals: "soft female lead vocal, close and breathy, sits on top of the mix",
  backing_vocals: "layered oohs and harmonies under the chorus, warm and wide",
  drums: "tight acoustic drum kit, brushed snare, light ride cymbal",
  bass: "round upright bass, walking line, follows the chords",
  guitar: "funky wah guitar riff, syncopated, plays in the chorus",
  keyboard: "warm rhodes chords with a little tremolo",
  percussion: "shaker and congas, laid back groove",
  strings: "sweeping string pad, swells into the chorus",
  synth: "arpeggiated analog synth, bright and bubbly",
  fx: "vinyl crackle, tape stops and risers into each chorus",
  brass: "punchy horn section stabs on the downbeats",
  woodwinds: "airy flute countermelody in the verses",
};

const isVocal = (t: StemTrack) => t === "vocals" || t === "backing_vocals";

export function AddStemDialog({ song, open, onOpenChange }: Props) {
  const [track, setTrack] = useState<StemTrack>("guitar");
  const [description, setDescription] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [tier, setTier] = useState<ModelTier | null>(null);
  const { tiers, preferred, loading } = useStemTiers();
  const create = useCreate();

  useEffect(() => {
    if (!open) return;
    setTrack("guitar");
    setDescription("");
    setLyrics("");
    setTier(null);
  }, [open]);

  const chosen = tier && tiers.includes(tier) ? tier : preferred;
  const vocal = isVocal(track);
  const ready = !!chosen && description.trim().length > 0 && (!vocal || lyrics.trim().length > 0);

  const submit = () => {
    if (!ready || !chosen) return;
    create.mutate(
      {
        mode: "advanced",
        styles: description.trim(),
        lyrics: vocal ? lyrics.trim() : "",
        instrumental: !vocal,
        workspaceId: song.workspaceId,
        modelTier: chosen,
        audio: { source: { songId: song.id }, mode: "add-stem", tracks: [track] },
      },
      {
        onSuccess: () => {
          toast.success(`Adding ${stemLabels[track].toLowerCase()} to ${song.title}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label="Add Stem" className="max-w-xl rounded-2xl border border-border-primary">
      <div className="flex items-start justify-between gap-4 p-5 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <img src={songArtUrl(song.artSeed)} alt="" className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-border-primary" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="flex items-center gap-2 text-lg font-medium text-foreground-primary">
              <ListPlus size={18} strokeWidth={1.75} />
              Add Stem
            </h2>
            <p className="truncate text-sm text-foreground-tertiary">Play a new part over {song.title}</p>
          </div>
        </div>
        <Button variant="tertiary" size="icon-xs" aria-label="Close" onClick={() => onOpenChange(false)}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5">
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Part to add">
          {stemTracks.map((t) => {
            const on = t === track;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setTrack(t)}
                className={cn(
                  "flex h-10 items-center gap-2 rounded-xl px-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
                  on ? "bg-background-tertiary text-foreground-primary ring-1 ring-accent-brand/70 ring-inset" : "bg-background-glass-thin text-foreground-secondary hover:bg-background-glass-thick",
                )}
              >
                <span className={cn("flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors", on ? "border-accent-brand bg-accent-brand text-white" : "border-border-primary")}>{on && <Check size={10} strokeWidth={3} />}</span>
                <span className="truncate">{stemLabels[t]}</span>
              </button>
            );
          })}
        </div>

        <Field label={`Describe the ${stemLabels[track].toLowerCase()}`} hint="Sound, playing style, where it sits">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value.slice(0, 1000))} placeholder={ideas[track]} className="min-h-20" />
        </Field>

        {vocal && (
          <Field label="Lyrics for the new vocal" hint="Section tags work here too">
            <Textarea value={lyrics} onChange={(e) => setLyrics(e.target.value.slice(0, 5000))} placeholder={"[Verse]\nThe words the new voice should sing"} className="min-h-28 font-mono text-xs" />
          </Field>
        )}

        {tiers.length > 0 ? (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-background-glass-thin px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground-primary">Model</span>
              <span className="text-xs text-foreground-tertiary">Only the Studio models can play along to a song. The new part follows the tempo, key and length of the source.</span>
            </div>
            <Select ariaLabel="Add stem model" value={chosen ?? tiers[0]!} onChange={setTier} variant="standard" size="sm" options={tiers.map((t) => ({ value: t, label: tierInfo[t].label }))} />
          </div>
        ) : (
          <div className="flex flex-col gap-1 rounded-xl border border-accent-warning/30 bg-accent-warning/10 px-4 py-3 text-sm">
            <span className="font-medium text-foreground-primary">{loading ? "Checking installed models" : "Adding a part needs a Studio model"}</span>
            {!loading && (
              <span className="text-foreground-secondary">
                Download <Link to="/settings/models" className="text-accent-brand hover:underline" onClick={() => onOpenChange(false)}>Studio</Link> ({tierInfo.studio.sizeGb} GB) or XL Studio under Settings, Models, then come back here.
              </span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-xs text-foreground-tertiary">You get a new version of the whole song with the part played on top, as its own row.</span>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="aura" size="md" onClick={submit} disabled={!ready || create.isPending}>
              <ListPlus size={16} strokeWidth={2} />
              {create.isPending ? "Starting" : `Add ${stemLabels[track].toLowerCase()}`}
            </Button>
          </div>
        </div>
      </div>
    </DialogShell>
  );
}
