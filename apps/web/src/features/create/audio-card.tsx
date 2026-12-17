import { useState, type ReactNode } from "react";
import { ArrowLeftRight, ArrowLeftToLine, ArrowRightToLine, AudioWaveform, Blend, ChevronDown, Combine, Disc3, ListMusic, Loader2, Mic2, Pause, Play, RefreshCw, Replace, Shuffle, Sparkles, Trash2, WandSparkles } from "lucide-react";
import { flashKeepLimits, joinLimits, joinLyrics, latentReady, sampleLimits, songCodes, type AudioMode, type Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { useEngineStatus, useFlashStatus } from "@/features/engine/use-engine";
import { useModelEngine, useScoreEngine } from "@/features/setup/use-setup";
import { useSong } from "@/features/songs/use-songs";
import { useAskAnalysis } from "@/features/uploads/upload-choice";
import { mashupSong, useCreateStore } from "./create-store";
import { CoverGoalRow } from "./cover-goals";
import { LibraryPicker } from "./library-picker";
import { MashupSongs } from "./mashup-songs";
import { guardedAttach } from "./overwrite-guard";
import { RangeWaveform, TimePill } from "./range-waveform";
import { transferText, useSongPeaks, useUploadAudio, type Transfer } from "./use-audio-source";
import { Waveform, type WaveformMode } from "./waveform";
import { CoverScore } from "@/features/score/cover-score";

type Mode = Extract<AudioMode, "cover" | "cover-v2" | "cover-v3" | "remix" | "sample" | "rerender" | "mashup" | "continue" | "remaster" | "extend" | "prepend" | "join" | "replace">;

const yue2Modes: Mode[] = ["cover", "mashup", "continue"];
const flashModes: Mode[] = ["cover", "mashup", "extend", "sample", "replace"];

export function yue2AudioMode(mode: AudioMode | undefined, flash = false): Mode {
  return (flash ? flashModes : yue2Modes).find((m) => m === mode) ?? "cover";
}

const flashDescriptions: Partial<Record<Mode, string>> = {
  cover: "Flash plays the source's melody and chords in your styles",
  mashup: "Trade sections between two songs",
  extend: "Keep the song and let Flash write on from it",
  sample: "Open a new song with a slice of this one",
  replace: "Rewrite one stretch and lead it back into the rest",
};

const flashHint: Partial<Record<Mode, string>> = {
  replace: "Drag the markers around the part to redo, 3 to 90 seconds. Everything outside it stays exactly as it was. To change the words, edit just the lines for that part in Lyrics and leave the rest alone. Flash keeps the song's sound, so it changes the words and the music there more than the style.",
  extend: "Drag the white marker to the spot Flash picks the song up from, anything after it is dropped. Left at the end, it starts before a fade out on its own. The gold marker sets how much to add, and the words for the new part go at the end of the lyrics.",
  sample: "The new song opens with this slice untouched and Flash keeps writing from it. Your lyrics start right after it, so try to end the slice between two sung lines.",
};

const modeOptions: { value: Mode; label: string; description: string; group: string }[] = [
  { value: "cover", label: "Cover", description: "Reinterpret the song in your styles", group: "Remix" },
  { value: "continue", label: "Continue Melody", description: "Keep the opening, YuE2 writes the rest", group: "Remix" },
  { value: "cover-v2", label: "Cover V2", description: "Keep the melody and vocal line, restyle the rest", group: "Remix" },
  { value: "cover-v3", label: "Cover V3", description: "A new song that follows the original's flow", group: "Remix" },
  { value: "remix", label: "Composer Remix", description: "Your composer writes a new version of the song", group: "Remix" },
  { value: "sample", label: "Sample", description: "Use a slice of audio inside a new track", group: "Remix" },
  { value: "rerender", label: "New Render", description: "Same composition, rendered again", group: "Remix" },
  { value: "mashup", label: "Mashup", description: "Mix two songs into one new song", group: "Remix" },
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
  remix: <Shuffle strokeWidth={1.75} />,
  sample: <AudioWaveform strokeWidth={1.75} />,
  rerender: <RefreshCw strokeWidth={1.75} />,
  mashup: <Blend strokeWidth={1.75} />,
  continue: <ListMusic strokeWidth={1.75} />,
  remaster: <Sparkles strokeWidth={1.75} />,
  extend: <ArrowRightToLine strokeWidth={1.75} />,
  prepend: <ArrowLeftToLine strokeWidth={1.75} />,
  join: <Combine strokeWidth={1.75} />,
  replace: <Replace strokeWidth={1.75} />,
};

const audioExt = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|webm|aif|aiff|wma)$/i;

