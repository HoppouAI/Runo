import { useState, type ReactNode } from "react";
import { ArrowLeftToLine, ArrowRightToLine, AudioWaveform, ChevronDown, Combine, Disc3, Loader2, Mic2, Pause, Play, RefreshCw, Replace, Sparkles, Trash2, WandSparkles, X } from "lucide-react";
import { joinLimits, joinLyrics, sampleLimits, songCodes, type AudioMode, type Song } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useModelEngine } from "@/features/setup/use-setup";
import { useSong } from "@/features/songs/use-songs";
import { useAskAnalysis } from "@/features/uploads/upload-choice";
import { useCreateStore } from "./create-store";
import { CoverGoalRow } from "./cover-goals";
import { LibraryPicker } from "./library-picker";
import { guardedAttach } from "./overwrite-guard";
import { clockTenths, parseClockTenths, RangeWaveform } from "./range-waveform";
import { transferText, useSongPeaks, useUploadAudio, type Transfer } from "./use-audio-source";
import { Waveform, type WaveformMode } from "./waveform";

type Mode = Extract<AudioMode, "cover" | "cover-v2" | "cover-v3" | "sample" | "rerender" | "remaster" | "extend" | "prepend" | "join" | "replace">;

const modeOptions: { value: Mode; label: string; description: string; group: string }[] = [
  { value: "cover", label: "Cover", description: "Reinterpret the song in your styles", group: "Remix" },
  { value: "cover-v2", label: "Cover V2", description: "Keep the melody and vocal line, restyle the rest", group: "Remix" },
  { value: "cover-v3", label: "Cover V3", description: "A new song that follows the original's flow", group: "Remix" },
  { value: "sample", label: "Sample", description: "Use a slice of audio inside a new track", group: "Remix" },
  { value: "rerender", label: "New Render", description: "Same composition, rendered again", group: "Remix" },
  { value: "remaster", label: "Remaster", description: "Same song, cleaner render", group: "Edit" },
  { value: "extend", label: "Extend", description: "Continue the song from the end", group: "Edit" },
  { value: "prepend", label: "Add Intro", description: "Write a new opening before the song", group: "Edit" },
  { value: "join", label: "Join", description: "Run into another song with a new bridge", group: "Edit" },
  { value: "replace", label: "Replace Section", description: "Regenerate a time range", group: "Edit" },
];

const modeIcons: Record<Mode, ReactNode> = {
  cover: <Disc3 strokeWidth={1.75} />,
  "cover-v2": <Mic2 strokeWidth={1.75} />,
  "cover-v3": <WandSparkles strokeWidth={1.75} />,
  sample: <AudioWaveform strokeWidth={1.75} />,
  rerender: <RefreshCw strokeWidth={1.75} />,
  remaster: <Sparkles strokeWidth={1.75} />,
  extend: <ArrowRightToLine strokeWidth={1.75} />,
  prepend: <ArrowLeftToLine strokeWidth={1.75} />,
  join: <Combine strokeWidth={1.75} />,
  replace: <Replace strokeWidth={1.75} />,
};

const audioExt = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|webm|aif|aiff|wma)$/i;

const waveformMode: Record<Mode, WaveformMode> = { cover: "plain", "cover-v2": "plain", "cover-v3": "plain", sample: "range", rerender: "plain", remaster: "plain", extend: "extend", prepend: "prepend", join: "plain", replace: "range" };

const hint: Record<Mode, string> = {
  cover: "",
  "cover-v2": "",
  "cover-v3": "Listens to the whole song, then writes and sings a brand new take on it in your styles and lyrics. It is not locked to the original's timing, so the length is up to you under More Options. It lands about half the time, so make a few.",
  sample: "",
  rerender: "Keeps the melody, lyrics and structure the composer wrote and renders them again with the model, seed and LoRA you pick.",
  remaster: "Keeps the melody and structure, re-renders it with the source as a timbre reference.",
  extend: "Drag the marker to pick how much to add after the end.",
  prepend: "Drag the marker to pick how long the new intro runs before the song starts.",
  join: "",
  replace: "",
};

