import { useRef, useState, type DragEvent } from "react";
import { History, Loader2, Mic, MicVocal, Music, Search, Upload, X } from "lucide-react";
import { voiceTrainLimits } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { LibraryPicker } from "@/features/create/library-picker";
import { RecordDialog } from "@/features/create/record-dialog";
import { transferText, type Transfer } from "@/features/create/use-audio-source";
import { useStemModels } from "@/features/stems/split-picker";
import { useTrainStore, type TrainSource } from "./train-store";
import { dropClip, uploadClip } from "./use-voice-training";

const audioExt = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|webm|aif|aiff|wma)$/i;
const isAudio = (f: File) => f.type.startsWith("audio/") || audioExt.test(f.name);
const meterEnd = 600;

type Sending = { name: string; left: number; transfer: Transfer | null };

function useClips() {
  const [sending, setSending] = useState<Sending | null>(null);
  const send = async (files: { blob: Blob; name: string }[]) => {
    if (sending || files.length === 0) return;
    const room = voiceTrainLimits.sources - useTrainStore.getState().sources.length;
    if (files.length > room) toast.info(`You can use ${voiceTrainLimits.sources} recordings, the rest were left out`);
    for (const [i, f] of files.slice(0, Math.max(0, room)).entries()) {
      setSending({ name: f.name, left: Math.min(files.length, room) - i, transfer: null });
      try {
        useTrainStore.getState().addClip(await uploadClip(f.blob, f.name, (transfer) => setSending((s) => s && { ...s, transfer })));
      } catch (err) {
        toast.error(`${f.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    setSending(null);
  };
  return { sending, send };
}

function lengthText(seconds: number) {
  if (seconds === 0) return "5 to 10 minutes works well";
  if (seconds < voiceTrainLimits.minSeconds) return "Too short to train on";
  if (seconds < voiceTrainLimits.goodSeconds) return "Works, more is better";
  return "Good amount";
}

function Meter({ seconds }: { seconds: number }) {
  const good = seconds >= voiceTrainLimits.goodSeconds;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
        <div style={{ width: `${Math.min(100, (seconds / meterEnd) * 100)}%` }} className={cn("h-full rounded-full transition-[width,background-color] duration-300", good ? "bg-accent-success" : "bg-accent-brand")} />
        <span className="absolute inset-y-0 left-1/2 w-px bg-background-primary" />
      </div>
      <div className="flex justify-between text-xs text-foreground-tertiary">
        <span>{lengthText(seconds)}</span>
        <span className="tabular-nums">{formatDuration(seconds)}</span>
      </div>
    </div>
  );
}

function SourceRow({ source, splits }: { source: TrainSource; splits: boolean }) {
  const music = useTrainStore((s) => s.music);
  const drop = useTrainStore((s) => s.drop);
  const remove = () => {
    drop(source.id);
    if (source.from === "clip") dropClip(source.id);
  };
  const Icon = source.music ? Music : MicVocal;
  return (
    <li className="flex items-center gap-2 rounded-xl bg-background-primary py-1.5 pr-1.5 pl-3 text-xs">
      <span className="min-w-0 flex-1 truncate text-foreground-primary">{source.name}</span>
      <span className="shrink-0 tabular-nums text-foreground-tertiary">{formatDuration(source.seconds)}</span>
      <button
        type="button"
        aria-pressed={source.music}
        title={source.music ? "Runo pulls the vocals out of this one first. Click if it is only a voice" : "Used as it is. Click if there is music in it"}
        onClick={() => music(source.id, !source.music)}
        className={cn("flex h-8 w-25 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-background-glass-thin font-medium transition-colors outline-none hover:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/60", source.music && !splits ? "text-accent-warning" : "text-foreground-secondary")}
      >
        <Icon size={13} strokeWidth={2} />
        {source.music ? "Has Music" : "Just Voice"}
      </button>
      <Button variant="tertiary" size="icon-xs" aria-label={`Remove ${source.name}`} onClick={remove}>
        <X size={14} strokeWidth={2} />
      </Button>
    </li>
  );
}

function KeptRow({ seconds }: { seconds: number }) {
  const { base, set } = useTrainStore();
  return (
    <div className="flex items-center gap-2 rounded-xl bg-background-primary py-1.5 pr-1.5 pl-3 text-xs">
      <History size={14} strokeWidth={2} className="shrink-0 text-accent-brand" />
      <span className="min-w-0 flex-1 truncate text-foreground-primary">Recordings from last time</span>
      <span className="shrink-0 tabular-nums text-foreground-tertiary">{formatDuration(seconds)}</span>
      <Button variant="tertiary" size="icon-xs" aria-label="Leave out the recordings from last time" onClick={() => set({ base: base && { ...base, recordings: null } })}>
        <X size={14} strokeWidth={2} />
      </Button>
    </div>
  );
}

export function TrainSources() {
  const sources = useTrainStore((s) => s.sources);
  const kept = useTrainStore((s) => s.base?.recordings ?? null);
  const addSong = useTrainStore((s) => s.addSong);
  const { sending, send } = useClips();
  const { ready, fission } = useStemModels();
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<"browse" | "record" | null>(null);
  const [over, setOver] = useState(false);
  const total = sources.reduce((n, s) => n + s.seconds, kept?.seconds ?? 0);
  const splits = ready || !!fission?.small || !!fission?.large;
  const take = (files: File[]) => {
    const audio = files.filter(isAudio);
    if (audio.length === 0) return void toast.error("Those are not audio files");
    void send(audio.map((f) => ({ blob: f, name: f.name })));
  };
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
      take(Array.from(e.dataTransfer.files));
    },
  };
  const ways = [
    { label: "Library", icon: Search, onClick: () => setOpen("browse") },
    { label: "Upload", icon: Upload, onClick: () => file.current?.click() },
    { label: "Record", icon: Mic, onClick: () => setOpen("record") },
  ];
  const close = (o: boolean) => !o && setOpen(null);
  return (
    <section {...drop} className="relative flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span>Recordings</span>
        <span className="text-xs text-foreground-tertiary">One person, no echo</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {ways.map((o) => (
          <button key={o.label} type="button" disabled={!!sending} onClick={o.onClick} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-background-glass-thin text-xs font-medium transition-colors outline-none hover:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/60 disabled:opacity-40">
            <o.icon size={15} strokeWidth={2} className="text-foreground-secondary" />
            {o.label}
          </button>
        ))}
      </div>
      <Meter seconds={total} />
      {sending && (
        <div className="flex items-center gap-2 px-1 text-xs" aria-live="polite">
          <Loader2 size={13} className="shrink-0 animate-spin text-accent-brand" />
          <span className="min-w-0 flex-1 truncate">{sending.name}</span>
          <span className="shrink-0 tabular-nums text-foreground-tertiary">
            {sending.transfer ? transferText(sending.transfer) : "Starting"}
            {sending.left > 1 && `, ${sending.left - 1} more`}
          </span>
        </div>
      )}
      {kept && <KeptRow seconds={kept.seconds} />}
      {sources.length > 0 && (
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {sources.map((s) => (
            <SourceRow key={s.id} source={s} splits={splits} />
          ))}
        </ul>
      )}
      {sources.some((s) => s.music) && <p className={cn("text-xs", splits ? "text-foreground-tertiary" : "text-accent-warning")}>{splits ? "Runo pulls the vocals out of the ones with music before it trains." : "Pulling vocals out needs a stem model, which is not installed on this server yet."}</p>}
      {over && <div className="pointer-events-none absolute inset-1 z-10 flex items-center justify-center rounded-[14px] border-2 border-dashed border-accent-brand bg-background-primary/80 text-sm font-medium backdrop-blur-sm">Drop to add the recordings</div>}
      <input
        ref={file}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.flac,.ogg,.opus,.m4a,.aac,.webm"
        className="hidden"
        onChange={(e) => {
          take(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <LibraryPicker audioOnly open={open === "browse"} onOpenChange={close} onPick={addSong} added={sources.map((s) => s.id)} title="Add recordings" description="Pick as many as you like, vocal stems work best" />
      <RecordDialog open={open === "record"} onOpenChange={close} onDone={(blob, name) => void send([{ blob, name }])} />
    </section>
  );
}