const waveformMode: Record<Mode, WaveformMode> = { cover: "plain", "cover-v2": "plain", "cover-v3": "plain", remix: "plain", sample: "range", rerender: "plain", mashup: "plain", continue: "plain", remaster: "plain", extend: "extend", prepend: "prepend", join: "plain", replace: "range" };

const hint: Record<Mode, string> = {
  cover: "",
  "cover-v2": "",
  "cover-v3": "Listens to the whole song, then writes and sings a brand new take on it in your styles and lyrics. It is not locked to the original's timing, so the length is up to you under More Options. It lands about half the time, so make a few.",
  remix: "Experimental. Your custom composer reads the song and writes a brand new version in your styles and lyrics, then the sound model renders it from scratch, nothing from the original recording is reused. Needs a composer trained for remixing, picked as the custom composer under Settings. Make a few, most takes drift away from the song.",
  sample: "",
  rerender: "Keeps the melody, lyrics and structure the composer wrote and renders them again with the model, seed and LoRA you pick.",
  mashup: "",
  continue: "",
  remaster: "Keeps the melody and structure, re-renders it with the source as a timbre reference.",
  extend: "Drag the marker to pick how much to add after the end.",
  prepend: "Drag the marker to pick how long the new intro runs before the song starts.",
  join: "",
  replace: "",
};

const preparing: Partial<Record<Song["status"], string>> = {
  queued: "Waiting to import",
  planning: "Converting the audio",
  generating: "Encoding for the engine",
  finishing: "Listening for style and lyrics",
};

function flashOwnScore(song: Song) {
  if (song.modelTier !== "flash") return "";
  try {
    const saved = JSON.parse(song.requestJson || "{}") as { abc?: unknown };
    return typeof saved.abc === "string" && /^K:/m.test(saved.abc) ? saved.abc.trim() : "";
  } catch {
    return "";
  }
}

export function sourceReady(song: Song | undefined, yue2 = false) {
  return !!song && song.status === "done" && (yue2 || latentReady(song));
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

function useReplace(mode: AudioMode, enabled: boolean) {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const upload = useUploadAudio();
  const askAnalysis = useAskAnalysis();
  const scored = useScoreEngine();
  const [over, setOver] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [progress, setProgress] = useState<Transfer | null>(null);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("audio/") || audioExt.test(f.name));
    if (!file) return toast.error("That is not an audio file");
    if (progress) return;
    const choice = await askAnalysis(file.name);
    if (!choice) return;
    setProgress({ ratio: 0, eta: null });
    upload.mutate(
      { file, name: file.name, workspaceId, ...choice, onProgress: setProgress },
      {
        onSuccess: ({ song }) => guardedAttach(song, mode),
        onError: (err) => toast.error(err.message),
        onSettled: () => setProgress(null),
      },
    );
  };

  const dropProps = enabled
    ? {
        "data-audio-drop": true,
        onDragOver: (e: React.DragEvent) => {
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          setOver(true);
        },
        onDragLeave: (e: React.DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        },
        onDrop: (e: React.DragEvent) => void onDrop(e),
      }
    : {};
  const picker = <LibraryPicker audioOnly={scored} open={browse} onOpenChange={setBrowse} onPick={(song) => guardedAttach(song, mode)} />;
  return { over: enabled && over, progress, dropProps, pick: () => setBrowse(true), picker };
}

