import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Check, Piano, X } from "lucide-react";
import { instrumentalParts, maxModeFactor, stemLabels, stemTracks, tierInfo, type SongSummary, type StemTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { useCreate } from "@/features/songs/use-songs";
import { useSettings } from "@/features/setup/use-setup";
import { useStemModels } from "./use-stem-models";

type Props = { song: SongSummary; open: boolean; onOpenChange: (open: boolean) => void };

const choices = stemTracks.filter((t) => t !== "vocals" && t !== "backing_vocals");

export function AddInstrumentalDialog({ song, open, onOpenChange }: Props) {
  const [parts, setParts] = useState<StemTrack[]>(instrumentalParts);
  const [styles, setStyles] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [max, setMax] = useState(false);
  const { models, preferred, loading } = useStemModels();
  const overrideSteps = useSettings().data?.advanced.steps ?? 0;
  const create = useCreate();

  useEffect(() => {
    if (!open) return;
    setParts(instrumentalParts);
    setStyles("");
    setPick(null);
    setMax(false);
  }, [open]);

  const chosen = models.find((m) => m.value === pick) ?? preferred;
  const ready = !!chosen && parts.length > 0;
  const turboSteps = chosen?.turbo ? chosen.steps : 0;
  const toggle = (t: StemTrack) => setParts((cur) => (cur.includes(t) ? cur.filter((p) => p !== t) : [...cur, t]));

  const submit = () => {
    if (!ready || !chosen) return;
    create.mutate(
      {
        mode: "advanced",
        styles: styles.trim(),
        workspaceId: song.workspaceId,
        modelTier: chosen.modelTier,
        customModel: chosen.customModel,
        maxMode: turboSteps > 0 && max,
        audio: { source: { songId: song.id }, mode: "edit-instruments", tracks: parts },
      },
      {
        onSuccess: () => {
          toast.success(`Building a new instrumental for ${song.title}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label="Add Instrumental" className="max-w-xl rounded-2xl border border-border-primary">
      <div className="flex items-start justify-between gap-4 p-5 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <img src={songArtUrl(song.artSeed)} alt="" className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-border-primary" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="flex items-center gap-2 text-lg font-medium text-foreground-primary">
              <Piano size={18} strokeWidth={1.75} />
              Add Instrumental
            </h2>
            <p className="truncate text-sm text-foreground-tertiary">A new backing track under the vocals of {song.title}</p>
          </div>
        </div>
        <Button variant="tertiary" size="icon-xs" aria-label="Close" onClick={() => onOpenChange(false)}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5">
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Instruments to add">
          {choices.map((t) => {
            const on = parts.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t)}
                className={cn(
                  "flex h-10 items-center gap-2 rounded-xl px-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
                  on ? "bg-background-tertiary text-foreground-primary ring-1 ring-accent-brand/70 ring-inset" : "bg-background-glass-thin text-foreground-secondary hover:bg-background-glass-thick",
                )}
              >
                <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border transition-colors", on ? "border-accent-brand bg-accent-brand text-white" : "border-border-primary")}>{on && <Check size={10} strokeWidth={3} />}</span>
                <span className="truncate">{stemLabels[t]}</span>
              </button>
            );
          })}
        </div>

        <Field label="Style of the new instrumental" hint="Leave empty to keep the song's own styles">
          <Textarea value={styles} onChange={(e) => setStyles(e.target.value.slice(0, 1000))} placeholder={song.caption || "upbeat funk, slap bass, tight drums, bright rhodes"} className="min-h-20" />
        </Field>

        {models.length > 0 && (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-background-glass-thin px-4 py-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground-primary">Model</span>
              <span className="text-xs text-foreground-tertiary">Only the Studio models can build a band around a vocal. It keeps the tempo, key and length of the song.</span>
            </div>
            <Select ariaLabel="Add instrumental model" className="max-w-[13rem] shrink-0" value={chosen?.value ?? models[0]!.value} onChange={setPick} variant="standard" size="sm" options={models.map(({ value, label, description }) => ({ value, label, description }))} />
          </div>
        )}

        {turboSteps > 0 && (
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-background-glass-thin px-4 py-3">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground-primary">Max Mode</span>
              <span className="text-xs text-foreground-tertiary">
                {overrideSteps > 0 ? `Off for now, your Diffusion steps override under Settings, Generation is set to ${overrideSteps}.` : `Renders at ${turboSteps * maxModeFactor} steps instead of ${turboSteps} for a cleaner band, takes a bit longer.`}
              </span>
            </span>
            <Switch checked={max && overrideSteps <= 0} onChange={setMax} disabled={overrideSteps > 0} label="Max Mode" />
          </label>
        )}

        {models.length === 0 && (
          <div className="flex flex-col gap-1 rounded-xl border border-accent-warning/30 bg-accent-warning/10 px-4 py-3 text-sm">
            <span className="font-medium text-foreground-primary">{loading ? "Checking installed models" : "Adding an instrumental needs a Studio model"}</span>
            {!loading && (
              <span className="text-foreground-secondary">
                Download <Link to="/settings/models" className="text-accent-brand hover:underline" onClick={() => onOpenChange(false)}>Studio</Link> ({tierInfo.studio.sizeGb} GB) or XL Studio under Settings, Models, then come back here.
              </span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-xs text-foreground-tertiary">The vocals get pulled out of the song first, then a new band is played around them. You get it as its own row.</span>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="aura" size="md" onClick={submit} disabled={!ready || create.isPending}>
              <Piano size={16} strokeWidth={2} />
              {create.isPending ? "Starting" : "Add instrumental"}
            </Button>
          </div>
        </div>
      </div>
    </DialogShell>
  );
}
