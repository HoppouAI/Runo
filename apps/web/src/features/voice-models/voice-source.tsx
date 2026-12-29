import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowLeftRight, Loader2, Mic, Music, MicVocal, Pause, Play, Search, SquarePlay, Trash2, Upload } from "lucide-react";
import { voiceClipMinutes, type Song, type VoiceSource as Source } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useCreateStore } from "@/features/create/create-store";
import { LibraryPicker } from "@/features/create/library-picker";
import { RecordDialog } from "@/features/create/record-dialog";
import { transferText, useSongPeaks, useUploadAudio, type Transfer } from "@/features/create/use-audio-source";
import { Waveform } from "@/features/create/waveform";
import { usePlayer } from "@/features/player/player-store";
import { useSong } from "@/features/songs/use-songs";
import { useStemModels } from "@/features/stems/split-picker";
import { YoutubePopover } from "@/features/uploads/youtube-popover";
import { useVoiceStore } from "./voice-store";

const audioExt = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|webm|aif|aiff|wma)$/i;

function useSource() {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const attach = useVoiceStore((s) => s.attach);
  const upload = useUploadAudio();
  const file = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<Transfer | null>(null);
  const [open, setOpen] = useState<"browse" | "record" | "youtube" | null>(null);
  const [over, setOver] = useState(false);

  const send = (blob: Blob, name: string, source?: Source) => {
    if (progress) return;
    setProgress({ ratio: 0, eta: null });
    upload.mutate(
      { file: blob, name, workspaceId, skipAnalysis: true, onProgress: setProgress },
      { onSuccess: ({ song }) => attach(song, source), onError: (err) => toast.error(err.message), onSettled: () => setProgress(null) },
    );
  };
  const close = (o: boolean) => !o && setOpen(null);
  const drop = {
    "data-audio-drop": true,
    onDragOver: (e: DragEvent) => {
      if (!Array.from(e.dataTransfer.types).includes("Files")) return;
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      const audio = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("audio/") || audioExt.test(f.name));
      if (audio) send(audio, audio.name);
      else toast.error("That is not an audio file");
    },
  };
  const items: (MenuItemSpec & { label: string; icon: ReactNode; onClick: () => void })[] = [
    { label: "Browse", icon: <Search />, onClick: () => setOpen("browse") },
    { label: "Upload", icon: <Upload />, onClick: () => file.current?.click() },
    { label: "Record", icon: <Mic />, onClick: () => setOpen("record") },
    { label: "YouTube", icon: <SquarePlay />, onClick: () => requestAnimationFrame(() => setOpen("youtube")) },
  ];
  const extras = (anchor: React.RefObject<Element | null>) => (
    <>
      <input
        ref={file}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.webm"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) send(picked, picked.name);
          e.target.value = "";
        }}
      />
      <LibraryPicker audioOnly open={open === "browse"} onOpenChange={close} onPick={(song: Song) => attach(song)} title="Pick a song or a vocal" />
      <RecordDialog open={open === "record"} onOpenChange={close} onDone={(blob, name) => send(blob, name, "vocals")} />
      <YoutubePopover open={open === "youtube"} onOpenChange={close} anchor={anchor} workspaceId={workspaceId} onAccepted={(song) => attach(song)} />
    </>
  );
  return { progress, items, drop, over, extras };
}

function DropOverlay({ children }: { children: ReactNode }) {
  return <div className="pointer-events-none absolute inset-1 z-10 flex items-center justify-center rounded-[14px] border-2 border-dashed border-accent-brand bg-background-primary/75 text-sm font-medium backdrop-blur-sm">{children}</div>;
}

const contents: { value: Source; label: string; icon: typeof Music }[] = [
  { value: "song", label: "Full Song", icon: Music },
  { value: "vocals", label: "Just Vocals", icon: MicVocal },
];

function ContentChoice() {
  const source = useVoiceStore((s) => s.source);
  const set = useVoiceStore((s) => s.set);
  const { ready, fission, loading } = useStemModels();
  const splits = loading || ready || !!fission?.small || !!fission?.large;
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="What is in this audio" className="grid grid-cols-2 gap-1 rounded-xl bg-background-glass-thin p-1">
        {contents.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={source === o.value}
            onClick={() => set({ source: o.value })}
            className={cn("flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-medium text-foreground-tertiary transition-colors outline-none hover:text-foreground-primary focus-visible:ring-2 focus-visible:ring-border-focus/60", source === o.value && "bg-background-fog-thick text-foreground-primary")}
          >
            <o.icon size={14} strokeWidth={2} />
            {o.label}
          </button>
        ))}
      </div>
      <p className={cn("px-1 text-xs", source === "song" && !splits ? "text-accent-warning" : "text-foreground-tertiary")}>
        {source === "vocals" ? "Only singing in here, so it goes straight to the new voice." : splits ? "Runo pulls the vocals out first, changes the voice, then puts the music back under it." : "This needs a stem model, which is not installed on this server yet."}
      </p>
    </div>
  );
}