const yue2Hint: Record<Mode, string> = {
  cover: "YuE2 writes down the melody, then sings it again with your lyrics and style. The original recording, voice and mix are not reused, so Audio Influence does not apply.",
  "cover-v2": "YuE2 cannot do Cover V2, pick an ACE-Step model or use Cover.",
  "cover-v3": "YuE2 cannot do Cover V3, pick an ACE-Step model or use Cover.",
  sample: "YuE2 cannot sample, pick an ACE-Step model.",
  rerender: "YuE2 cannot render an ACE-Step composition, pick an ACE-Step model.",
  remaster: "YuE2 cannot remaster, pick an ACE-Step model.",
  extend: "YuE2 cannot extend, pick an ACE-Step model.",
  prepend: "YuE2 cannot add an intro, pick an ACE-Step model.",
  join: "YuE2 cannot join songs, pick an ACE-Step model.",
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

function TimePill({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      value={draft ?? clockTenths(value)}
      onFocus={(e) => {
        setDraft(clockTenths(value));
        e.currentTarget.select();
      }}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d.:]/g, ""))}
      onBlur={() => {
        const n = draft === null ? null : parseClockTenths(draft);
        if (n !== null) onCommit(Math.round(n * 10) / 10);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
      className="w-[4.75rem] rounded-md border border-white/10 bg-transparent px-1.5 py-0.5 text-center text-sm text-foreground-secondary tabular-nums outline-none focus:border-white/30 focus:text-foreground-primary"
    />
  );
}

function JoinRow({ first }: { first: Song | undefined }) {
  const audio = useCreateStore((s) => s.audio);
  const lyrics = useCreateStore((s) => s.lyrics);
  const set = useCreateStore((s) => s.set);
  const [browse, setBrowse] = useState(false);
  if (!audio) return null;
  const bridge = audio.bridge ?? joinLimits.bridgeDefault;
  const pick = (next: Song) => {
    const own = !lyrics.trim() || lyrics.trim() === (first?.lyrics ?? "").trim();
    const joined = joinLyrics(first?.instrumental ? "" : (first?.lyrics ?? ""), next.instrumental ? "" : next.lyrics);
    set({ audio: { ...audio, joinSongId: next.id, joinTitle: next.title }, ...(own && joined !== "[Instrumental]" ? { lyrics: joined } : {}) });
  };
  return (
    <>
      <div className="flex items-center gap-2 rounded-xl bg-background-glass-thin px-4 py-2">
        <span className="text-foreground-tertiary">Then</span>
        <button type="button" onClick={() => setBrowse(true)} className={cn("min-w-0 flex-1 truncate rounded-md border border-white/10 px-2 py-0.5 text-left text-sm hover:border-white/30", audio.joinSongId ? "text-foreground-primary" : "text-foreground-tertiary")}>
          {audio.joinSongId ? audio.joinTitle || "Picked song" : "Pick a song"}
        </button>
        <span className="text-foreground-tertiary">Bridge</span>
        <TimePill label="Bridge length" value={bridge} onCommit={(v) => set({ audio: { ...audio, bridge: Math.min(joinLimits.bridge, Math.max(0, v)) } })} />
      </div>
      <LibraryPicker open={browse} onOpenChange={setBrowse} onPick={pick} title="Pick the song that comes next" description="The new bridge runs from the end of this song into the start of that one." />
    </>
  );
}

