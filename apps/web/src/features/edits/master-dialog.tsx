import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Drum, Flame, Loader2, Pause, Play, Scale, Sun, Replace, Music2 } from "lucide-react";
import { masterIntensities, masterIntensityInfo, masterPresets, masterStyleInfo, type MasterIntensity, type MasterPreset, type MasterStyle, type SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { SlideTabs } from "@/components/ui/slide-tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { LibraryPicker } from "@/features/create/library-picker";
import { useSongEdit } from "./audio-edit-dialog";

type Props = { song: SongSummary; open: boolean; onOpenChange: (open: boolean) => void };
type Mode = "presets" | "match";
type Side = "original" | "mastered";

const presetIcons: Record<MasterPreset, ReactNode> = {
  balanced: <Scale size={20} strokeWidth={1.75} />,
  punchy: <Drum size={20} strokeWidth={1.75} />,
  bright: <Sun size={20} strokeWidth={1.75} />,
  warm: <Flame size={20} strokeWidth={1.75} />,
};

function previewUrl(songId: string, style: MasterStyle | "original", intensity: MasterIntensity, referenceId?: string) {
  const q = new URLSearchParams({ songId, style, intensity });
  if (referenceId) q.set("referenceId", referenceId);
  return `/api/edits/preview?${q}`;
}

function useClip(url: string | null) {
  const [state, setState] = useState<{ url: string | null; blob: string | null; error: string }>({ url: null, blob: null, error: "" });
  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    let made: string | null = null;
    setState({ url, blob: null, error: "" });
    fetch(url, { signal: abort.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "The preview could not be made");
        made = URL.createObjectURL(await res.blob());
        setState({ url, blob: made, error: "" });
      })
      .catch((err: Error) => !abort.signal.aborted && setState({ url, blob: null, error: err.message }));
    return () => {
      abort.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [url]);
  return state.url === url ? state : { url, blob: null, error: "" };
}

function Preview({ original, mastered, slow }: { original: string; mastered: string | null; slow: boolean }) {
  const a = useClip(original);
  const b = useClip(mastered);
  const [side, setSide] = useState<Side>("mastered");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(30);
  const refs = { original: useRef<HTMLAudioElement>(null), mastered: useRef<HTMLAudioElement>(null) };
  const ready = !!a.blob && !!b.blob;
  const error = a.error || b.error;

  useEffect(() => {
    const on = refs[side].current;
    const off = refs[side === "original" ? "mastered" : "original"].current;
    if (!on || !off) return;
    off.pause();
    on.currentTime = time;
    if (playing && ready) void on.play().catch(() => setPlaying(false));
    else on.pause();
  }, [side, playing, ready, b.blob]);

  useEffect(() => () => setPlaying(false), []);

  const toggle = () => {
    if (!ready) return;
    if (!playing) usePlayer.getState().setPlaying(false);
    setPlaying(!playing);
  };

  const seek = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * length;
    setTime(at);
    const on = refs[side].current;
    if (on) on.currentTime = at;
  };

  const audio = (which: Side, src: string | null) => (
    <audio
      ref={refs[which]}
      src={src ?? undefined}
      preload="auto"
      onTimeUpdate={(e) => which === side && setTime(e.currentTarget.currentTime)}
      onLoadedMetadata={(e) => which === "mastered" && Number.isFinite(e.currentTarget.duration) && setLength(e.currentTarget.duration)}
      onEnded={() => which === side && (setPlaying(false), setTime(0))}
    />
  );

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-background-glass-thin p-4">
      {audio("original", a.blob)}
      {audio("mastered", b.blob)}
      <div className="flex items-center gap-3">
        <Button variant="primary" size="icon-lg" aria-label={playing ? "Pause the preview" : "Play the preview"} onClick={toggle} disabled={!ready}>
          {!ready && !error ? <Loader2 size={20} className="animate-spin" /> : playing ? <Pause size={20} fill="currentColor" strokeWidth={0} /> : <Play size={20} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
        </Button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3 text-xs text-foreground-tertiary">
            <span className="truncate">{error ? error : ready ? "The loudest 30 seconds of the song" : slow ? "Listening to both songs, this takes about half a minute" : "Making a preview"}</span>
            <span className="shrink-0 font-mono tabular-nums">
              {formatDuration(time)} / {formatDuration(length)}
            </span>
          </div>
          <div role="presentation" onClick={seek} className={cn("relative h-2 cursor-pointer overflow-hidden rounded-full bg-background-glass-thick", !ready && "pointer-events-none opacity-50")}>
            <div className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-linear", side === "mastered" ? "bg-accent-brand" : "bg-foreground-tertiary")} style={{ width: `${Math.min(100, (time / Math.max(length, 0.1)) * 100)}%` }} />
          </div>
        </div>
      </div>
      <SlideTabs<Side>
        ariaLabel="Hear the original or the master"
        value={side}
        onChange={setSide}
        options={[
          { value: "original", label: "Original" },
          { value: "mastered", label: "Mastered" },
        ]}
      />
    </div>
  );
}

