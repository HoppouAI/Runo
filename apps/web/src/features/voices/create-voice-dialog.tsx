import { useEffect, useRef, useState, type DragEvent } from "react";
import { ListMusic, Loader2, Pause, Play, RotateCcw, Upload } from "lucide-react";
import { voiceRefMaxParts, voiceRefSeconds, type Song, type Voice, type VoiceRange } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreateStore } from "@/features/create/create-store";
import { LibraryPicker } from "@/features/create/library-picker";
import { RecordDialog } from "@/features/create/record-dialog";
import { useSongPeaks, useUploadAudio } from "@/features/create/use-audio-source";
import { useSong } from "@/features/songs/use-songs";
import { VoiceArt } from "./voice-art";
import { VoiceRangePicker, defaultVoiceRanges } from "./voice-range-picker";
import { useSegmentPlayer } from "./use-segment-player";
import { useVoiceMutations } from "./use-voices";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onCreated?: (voice: Voice) => void; song?: Song | null };

const tips = [
  ["Sing in the style and language you want", "Pop, rock, rap or whatever you like."],
  ["A good microphone helps", "Your built-in mic works just fine, too."],
  ["Pick a quiet spot", "No roommates, no traffic, no barking dogs."],
  ["Record at least 10 seconds", "Record or upload a recording of at least 10 seconds of your voice."],
];

const sourceButton = "h-10 gap-2 rounded-xl bg-background-tertiary px-4 text-sm font-medium text-foreground-primary hover:bg-dumbo-200";