function ReplaceZone({ mode }: { mode: AudioMode }) {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const upload = useUploadAudio();
  const askAnalysis = useAskAnalysis();
  const [over, setOver] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [progress, setProgress] = useState<Transfer | null>(null);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("audio/") || audioExt.test(f.name));
    if (!file) return toast.error("That is not an audio file");
    if (progress) return;
    const skipAnalysis = await askAnalysis(file.name);
    if (skipAnalysis === null) return;
    setProgress({ ratio: 0, eta: null });
    upload.mutate(
      { file, name: file.name, workspaceId, skipAnalysis, onProgress: setProgress },
      {
        onSuccess: ({ song }) => guardedAttach(song, mode),
        onError: (err) => toast.error(err.message),
        onSettled: () => setProgress(null),
      },
    );
  };

  return (
    <>
      <button
        type="button"
        data-audio-drop
        onClick={() => setBrowse(true)}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => void onDrop(e)}
        className={cn("mx-2 rounded-2xl border border-dashed p-5 text-sm transition-colors", over ? "border-accent-brand bg-accent-brand/5 text-foreground-primary" : "border-dumbo-450 text-foreground-inactive hover:text-foreground-tertiary")}
      >
        {progress ? transferText(progress) : "Drop here to replace"}
      </button>
      <LibraryPicker open={browse} onOpenChange={setBrowse} onPick={(song) => guardedAttach(song, mode)} />
    </>
  );
}