function PresetCard({ preset, selected, onSelect }: { preset: MasterPreset; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex flex-col items-start gap-2 rounded-2xl p-3.5 text-left transition-[background-color,box-shadow] duration-150",
        selected ? "bg-background-glass-thick shadow-[inset_0_0_0_1.5px_var(--color-accent-brand)]" : "bg-background-glass-thin hover:bg-background-glass-thick",
      )}
    >
      <span className={cn("flex size-9 items-center justify-center rounded-xl", selected ? "bg-accent-brand/15 text-accent-brand" : "bg-background-tertiary text-foreground-secondary")}>{presetIcons[preset]}</span>
      <span className="text-sm font-medium text-foreground-primary">{masterStyleInfo[preset].label}</span>
      <span className="text-xs leading-snug text-foreground-tertiary">{masterStyleInfo[preset].hint}</span>
    </button>
  );
}

function ReferenceCard({ reference, onPick }: { reference: SongSummary | null; onPick: () => void }) {
  if (!reference)
    return (
      <button type="button" onClick={onPick} className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border-primary px-4 py-7 text-center transition-colors hover:bg-background-glass-thin">
        <span className="flex size-10 items-center justify-center rounded-full bg-background-tertiary text-foreground-secondary">
          <Music2 size={18} strokeWidth={1.75} />
        </span>
        <span className="text-sm font-medium">Pick a song to match</span>
        <span className="max-w-sm text-xs text-foreground-tertiary">Any finished song in your library works, including ones you imported. Your song gets its tone, loudness and stereo width.</span>
      </button>
    );
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-background-glass-thin p-3">
      <img src={songArtUrl(reference.artSeed)} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[11px] tracking-[0.08em] text-foreground-tertiary uppercase">Matching</span>
        <span className="truncate text-sm font-medium">{reference.title}</span>
      </span>
      <Button variant="standard" size="sm" onClick={onPick}>
        <Replace size={14} />
        Change
      </Button>
    </div>
  );
}

export function MasterDialog({ song, open, onOpenChange }: Props) {
  const [mode, setMode] = useState<Mode>("presets");
  const [preset, setPreset] = useState<MasterPreset>("balanced");
  const [intensity, setIntensity] = useState<MasterIntensity>("normal");
  const [reference, setReference] = useState<SongSummary | null>(null);
  const [picking, setPicking] = useState(false);
  const edit = useSongEdit();
  const style: MasterStyle = mode === "match" ? "match" : preset;
  const canMaster = mode === "presets" || !!reference;
  const masteredUrl = canMaster ? previewUrl(song.id, style, intensity, reference?.id) : null;

  const submit = () => {
    edit.mutate(
      { songId: song.id, kind: "master", masterStyle: style, masterIntensity: intensity, referenceId: reference?.id },
      {
        onSuccess: (r) => {
          toast.success(`Mastering ${r.song.title}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <>
      <DialogShell open={open} onOpenChange={onOpenChange} label="Master" className="max-w-xl gap-4 rounded-[2rem] border border-border-primary p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <BaseDialog.Title className="text-lg font-medium">Master</BaseDialog.Title>
            <BaseDialog.Description className="text-sm text-foreground-tertiary">Makes a mastered copy of {song.title}. The original stays as it is.</BaseDialog.Description>
          </div>
          <DialogClose />
        </div>
        <div className="-mx-5 flex min-h-0 flex-col gap-4 overflow-y-auto px-5">
          <SlideTabs<Mode>
            ariaLabel="How to master"
            value={mode}
            onChange={setMode}
            options={[
              { value: "presets", label: "Presets" },
              { value: "match", label: "Match a Song" },
            ]}
          />
          {mode === "presets" ? (
            <>
              <div role="radiogroup" aria-label="Preset" className="grid grid-cols-2 gap-2">
                {masterPresets.map((p) => (
                  <PresetCard key={p} preset={p} selected={preset === p} onSelect={() => setPreset(p)} />
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium">Intensity</span>
                  <span className="text-xs text-foreground-tertiary">{masterIntensityInfo[intensity].hint}</span>
                </div>
                <SlideTabs<MasterIntensity> ariaLabel="Intensity" value={intensity} onChange={setIntensity} options={masterIntensities.map((v) => ({ value: v, label: masterIntensityInfo[v].label }))} />
              </div>
            </>
          ) : (
            <ReferenceCard reference={reference} onPick={() => setPicking(true)} />
          )}
          {masteredUrl && <Preview original={previewUrl(song.id, "original", "normal")} mastered={masteredUrl} slow={mode === "match"} />}
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={edit.isPending || !canMaster}>
            {edit.isPending ? "Starting" : "Master"}
          </Button>
        </div>
      </DialogShell>
      <LibraryPicker open={picking} onOpenChange={setPicking} onPick={setReference} audioOnly excludeId={song.id} title="Pick a song to match" description="Your song will take on its tone, loudness and width" />
    </>
  );
}
