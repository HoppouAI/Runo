import { Loader2, Pause, Play, X } from "lucide-react";
import { sampleLimits, sampleSongLength, type AudioMode, type SamplePlacement, type Song } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useModelEngine } from "@/features/setup/use-setup";
import { useSong } from "@/features/songs/use-songs";
import { useCreateStore } from "./create-store";
import { CoverGoalRow } from "./cover-goals";
import { useSongPeaks } from "./use-audio-source";
import { Waveform, type WaveformMode } from "./waveform";

type Mode = Extract<AudioMode, "cover" | "cover-v2" | "sample" | "remaster" | "extend" | "replace">;

const modeOptions: { value: Mode; label: string; description: string }[] = [
  { value: "cover", label: "Cover", description: "Reinterpret the song in your styles" },
  { value: "cover-v2", label: "Cover V2", description: "Keep the melody and vocal line, restyle the rest" },
  { value: "sample", label: "Sample", description: "Use a slice of audio inside a new track" },
  { value: "remaster", label: "Remaster", description: "Same song, cleaner render" },
  { value: "extend", label: "Extend", description: "Continue the song from the end" },
  { value: "replace", label: "Replace Section", description: "Regenerate a time range" },
];

const waveformMode: Record<Mode, WaveformMode> = { cover: "plain", "cover-v2": "plain", sample: "range", remaster: "plain", extend: "extend", replace: "range" };

const hint: Record<Mode, string> = {
  cover: "",
  "cover-v2": "",
  sample: "",
  remaster: "Keeps the melody and structure, re-renders it with the source as a timbre reference.",
  extend: "Drag the marker to pick how much to add after the end.",
  replace: "Drag the handles around the part you want regenerated.",
};

const yue2Hint: Record<Mode, string> = {
  cover: "YuE2 writes down the melody, then sings it again with your lyrics and style. The original recording, voice and mix are not reused, so Audio Influence does not apply.",
  "cover-v2": "YuE2 cannot do Cover V2, pick an ACE-Step model or use Cover.",
  sample: "YuE2 cannot sample, pick an ACE-Step model.",
  remaster: "YuE2 cannot remaster, pick an ACE-Step model.",
  extend: "YuE2 cannot extend, pick an ACE-Step model.",
  replace: "YuE2 cannot replace a section, pick an ACE-Step model.",
};

const preparing: Partial<Record<Song["status"], string>> = {
  queued: "Waiting to import",
  planning: "Converting the audio",
  generating: "Encoding for the engine",
  finishing: "Listening for style and lyrics",
};

export function sourceReady(song: Song | undefined, yue2 = false) {
  return !!song && song.status === "done" && (yue2 || song.hasLatent);
}

const placements: { value: SamplePlacement; label: string; hint: string }[] = [
  { value: "loop", label: "Chop", hint: "Builds a whole new song on the slice. It repeats through the track and gets flipped into your styles with your lyrics on top, nothing else from the original comes along. Audio Influence under More Options sets how recognizable it stays." },
  { value: "intro", label: "As-is", hint: "Opens a new song with the slice untouched, then the rest of the song is written fresh in your styles after it." },
];