export function AudioCard() {
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const yue2 = useModelEngine() === "yue2";
  const features = useEngineStatus().data?.features;
  const flowEdit = features?.flowEdit ?? false;
  const remake = features?.remake ?? false;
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
  const [open, setOpen] = useState(true);
  if (!audio) return null;
  const mode = (modeOptions.some((m) => m.value === audio.mode) ? audio.mode : "cover") as Mode;
  const duration = song?.duration || audio.duration;
  const rangeStart = Math.min(audio.rangeStart, duration);
  const rangeEnd = Math.min(audio.rangeEnd || duration, duration);
  const update = (patch: Partial<NonNullable<typeof audio>>) => set({ audio: { ...audio, ...patch } });
  const changeMode = (next: Mode) => {
    if (next !== "sample" || audio.mode === "sample") return update({ mode: next });
    const whole = audio.rangeStart <= 0 && (audio.rangeEnd || duration) >= duration;
    const end = whole ? Math.min(duration, sampleLimits.pick) : rangeEnd;
    set({ audio: { ...audio, mode: next, placement: audio.placement ?? "loop", rangeEnd: end }, audioInfluence: 60 });
  };
  const onRange = (start: number, end: number) => update({ rangeStart: start, rangeEnd: end });
  const failed = song?.status === "failed";
  const status = song ? preparing[song.status] : "";
  const stale = !!song && song.status === "done" && !song.hasLatent && !yue2;
  const composed = !!song && !!songCodes(song.requestJson);
  const renderable = composed || !!song?.hasLatent;
  const options = yue2
    ? modeOptions.map((m) => (m.value === "cover" ? m : { ...m, disabled: true, description: "Needs an ACE-Step model" }))
    : modeOptions.map((m) => ((m.value === "cover-v2" && !flowEdit) || (m.value === "cover-v3" && !remake) ? { ...m, disabled: true, description: "Needs a newer engine build" } : m.value === "rerender" && !renderable ? { ...m, disabled: true, description: "Needs a song with saved latents" } : m));
  const ranged = waveformMode[mode] === "range";
  const outdated = (mode === "cover-v2" && !flowEdit) || (mode === "cover-v3" && !remake);
  const note = ready ? (yue2 ? yue2Hint[mode] : outdated ? `The installed engine build does not support ${mode === "cover-v2" ? "Cover V2" : "Cover V3"} yet, use Cover.` : mode === "rerender" && !renderable ? "This song has no saved latents to read its composition from." : mode === "rerender" && !composed ? "The composer did not write this one, so its melody and structure are read back out of the audio and rendered again with the model, seed and LoRA you pick." : hint[mode]) : failed ? "Remove this audio and try another file." : stale ? "This song has no engine latents, so ACE-Step models cannot reuse it. Pick YuE2 to cover it, or import the audio again." : "";
  const remove = () => set({ audio: null });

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
    <section className="flex flex-col gap-2 overflow-hidden rounded-2xl bg-background-fog-thin pb-2 text-sm animate-fade-in">
      <div className="flex items-center gap-1 pt-2 pr-2 pl-4">
        <span className="flex-1 text-sm">Audio</span>
        <Select ariaLabel="Audio mode" variant="standard" value={mode} onChange={changeMode} options={options} icon={modeIcons[mode]} className="pr-3 text-sm" />
        <Button variant="tertiary" size="icon" aria-label="Remove audio" onClick={remove}>
          <Trash2 size={16} strokeWidth={1.75} />
        </Button>
      </div>
      <div className="mx-2 flex flex-col gap-2 rounded-[20px] bg-background-glass-thin py-2">
        <div className="flex items-center gap-2 px-3">
          <Button variant="tertiary" size="icon" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} onClick={() => setOpen(!open)} className="-ml-1">
            <ChevronDown size={16} strokeWidth={1.75} className={cn("transition-transform duration-200", !open && "-rotate-90")} />
          </Button>
          <button type="button" onClick={onPlay} disabled={!song || song.status !== "done"} aria-label={current && playing ? "Pause" : "Play"} className="group relative size-10 shrink-0 overflow-hidden rounded-xl">
            <img src={songArtUrl(song?.artSeed ?? audio.songId)} alt="" className={cn("size-full object-cover", status && "animate-shimmer")} />
            {song?.status === "done" && (
              <span className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity", current && playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
                {current && playing ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
              </span>
            )}
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{song?.title ?? audio.title}</p>
            {(status || failed) && (
              <p className={cn("flex items-center gap-1 text-xs", failed ? "text-accent-error" : "text-foreground-tertiary")}>
                {status && <Loader2 size={12} className="animate-spin" />}
                {failed ? song?.error || "Import failed" : status}
              </p>
            )}
          </div>
          <Button variant="tertiary" size="icon" aria-label="Remove audio" onClick={remove}>
            <X size={16} strokeWidth={1.75} />
          </Button>
        </div>
        {open && (
          <div className="flex flex-col gap-2 px-3">
            {!peaks.data ? (
              <div className={cn("h-20 w-full rounded-xl border border-white/20 bg-background-secondary", ranged && "mt-[15px]")} />
            ) : ranged ? (
              <RangeWaveform peaks={peaks.data.peaks} duration={duration} start={rangeStart} end={rangeEnd} onRange={onRange} position={position} playing={current && playing} onSeek={song?.status === "done" ? onSeek : undefined} />
            ) : (
              <Waveform
                peaks={peaks.data.peaks}
                duration={duration}
                mode={waveformMode[mode]}
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                extendBy={audio.extendBy}
                onExtend={(extendBy) => update({ extendBy })}
                position={position}
                playing={current && playing}
                onSeek={song?.status === "done" ? onSeek : undefined}
              />
            )}
            {ranged && (
              <div className="flex items-center gap-2 rounded-xl bg-background-glass-thin px-4 py-2">
                <span className="text-foreground-tertiary">Selection</span>
                <TimePill label="Selection start" value={rangeStart} onCommit={(v) => onRange(Math.min(v, rangeEnd - 1), rangeEnd)} />
                <span aria-hidden className="h-px w-2 bg-foreground-tertiary" />
                <TimePill label="Selection end" value={rangeEnd} onCommit={(v) => onRange(rangeStart, Math.min(duration, Math.max(v, rangeStart + 1)))} />
              </div>
            )}
            {ready && (mode === "cover" || mode === "cover-v2" || mode === "cover-v3") && !yue2 && <CoverGoalRow />}
            {mode === "join" && !yue2 && <JoinRow first={song} />}
            {note && <p className="px-1 text-xs text-foreground-tertiary">{note}</p>}
          </div>
        )}
      </div>
      <ReplaceZone mode={mode} />
    </section>
  );
}
