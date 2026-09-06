import { Loader2, Pause, Play, X } from "lucide-react";
import type { AudioMode, Song } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { useSong } from "@/features/songs/use-songs";
import { useCreateStore } from "./create-store";
import { CoverGoalRow } from "./cover-goals";
import { useSongPeaks } from "./use-audio-source";
import { Waveform, type WaveformMode } from "./waveform";

type Mode = Extract<AudioMode, "cover" | "remaster" | "extend" | "replace">;

const modeOptions: { value: Mode; label: string; description: string }[] = [
  { value: "cover", label: "Cover", description: "Reinterpret the song in your styles" },
  { value: "remaster", label: "Remaster", description: "Same song, cleaner render" },
  { value: "extend", label: "Extend", description: "Continue the song from the end" },
  { value: "replace", label: "Replace Section", description: "Regenerate a time range" },
];

const waveformMode: Record<Mode, WaveformMode> = { cover: "plain", remaster: "plain", extend: "extend", replace: "range" };

const hint: Record<Mode, string> = {
  cover: "",
  remaster: "Keeps the melody and structure, re-renders it with the source as a timbre reference.",
  extend: "Drag the marker to pick how much to add after the end.",
  replace: "Drag the handles around the part you want regenerated.",
};

const preparing: Partial<Record<Song["status"], string>> = {
  queued: "Waiting to import",
  planning: "Converting the audio",
  generating: "Encoding for the engine",
  finishing: "Listening for style and lyrics",
};

export function sourceReady(song: Song | undefined) {
  return !!song && song.status === "done" && song.hasLatent;
}

export function AudioCard() {
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const detail = useSong(audio?.songId ?? null);
  const song = detail.data?.song;
  const ready = sourceReady(song);
  const peaks = useSongPeaks(audio?.songId ?? null, !!song && song.status === "done");
  const current = usePlayer((s) => s.queue[s.index]?.id === audio?.songId);
  const playing = usePlayer((s) => s.playing);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  if (!audio) return null;
  const mode = (modeOptions.some((m) => m.value === audio.mode) ? audio.mode : "cover") as Mode;
  const duration = song?.duration || audio.duration;
  const update = (patch: Partial<NonNullable<typeof audio>>) => set({ audio: { ...audio, ...patch } });
  const failed = song?.status === "failed";
  const status = song ? preparing[song.status] : "";

  const onPlay = () => {
    if (!song || song.status !== "done") return;
    if (current) toggle();
    else play(song);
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
            {failed ? song?.error || "Import failed" : status || formatDuration(duration)}
          </p>
        </div>
        <Select ariaLabel="Audio mode" size="sm" variant="standard" value={mode} onChange={(v) => update({ mode: v })} options={modeOptions} />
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
          onRange={(rangeStart, rangeEnd) => update({ rangeStart, rangeEnd })}
          onExtend={(extendBy) => update({ extendBy })}
        />
      ) : (
        <div className="h-16 w-full rounded-lg bg-background-primary" />
      )}
      {ready && mode === "cover" ? (
        <CoverGoalRow />
      ) : (
        <p className="text-xs text-foreground-tertiary">{ready ? hint[mode] : failed ? "Remove this audio and try another file." : "The source is still being prepared, Create unlocks when it is done."}</p>
      )}
    </section>
  );
}