export function CreateVoiceDialog({ open, onOpenChange, onCreated, song: initial = null }: Props) {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const upload = useUploadAudio();
  const { create } = useVoiceMutations();
  const fileInput = useRef<HTMLInputElement>(null);
  const [record, setRecord] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [source, setSource] = useState<Song | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [ranges, setRanges] = useState<VoiceRange[]>([]);
  const detail = useSong(source?.id ?? null);
  const song = detail.data?.song ?? source;
  const ready = !!song && song.status === "done" && song.hasLatent;
  const peaks = useSongPeaks(song?.id ?? null, ready);
  const player = useSegmentPlayer(ready && song ? `/media/songs/${song.id}.mp3` : null, ranges);

  useEffect(() => {
    if (!open) {
      setSource(null);
      setName("");
      setDescription("");
      setRanges([]);
      setProgress(null);
    } else if (initial) {
      setSource(initial);
    }
  }, [open, initial]);

  useEffect(() => {
    if (!song) return;
    setName((n) => n || song.title);
    setDescription((d) => d || song.caption);
  }, [song]);

  const songId = song?.id;
  const songDuration = song?.duration ?? 0;
  useEffect(() => {
    if (ready && songId) setRanges(defaultVoiceRanges(songDuration));
  }, [ready, songId, songDuration]);

  const send = (file: Blob, fileName: string) => {
    setProgress(0);
    upload.mutate(
      { file, name: fileName, workspaceId, onProgress: setProgress },
      {
        onSuccess: ({ song }) => setSource(song),
        onError: (err) => toast.error(err.message),
        onSettled: () => setProgress(null),
      },
    );
  };

  const onFile = (list: FileList | null) => {
    const file = list?.[0];
    if (file) send(file, file.name);
    if (fileInput.current) fileInput.current.value = "";
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    onFile(e.dataTransfer.files);
  };

  const failed = !!song && (song.status === "failed" || (song.status === "done" && !song.hasLatent));
  const statusText = !song
    ? ""
    : song.status === "failed"
      ? song.error || "The upload failed"
      : song.status === "done" && !song.hasLatent
        ? "The engine was not running when this was imported, start it and upload again"
        : ready
          ? "Ready"
          : "Getting the voice ready";
  const pickHint = ranges.length === 0 ? "Pick at least one part." : ranges.length >= voiceRefMaxParts ? `${voiceRefMaxParts} parts picked, remove one to add another.` : `Drag on the waveform to add a part, drag its edges to trim, drag the middle to move. Up to ${voiceRefMaxParts} parts, ${voiceRefSeconds} seconds total.`;

  const submit = () => {
    if (!song || !ready || !name.trim() || ranges.length === 0) return;
    player.stop();
    create.mutate(
      { songId: song.id, name: name.trim(), description: description.trim(), ranges },
      {
        onSuccess: (voice) => {
          toast.success(`Saved ${voice.name} as a voice`);
          onOpenChange(false);
          onCreated?.(voice);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label="Create a Voice" className="max-w-230 rounded-[1.375rem]">
      <div className="relative flex items-center justify-center px-5 pt-5 pb-4">
        <h2 className="text-lg font-medium">Create a Voice</h2>
        <span className="aura ml-2 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-white">Beta</span>
        <DialogClose className="absolute top-4 right-4" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-5">
        {!source && progress === null ? (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                "flex flex-col items-center gap-3 rounded-2xl bg-background-tertiary px-6 py-12 text-center shadow-[inset_0_0_90px_rgba(255,106,0,0.28)] transition-shadow",
                dragging && "shadow-[inset_0_0_120px_rgba(255,106,0,0.5)]",
              )}
            >
              <h3 className="font-serif text-3xl">Add your voice to the mix.</h3>
              <p className="max-w-md text-sm text-foreground-secondary">Record or upload a sample and we'll use this content to influence how your generated songs sound.</p>
              <p className="text-sm text-foreground-tertiary">Drag an audio file here.</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <Button variant="standard" size="md" className={sourceButton} onClick={() => setRecord(true)}>
                  <span className="size-2.5 rounded-full bg-accent-error" />
                  Record
                </Button>
                <Button variant="standard" size="md" className={sourceButton} onClick={() => fileInput.current?.click()}>
                  <Upload size={16} strokeWidth={1.75} />
                  Upload Audio
                </Button>
                <Button variant="standard" size="md" className={sourceButton} onClick={() => setBrowse(true)}>
                  <ListMusic size={16} strokeWidth={1.75} />
                  Select from library
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {tips.map(([title, body]) => (
                <div key={title} className="rounded-2xl bg-background-fog-thin p-4">
                  <p className="text-sm font-medium">{title}</p>
                  <p className="mt-1 text-xs text-foreground-secondary">{body}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="flex w-full flex-col gap-4 py-1">
            <div className="flex items-center gap-3 rounded-2xl bg-background-fog-thin p-3">
              <VoiceArt seed={song?.artSeed ?? ""} className="size-14" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{song?.title ?? "Uploading"}</p>
                <p className={cn("mt-0.5 flex items-center gap-1.5 text-xs", failed ? "text-accent-error" : "text-foreground-tertiary")}>
                  {!ready && !failed && <Loader2 size={12} className="animate-spin" />}
                  {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : statusText}
                </p>
              </div>
              {ready && song && (
                <>
                  <Button variant="standard" size="sm" onClick={() => setRanges(defaultVoiceRanges(song.duration))} className="gap-1.5">
                    <RotateCcw size={14} strokeWidth={2} />
                    Auto
                  </Button>
                  <Button variant="primary" size="icon" aria-label={player.playing ? "Pause" : "Play the picked parts"} onClick={player.toggle} disabled={ranges.length === 0} className="rounded-full">
                    {player.playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
                  </Button>
                </>
              )}
            </div>
            {ready && song && (
              <div className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-3">
                <div>
                  <p className="text-sm font-medium">Pick the parts with the clearest singing</p>
                  <p className="mt-0.5 text-xs text-foreground-tertiary">{pickHint}</p>
                </div>
                {peaks.data ? <VoiceRangePicker peaks={peaks.data.peaks} duration={song.duration} ranges={ranges} onChange={setRanges} position={player.position} /> : <div className="h-24 w-full animate-pulse rounded-xl bg-background-primary" />}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <Input autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="Voice name" />
              </Field>
              <Field label="Description" hint={`${description.length}/1000`}>
                <Textarea value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} placeholder="What this voice sounds like, shown in the picker" className="min-h-20" />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="tertiary" size="md" onClick={() => (initial ? onOpenChange(false) : setSource(null))} disabled={progress !== null}>
                {initial ? "Cancel" : "Back"}
              </Button>
              <Button variant="primary" size="md" onClick={submit} disabled={!ready || !name.trim() || ranges.length === 0 || create.isPending}>
                {create.isPending ? "Saving..." : "Create voice"}
              </Button>
            </div>
          </div>
        )}
      </div>
      <input ref={fileInput} type="file" accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.webm" className="hidden" onChange={(e) => onFile(e.target.files)} />
      <RecordDialog open={record} onOpenChange={setRecord} onDone={send} />
      <LibraryPicker open={browse} onOpenChange={setBrowse} onPick={setSource} title="Pick a song with vocals" description="The singer and tone of this song become the voice." />
    </DialogShell>
  );
}