export function AudioCard() {
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const yue2 = useScoreEngine();
  const flash = useModelEngine() === "flash";
  const features = useEngineStatus().data?.features;
  const flowEdit = features?.flowEdit ?? false;
  const remake = features?.remake ?? false;
  const lmRemix = features?.lmRemix ?? false;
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
  const installed = useFlashStatus().data?.installed;
  const translator = !!(installed?.translator || installed?.encoder);
  const replace = useReplace(audio?.mode ?? "cover", !!audio && audio.mode !== "mashup");
  if (!audio) return null;
  const mode = yue2 ? yue2AudioMode(audio.mode, flash) : ((modeOptions.some((m) => m.value === audio.mode) && audio.mode !== "continue" ? audio.mode : "cover") as Mode);
  const duration = song?.duration || audio.duration;
  const rangeStart = Math.min(audio.rangeStart, duration);
  const rangeEnd = Math.min(audio.rangeEnd || duration, duration);
  const update = (patch: Partial<NonNullable<typeof audio>>) => set({ audio: { ...audio, ...patch } });
  const changeMode = (next: Mode) => {
    if (next === "mashup" && !audio.mashup?.length && song) return update({ mode: next, mashup: [mashupSong(song)] });
    if (flash && next === "extend") return update({ mode: next, rangeStart: 0, rangeEnd: 0 });
    if (flash && next === "replace") {
      const whole = audio.rangeStart <= 0 && (audio.rangeEnd || duration) >= duration - flashKeepLimits.after;
      const start = Math.min(30, Math.round(duration / 3));
      const words = song && !song.instrumental && !useCreateStore.getState().lyrics.trim() ? { lyrics: song.lyrics } : {};
      return set({ audio: { ...audio, mode: next, ...(whole ? { rangeStart: start, rangeEnd: Math.min(duration - 5, start + 20) } : {}) }, ...words });
    }
    if (next !== "sample" || audio.mode === "sample") return update({ mode: next });
    const whole = audio.rangeStart <= 0 && (audio.rangeEnd || duration) >= duration;
    const end = whole ? Math.min(duration, sampleLimits.pick) : rangeEnd;
    set({ audio: { ...audio, mode: next, placement: audio.placement ?? "loop", rangeEnd: end }, audioInfluence: 60 });
  };
  const onRange = (start: number, end: number) => update({ rangeStart: start, rangeEnd: end });
  const failed = song?.status === "failed";
  const status = song ? preparing[song.status] : "";
  const stale = !!song && song.status === "done" && !latentReady(song) && !yue2;
  const composed = !!song && !!songCodes(song.requestJson);
  const renderable = composed || (!!song && latentReady(song));
  const keeps = mode === "extend" || mode === "sample";
  const options = flash
    ? modeOptions.filter((m) => flashModes.includes(m.value)).map((m) => ((m.value === "extend" || m.value === "sample") && !translator ? { ...m, disabled: true, description: "Needs the latent translator on the server" } : m.value === "replace" && !installed?.encoder ? { ...m, disabled: true, description: "Needs the song encoder on the server" } : { ...m, description: flashDescriptions[m.value] ?? m.description }))
    : yue2
    ? modeOptions.filter((m) => yue2Modes.includes(m.value)).map((m) => (m.value === "mashup" ? { ...m, description: "Trade sections between two songs" } : m))
    : modeOptions.filter((m) => m.value !== "continue").map((m) => ((m.value === "cover-v2" && !flowEdit) || (m.value === "cover-v3" && !remake) || (m.value === "remix" && !lmRemix) ? { ...m, disabled: true, description: "Needs a newer engine build" } : (m.value === "rerender" || m.value === "remix") && !renderable ? { ...m, disabled: true, description: "Needs a song with saved latents" } : m));
  const ranged = waveformMode[mode] === "range";
  const continueFrom = audio.rangeEnd > 0 && audio.rangeEnd < duration - 0.5 ? audio.rangeEnd : duration;
  const setContinueFrom = (v: number) => update({ rangeStart: 0, rangeEnd: v >= duration - 0.5 ? 0 : Math.max(flashKeepLimits.min, v) });
  const outdated = (mode === "cover-v2" && !flowEdit) || (mode === "cover-v3" && !remake) || (mode === "remix" && !lmRemix);
  const note = ready ? (flash ? (keeps && !translator ? "This server does not have the Flash latent translator yet, so Flash cannot continue from a song. Use Cover, or ask staff to add it." : mode === "replace" && !installed?.encoder ? "This server does not have Flash's song encoder yet, so it cannot replace a section. Ask staff to add it." : (flashHint[mode] ?? "")): yue2 ? "" : outdated ? `The installed engine build does not support ${mode === "cover-v2" ? "Cover V2" : mode === "remix" ? "Composer Remix" : "Cover V3"} yet, use Cover.` : mode === "rerender" && !renderable ? "This song has no saved latents to read its composition from." : mode === "rerender" && !composed ? "The composer did not write this one, so its melody and structure are read back out of the audio and rendered again with the model, seed and LoRA you pick." : hint[mode]) : failed ? "Remove this audio and try another file." : stale ? "This song has no engine latents, so ACE-Step models cannot reuse it. Pick YuE2 or ACE Music Flash to cover it, or import the audio again." : "";
  const remove = () => set({ audio: null, yue2Abc: "" });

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
    <section {...replace.dropProps} className="relative flex flex-col gap-2 overflow-hidden rounded-2xl bg-background-fog-thin pb-2 text-sm animate-fade-in">
      <div className="flex items-center gap-1 pt-2 pr-2 pl-4">
        <span className="flex-1 text-sm">Audio</span>
        <Select ariaLabel="Audio mode" variant="standard" value={mode} onChange={changeMode} options={options} icon={modeIcons[mode]} className="pr-3 text-sm" />
        {mode !== "mashup" && (
          <Button variant="tertiary" size="icon" aria-label="Replace audio" title="Replace audio, or drop a file on this card" onClick={replace.pick}>
            <ArrowLeftRight size={16} strokeWidth={1.75} />
          </Button>
        )}
        <Button variant="tertiary" size="icon" aria-label="Remove audio" title="Remove audio" onClick={remove}>
          <Trash2 size={16} strokeWidth={1.75} />
        </Button>
      </div>
      {mode === "mashup" ? (
        <MashupSongs yue2={yue2} flash={flash} />
      ) : (
        <div className="mx-2 flex flex-col gap-3 rounded-[20px] bg-background-glass-thin p-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onPlay} disabled={!song || song.status !== "done"} aria-label={current && playing ? "Pause" : "Play"} className="group relative size-11 shrink-0 overflow-hidden rounded-xl">
              <img src={songArtUrl(song?.artSeed ?? audio.songId)} alt="" className={cn("size-full object-cover", status && "animate-shimmer")} />
              {song?.status === "done" && (
                <span className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity", current && playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
                  {current && playing ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
                </span>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium leading-5">{song?.title ?? audio.title}</p>
              <p className={cn("flex items-center gap-1 truncate text-xs", failed ? "text-accent-error" : "text-foreground-tertiary")}>
                {(status || replace.progress) && <Loader2 size={12} className="shrink-0 animate-spin" />}
                {replace.progress ? transferText(replace.progress) : failed ? song?.error || "Import failed" : status || (duration > 0 ? formatDuration(duration) : "")}
              </p>
            </div>
            <Button variant="tertiary" size="icon-sm" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} onClick={() => setOpen(!open)}>
              <ChevronDown size={16} strokeWidth={1.75} className={cn("transition-transform duration-200", open && "rotate-180")} />
            </Button>
          </div>
          {open && (
            <div className="flex flex-col gap-3">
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
                  cut={flash && mode === "extend" ? continueFrom : undefined}
                  onCut={setContinueFrom}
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
              {flash && mode === "extend" && (
                <div className="flex items-center gap-2 rounded-xl bg-background-glass-thin px-4 py-2">
                  <span className="flex-1 text-foreground-tertiary">Continue from</span>
                  <TimePill label="Continue from" value={continueFrom} onCommit={setContinueFrom} />
                  {continueFrom < duration && (
                    <Button variant="tertiary" size="sm" onClick={() => update({ rangeEnd: 0 })}>
                      End
                    </Button>
                  )}
                </div>
              )}
              {ready && (mode === "cover" || mode === "cover-v2" || mode === "cover-v3") && !yue2 && <CoverGoalRow />}
              {mode === "join" && !yue2 && <JoinRow first={song} />}
              {ready && yue2 && (mode === "cover" || mode === "continue") && <CoverScore songId={audio.songId} title={song?.title ?? audio.title} continuation={mode === "continue"} flash={flash} own={flash && song ? flashOwnScore(song) : ""} />}
              {note && <p className="px-1 text-xs text-foreground-tertiary">{note}</p>}
            </div>
          )}
        </div>
      )}
      {replace.over && (
        <div className="pointer-events-none absolute inset-1 flex items-center justify-center rounded-[14px] border-2 border-dashed border-accent-brand bg-background-primary/75 text-sm font-medium text-foreground-primary backdrop-blur-sm">Drop to replace the audio</div>
      )}
      {replace.picker}
    </section>
  );
}
