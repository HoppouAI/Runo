import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Pause, Play, Plus, Search, X } from "lucide-react";
import { autoParts, megaStems, sepLabels, sepParts, splitHints, splitTargets, type SepPart, type SeparateMode, type SongSummary, type SplitTarget } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSongPeaks } from "@/features/create/use-audio-source";
import { Waveform } from "@/features/create/waveform";
import { usePlayer } from "@/features/player/player-store";
import { useSeparate } from "@/features/songs/use-songs";
import { useSettings } from "@/features/setup/use-setup";
import { StudioExtract } from "./studio-extract";

type Props = { song: SongSummary; open: boolean; onOpenChange: (open: boolean) => void };

const tabs: { value: SeparateMode; label: string }[] = [
  { value: "auto", label: "Auto split" },
  { value: "split", label: "Split from mix" },
  { value: "advanced", label: "Advanced split" },
];

const vocalParts = new Set<SepPart>(["vocals", "lead_vocal", "backing_vocals"]);

type Separator = "uvr" | "studio";

const separators: { value: Separator; label: string }[] = [
  { value: "uvr", label: "UVR models" },
  { value: "studio", label: "Studio model" },
];

export function GetStemsDialog({ song, open, onOpenChange }: Props) {
  const [mode, setMode] = useState<SeparateMode>("auto");
  const [target, setTarget] = useState<SplitTarget>("lead_vocal");
  const [parts, setParts] = useState<SepPart[]>(["vocals", "instrumental"]);
  const [dry, setDry] = useState(false);
  const [separator, setSeparator] = useState<Separator>("uvr");
  const status = useEngineStatus();
  const separate = useSeparate();
  const megaOn = useSettings().data?.megaStems ?? false;
  const shown = megaOn ? [...tabs, { value: "mega" as const, label: "Mega split" }] : tabs;
  const ready = mode === "mega" ? (status.data?.megaReady ?? false) : (status.data?.stemsReady ?? false);

  useEffect(() => {
    if (!open) return;
    setMode("auto");
    setTarget("lead_vocal");
    setParts(["vocals", "instrumental"]);
    setDry(false);
  }, [open]);

  const ordered = useMemo(() => sepParts.filter((p) => parts.includes(p)), [parts]);
  const hasVocal = ordered.some((p) => vocalParts.has(p));
  const count = mode === "mega" ? megaStems.length : mode === "auto" ? autoParts.length : mode === "split" ? 2 : ordered.length + (dry && hasVocal ? 1 : 0);
  const canSubmit = ready && !separate.isPending && (mode !== "advanced" || ordered.length > 0);

  const toggle = (p: SepPart) => setParts((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  const submit = () => {
    if (!canSubmit) return;
    const body = mode === "split" ? { mode, target } : mode === "advanced" ? { mode, parts: ordered, dry: dry && hasVocal } : { mode };
    const many = mode === "mega" || mode === "auto";
    separate.mutate(
      { id: song.id, body },
      {
        onSuccess: (r) => {
          toast.success(many ? `Splitting ${song.title}, silent stems get dropped when it is done` : `Extracting ${r.songs.length} ${r.songs.length === 1 ? "stem" : "stems"} from ${song.title}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label="Extract Stems" className="max-w-xl rounded-2xl border border-border-primary">
      <div className="flex items-center justify-between gap-4 p-5 pb-4">
        <h2 className="text-2xl font-medium text-foreground-primary">Extract Stems</h2>
        <Button variant="tertiary" size="icon-xs" aria-label="Close" onClick={() => onOpenChange(false)}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col overflow-y-auto px-5 pb-5">
        <div className="rounded-xl bg-background-glass-thin pt-4">
          <SourceRows song={song} />

          <div className="mt-3 border-t border-border-primary px-4 pt-3 pb-3">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-xs text-foreground-tertiary">Separate with</span>
              <div role="radiogroup" aria-label="Separate with" className="flex gap-0.5 rounded-lg bg-background-glass-thick p-0.5">
                {separators.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={separator === o.value}
                    onClick={() => setSeparator(o.value)}
                    className={cn("rounded-md px-2.5 py-1 text-xs font-medium text-foreground-tertiary transition-colors hover:text-foreground-primary", separator === o.value && "bg-background-fog-thick text-foreground-primary")}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {separator === "studio" ? (
              <StudioExtract song={song} onDone={() => onOpenChange(false)} />
            ) : (
              <>
                <div className="flex gap-1.5" role="tablist" aria-label="Split mode">
                  {shown.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      role="tab"
                      aria-selected={mode === t.value}
                      onClick={() => setMode(t.value)}
                      className={cn(
                        "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-full text-xs leading-4 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
                        mode === t.value ? "bg-foreground-primary text-background-primary" : "bg-background-glass-thick text-foreground-secondary hover:text-foreground-primary",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {mode === "advanced" && <AdvancedPicker parts={parts} onToggle={toggle} dry={dry} onDry={setDry} hasVocal={hasVocal} />}

                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    {!ready ? (
                      <span className="text-xs text-accent-warning">{status.isLoading ? "Checking the stem models" : mode === "mega" ? "The 53 stem model is missing from the models folder" : "The stem models are missing from the models folder"}</span>
                    ) : mode === "mega" ? (
                      <span className="text-xs text-foreground-primary/40">One big model, up to {megaStems.length} instruments. Silent ones are skipped. Takes about as long as the song.</span>
                    ) : mode === "auto" ? (
                      <span className="text-xs text-foreground-primary/40">Auto extract from a list of {autoParts.length} instruments. Silent ones are skipped.</span>
                    ) : mode === "split" ? (
                      <>
                        <TargetPicker value={target} onChange={setTarget} />
                        <Plus size={12} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
                        <span className="truncate rounded-full border border-border-secondary bg-background-glass-thick px-3 py-1 text-xs font-medium text-foreground-secondary">Everything but {sepLabels[target]}</span>
                      </>
                    ) : (
                      <span className="text-xs text-foreground-primary/40">{ordered.length === 0 ? "Pick at least one stem" : `${count} ${count === 1 ? "stem" : "stems"}`}</span>
                    )}
                  </div>
                  <Button variant="aura" size="sm" onClick={submit} disabled={!canSubmit} className="h-8 w-[6.75rem] shrink-0 text-xs">
                    {separate.isPending ? "Starting" : "Extract"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
        {separator === "uvr" && !ready && !status.isLoading && (
          <p className="mt-3 text-xs text-foreground-tertiary">{mode === "mega" ? "Mega split needs bs-roformer-mega53-mvsep-F16.gguf in the models folder." : "Stems use four BS-RoFormer models. Put the files in the models folder, then restart Runo."}</p>
        )}
      </div>
    </DialogShell>
  );
}

function SourceRows({ song }: { song: SongSummary }) {
  const peaks = useSongPeaks(song.id, song.status === "done");
  const current = usePlayer((s) => s.queue[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => (s.queue[s.index]?.id === song.id ? s.position : null));
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const seek = usePlayer((s) => s.seek);
  const active = current && playing;

  const onPlay = () => {
    if (current) toggle();
    else play(song);
  };

  const onSeek = (seconds: number) => {
    if (!current) play(song);
    else if (!playing) toggle();
    seek(seconds);
  };

  return (
    <>
      <div className="flex items-center gap-3 px-4">
        <img src={songArtUrl(song.artSeed)} alt="" className="h-[3.1875rem] w-[2.375rem] shrink-0 rounded object-cover" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link to={`/song/${song.id}`} className="truncate text-sm text-foreground-primary hover:underline">
            {song.title}
          </Link>
          {song.caption && <span className="line-clamp-1 text-xs text-foreground-tertiary">{song.caption}</span>}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between px-4">
        <button type="button" onClick={onPlay} className="flex items-center gap-1.5 text-xs text-foreground-tertiary hover:text-foreground-primary">
          {active ? <Pause size={10} strokeWidth={0} fill="currentColor" /> : <Play size={10} strokeWidth={0} fill="currentColor" />}
          Full Song
        </button>
        <span className="font-mono text-[10px] text-foreground-tertiary tabular-nums">
          {position !== null ? `${formatDuration(position)} / ` : ""}
          {formatDuration(song.duration)}
        </span>
      </div>
      <div className="mt-1.5 px-4">
        {peaks.data ? (
          <Waveform compact peaks={peaks.data.peaks} duration={song.duration} mode="plain" rangeStart={0} rangeEnd={song.duration} extendBy={0} position={position} playing={active} onSeek={onSeek} />
        ) : (
          <div className="h-[2.6875rem] rounded-md bg-background-glass-thin" />
        )}
      </div>
    </>
  );
}

function TargetPicker({ value, onChange }: { value: SplitTarget; onChange: (t: SplitTarget) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const list = splitTargets.filter((t) => !q || sepLabels[t].toLowerCase().includes(q));

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery("");
      }}
    >
      <Popover.Trigger
        render={
          <button type="button" className="flex shrink-0 items-center gap-1 rounded-full border border-border-secondary bg-background-glass-thick px-3 py-1 text-xs font-medium text-foreground-primary outline-none hover:bg-background-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/60">
            {sepLabels[value]}
            <ChevronDown size={12} strokeWidth={2} className="text-foreground-tertiary" />
          </button>
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50 outline-none">
          <Popover.Popup aria-label="Stem to split out" className="popup flex w-48 flex-col overflow-hidden rounded-xl bg-background-secondary/90 p-1 backdrop-blur-lg">
            <div className="flex items-center gap-1.5 px-2 py-1.5">
              <Search size={12} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && list[0]) {
                    onChange(list[0]);
                    setOpen(false);
                    setQuery("");
                  }
                }}
                placeholder="Search..."
                className="min-w-0 flex-1 bg-transparent text-xs text-foreground-primary outline-none placeholder:text-foreground-tertiary"
              />
            </div>
            <div className="flex max-h-48 flex-col overflow-y-auto" role="listbox">
              {list.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="option"
                  aria-selected={t === value}
                  title={splitHints[t]}
                  onClick={() => {
                    onChange(t);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground-primary hover:bg-background-glass-thick"
                >
                  {sepLabels[t]}
                  {t === value && <Check size={12} strokeWidth={2.5} className="shrink-0 text-accent-brand" />}
                </button>
              ))}
              {list.length === 0 && <span className="px-2 py-1.5 text-xs text-foreground-tertiary">No match</span>}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function AdvancedPicker({ parts, onToggle, dry, onDry, hasVocal }: { parts: SepPart[]; onToggle: (p: SepPart) => void; dry: boolean; onDry: (v: boolean) => void; hasVocal: boolean }) {
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stems to extract">
        {sepParts.map((p) => {
          const on = parts.includes(p);
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(p)}
              className={cn(
                "flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
                on ? "border-accent-brand/70 bg-accent-brand/15 text-foreground-primary" : "border-border-secondary bg-background-glass-thick text-foreground-secondary hover:text-foreground-primary",
              )}
            >
              {on && <Check size={11} strokeWidth={2.5} />}
              {sepLabels[p]}
            </button>
          );
        })}
      </div>
      <label className={cn("flex items-center justify-between gap-4", !hasVocal && "opacity-40")}>
        <span className="flex flex-col">
          <span className="text-xs font-medium text-foreground-primary">Remove reverb</span>
          <span className="text-xs text-foreground-primary/40">Dry vocals, plus the reverb on its own track</span>
        </span>
        <Switch checked={dry && hasVocal} onChange={onDry} disabled={!hasVocal} label="Remove reverb from vocals" />
      </label>
    </div>
  );
}