function SampleRow({ sliceSeconds, placement, onPlacement }: { sliceSeconds: number; placement: SamplePlacement; onPlacement: (p: SamplePlacement) => void }) {
  const length = useCreateStore((s) => s.duration) || sampleSongLength(sliceSeconds);
  const info = placements.find((p) => p.value === placement) ?? placements[0]!;
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="How the sample is used" className="flex flex-wrap gap-1.5">
        {placements.map((p) => (
          <button
            key={p.value}
            type="button"
            role="radio"
            aria-checked={placement === p.value}
            onClick={() => onPlacement(p.value)}
            className={cn("h-8 rounded-full px-3 text-xs font-medium transition-colors", placement === p.value ? "bg-foreground-primary text-background-primary" : "bg-background-fog-thick text-foreground-secondary hover:text-foreground-primary")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-foreground-tertiary">
        {info.hint} Sampling {formatDuration(sliceSeconds)}, the new song runs {formatDuration(length)}, set Duration under More Options to change it.
      </p>
    </div>
  );
}

export function AudioCard() {
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const yue2 = useModelEngine() === "yue2";
  const flowEdit = useEngineStatus().data?.features?.flowEdit ?? false;
  const detail = useSong(audio?.songId ?? null);
  const song = detail.data?.song;
  const ready = sourceReady(song, yue2);
  const peaks = useSongPeaks(audio?.songId ?? null, !!song && song.status === "done");
  const current = usePlayer((s) => s.queue[s.index]?.id === audio?.songId);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => (s.queue[s.index]?.id === audio?.songId ? s.position : null));
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const seek = usePlayer((s) => s.seek);
  if (!audio) return null;
  const mode = (modeOptions.some((m) => m.value === audio.mode) ? audio.mode : "cover") as Mode;
  const duration = song?.duration || audio.duration;
  const update = (patch: Partial<NonNullable<typeof audio>>) => set({ audio: { ...audio, ...patch } });
  const changeMode = (next: Mode) => {
    if (next !== "sample" || audio.mode === "sample") return update({ mode: next });
    const whole = audio.rangeStart <= 0 && (audio.rangeEnd || duration) >= duration;
    const end = whole ? Math.min(duration, sampleLimits.pick) : Math.min(audio.rangeEnd || duration, duration);
    set({ audio: { ...audio, mode: next, placement: audio.placement ?? "loop", rangeEnd: end }, audioInfluence: 60 });
  };
  const onRange = (rangeStart: number, rangeEnd: number) => update({ rangeStart, rangeEnd });
  const failed = song?.status === "failed";
  const status = song ? preparing[song.status] : "";
  const stale = !!song && song.status === "done" && !song.hasLatent && !yue2;
  const options = yue2
    ? modeOptions.map((m) => (m.value === "cover" ? m : { ...m, disabled: true, description: "Needs an ACE-Step model" }))
    : modeOptions.map((m) => (m.value === "cover-v2" && !flowEdit ? { ...m, disabled: true, description: "Needs a newer engine build" } : m));

  const onPlay = () => {
    if (!song || song.status !== "done") return;
    if (current) toggle();
    else play(song);
  };

  const onSeek = (seconds: number) => {
    if (!song || song.status !== "done") return;
    if (!current) play(song);
    else if (!playing) toggle();
    seek(seconds);
  };

  return (
    <section className="flex flex-col gap-3 overflow-hidden rounded-2xl bg-background-fog-thin p-4 text-sm animate-fade-in">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onPlay} disabled={!song || song.status !== "done"} aria-label={current && playing ? "Pause" : "Play"} className="group relative size-12 shrink-0 overflow-hidden rounded-lg">
          <img src={songArtUrl(song?.artSeed ?? audio.songId)} alt="" className={cn("size-full object-cover", status && "animate-shimmer")} />
          {song?.status === "done" && (
            <span className={cn("absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity", current && playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
              {current && playing ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
            </span>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{song?.title ?? audio.title}</p>
          <p className={cn("flex items-center gap-1 text-xs tabular-nums", failed ? "text-accent-error" : "text-foreground-tertiary")}>
            {status && <Loader2 size={12} className="animate-spin" />}
            {failed ? song?.error || "Import failed" : status || (position !== null ? `${formatDuration(position)} / ${formatDuration(duration)}` : formatDuration(duration))}
          </p>
        </div>
        <Select ariaLabel="Audio mode" size="sm" variant="standard" value={mode} onChange={changeMode} options={options} />
        <Button variant="tertiary" size="icon-sm" aria-label="Remove audio" onClick={() => set({ audio: null })}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>
      {peaks.data ? (
        <Waveform
          peaks={peaks.data.peaks}
          duration={duration}
          mode={waveformMode[mode]}
          rangeStart={Math.min(audio.rangeStart, duration)}
          rangeEnd={Math.min(audio.rangeEnd || duration, duration)}
          extendBy={audio.extendBy}
          onRange={onRange}
          onExtend={(extendBy) => update({ extendBy })}
          position={position}
          playing={current && playing}
          onSeek={song?.status === "done" ? onSeek : undefined}
        />
      ) : (
        <div className="h-16 w-full rounded-lg bg-background-primary" />
      )}
      {ready && (mode === "cover" || mode === "cover-v2") && !yue2 ? (
        <CoverGoalRow />
      ) : ready && mode === "sample" && !yue2 ? (
        <SampleRow sliceSeconds={Math.min(audio.rangeEnd || duration, duration) - Math.min(audio.rangeStart, duration)} placement={audio.placement ?? "loop"} onPlacement={(placement) => update({ placement })} />
      ) : (
        <p className="text-xs text-foreground-tertiary">
          {ready ? (yue2 ? yue2Hint[mode] : mode === "cover-v2" && !flowEdit ? "The installed engine build does not support Cover V2 yet, use Cover." : hint[mode]) : failed ? "Remove this audio and try another file." : stale ? "This song has no engine latents, so ACE-Step models cannot reuse it. Pick YuE2 to cover it, or import the audio again." : "The source is still being prepared, Create unlocks when it is done."}
        </p>
      )}
    </section>
  );
}