function EmptySource() {
  const { progress, items, drop, over, extras } = useSource();
  const box = useRef<HTMLElement>(null);
  return (
    <section ref={box} {...drop} className="relative flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span>Audio</span>
        <span className="text-xs text-foreground-tertiary">{progress ? transferText(progress) : `Up to ${voiceClipMinutes} minutes`}</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {items.map((o) => (
          <button
            key={o.label}
            type="button"
            disabled={!!progress}
            onClick={o.onClick}
            className="flex flex-col items-center gap-2 rounded-xl bg-background-glass-thin px-1 py-4 text-xs font-medium transition-colors outline-none hover:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/60 disabled:opacity-40 [&_svg]:size-4.5 [&_svg]:text-foreground-secondary"
          >
            {o.icon}
            {o.label}
          </button>
        ))}
      </div>
      {progress && (
        <span className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
          <span style={{ width: `${Math.max(3, Math.round(progress.ratio * 100))}%` }} className="block h-full bg-accent-brand transition-[width] duration-200" />
        </span>
      )}
      {over && <DropOverlay>Drop to use this audio</DropOverlay>}
      {extras(box)}
    </section>
  );
}

function PickedSource() {
  const audio = useVoiceStore((s) => s.audio);
  const set = useVoiceStore((s) => s.set);
  const { progress, items, drop, over, extras } = useSource();
  const replace = useRef<HTMLButtonElement>(null);
  const song = useSong(audio?.songId ?? null);
  const own = song.data?.song;
  const ready = own?.status === "done";
  const failed = song.isError || own?.status === "failed";
  const peaks = useSongPeaks(audio?.songId ?? null, ready);
  const current = usePlayer((s) => s.queue[s.index]?.id === audio?.songId);
  const playing = usePlayer((s) => s.playing) && current;
  const position = usePlayer((s) => (s.queue[s.index]?.id === audio?.songId ? s.position : null));
  const { play, toggle, seek } = usePlayer.getState();
  if (!audio) return null;
  const duration = own?.duration || audio.duration;
  const long = duration > voiceClipMinutes * 60;
  const onPlay = () => own && (current ? toggle() : play(own));
  const onSeek = (seconds: number) => {
    if (!own) return;
    if (!current) play(own);
    else if (!playing) toggle();
    seek(seconds);
  };
  const line = progress ? transferText(progress) : song.isError ? "That audio is gone, pick something else" : failed ? own?.error || "Import failed" : !own ? "Loading" : !ready ? "Getting it ready" : long ? `${formatDuration(duration)}, longer than ${voiceClipMinutes} minutes. Crop it first` : formatDuration(duration);
  return (
    <section {...drop} className="relative flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-3 text-sm animate-fade-in">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onPlay} disabled={!ready} aria-label={playing ? "Pause" : "Play"} className="group relative size-11 shrink-0 overflow-hidden rounded-xl">
          <img src={songArtUrl(own?.artSeed ?? audio.artSeed)} alt="" className={cn("size-full object-cover", !ready && !failed && "animate-shimmer")} />
          {ready && <span className={cn("absolute inset-0 grid place-items-center bg-black/40 transition-opacity", playing ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100")}>{playing ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} className="ml-0.5" />}</span>}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{own?.title ?? audio.title}</p>
          <p className={cn("flex items-center gap-1 text-xs", failed || long ? "text-accent-error" : "truncate text-foreground-tertiary")}>
            {(progress || (!ready && !failed)) && <Loader2 size={12} className="shrink-0 animate-spin" />}
            {line}
          </p>
        </div>
        <Menu
          align="end"
          items={items}
          trigger={
            <Button ref={replace} variant="tertiary" size="icon-sm" aria-label="Replace audio" title="Replace audio, or drop a file on this card" disabled={!!progress}>
              <ArrowLeftRight size={16} strokeWidth={1.75} />
            </Button>
          }
        />
        <Button variant="tertiary" size="icon-sm" aria-label="Remove audio" title="Remove audio" onClick={() => set({ audio: null })}>
          <Trash2 size={16} strokeWidth={1.75} />
        </Button>
      </div>
      {peaks.data ? (
        <Waveform peaks={peaks.data.peaks} duration={duration} mode="plain" rangeStart={0} rangeEnd={duration} extendBy={0} position={position} playing={playing} onSeek={ready ? onSeek : undefined} />
      ) : (
        !failed && <div className="h-20 w-full rounded-xl border border-white/20 bg-background-secondary" />
      )}
      <ContentChoice />
      {over && <DropOverlay>Drop to replace the audio</DropOverlay>}
      {extras(replace)}
    </section>
  );
}

export function SourceCard() {
  const has = useVoiceStore((s) => !!s.audio);
  return has ? <PickedSource /> : <EmptySource />;
}
