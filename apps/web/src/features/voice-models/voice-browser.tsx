import { useRef, useState, type DragEvent } from "react";
import { create } from "zustand";
import { Dumbbell, Loader2, Search, Upload } from "lucide-react";
import type { VoiceModel } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { transferText, type Transfer } from "@/features/create/use-audio-source";
import { useVoiceModels, useVoiceMutations } from "./use-voice-models";
import { VoiceCard } from "./voice-card";

export const voiceAccept = ".pth,.pt,.gguf,.index,.zip";
export const isVoiceFile = (file: File) => /\.(pth|pt|gguf|index)$/i.test(file.name);
const isIndex = (file: File) => /\.index$/i.test(file.name);

const plain = (name: string) => name.replace(/\.[^.]+$/, "").replace(/^(added|trained)_/i, "").replace(/_(\d+e|IVF\d+|best_epoch|v[12]$).*$/i, "").toLowerCase();

function withIndex(files: File[]) {
  const indexes = files.filter(isIndex).filter((f, _, all) => all.length === 1 || !/^trained_/i.test(f.name));
  const voices = files.filter((f) => !isIndex(f));
  return voices.map((file) => ({ file, index: voices.length === 1 && indexes.length === 1 ? indexes[0] : indexes.find((f) => plain(f.name).includes(plain(file.name)) || f.name.toLowerCase().includes(plain(file.name))) }));
}

export const useSending = create<{ name: string; left: number; transfer: Transfer | null }>(() => ({ name: "", left: 0, transfer: null }));

export function useAddVoices() {
  const { upload } = useVoiceMutations();
  return async (files: File[]) => {
    const good = withIndex(files.filter((f) => isVoiceFile(f) || /\.zip$/i.test(f.name)));
    if (good.length === 0) return void toast.error(files.some(isIndex) ? "Pick the .pth together with its .index" : "Pick the .pth HSVC or RVC made, or a voice .gguf");
    if (useSending.getState().name) return void toast.info("Let the other voice finish uploading first");
    let last: VoiceModel | null = null;
    for (const [i, { file, index }] of good.entries()) {
      useSending.setState({ name: file.name, left: good.length - i, transfer: null });
      try {
        last = await upload.mutateAsync({ file, index, onProgress: (transfer) => useSending.setState({ transfer }) });
      } catch (err) {
        toast.error(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    useSending.setState({ name: "", left: 0, transfer: null });
    if (last) toast.success(good.length > 1 ? "Your voices are ready to use" : last.kind === "rvc" && !last.indexed ? `${last.name} is ready to use. If it came with an .index, upload both together to use that too` : `${last.name} is ready to use`);
    return last;
  };
}

function Sending() {
  const { name, left, transfer } = useSending();
  if (!name) return null;
  const reading = (transfer?.ratio ?? 0) >= 1;
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-background-glass-thin p-3 text-xs" aria-live="polite">
      <span className="flex items-center gap-2">
        <Loader2 size={13} className="shrink-0 animate-spin text-accent-brand" />
        <span className="min-w-0 flex-1 truncate text-foreground-primary">{name}</span>
        <span className="shrink-0 tabular-nums text-foreground-tertiary">{reading ? "Checking the voice" : transfer ? transferText(transfer) : "Starting"}{left > 1 ? `, ${left - 1} more` : ""}</span>
      </span>
      <span className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
        <span style={{ width: `${Math.max(3, Math.round((transfer?.ratio ?? 0) * 100))}%` }} className="block h-full bg-accent-brand transition-[width] duration-200" />
      </span>
    </div>
  );
}

export function VoiceBrowser({ selectedId, onSelect, columns = "grid-cols-1", className, onTrain }: { selectedId: string | null; onSelect: (voice: VoiceModel) => void; columns?: string; className?: string; onTrain?: () => void }) {
  const list = useVoiceModels();
  const add = useAddVoices();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [over, setOver] = useState(false);
  const voices = list.data?.voices ?? [];
  const q = query.trim().toLowerCase();
  const shown = voices.filter((v) => !q || v.name.toLowerCase().includes(q) || v.notes.toLowerCase().includes(q));

  const take = async (files: File[]) => {
    const voice = await add(files);
    if (voice && files.filter((f) => !isIndex(f)).length === 1) onSelect(voice);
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
      void take(Array.from(e.dataTransfer.files));
    },
  };
  const pick = () => input.current?.click();

  return (
    <div {...drop} className={cn("relative flex min-h-0 flex-col gap-3", className)}>
      <div className="flex items-center gap-2 px-4">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-background-fog-thin px-4 text-sm focus-within:bg-background-fog-thick">
          <Search size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search voices" aria-label="Search voices" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-tertiary" />
        </label>
        {onTrain && (
          <Button variant="standard" onClick={onTrain}>
            <Dumbbell size={16} strokeWidth={2} />
            Train
          </Button>
        )}
        <Button variant="primary" onClick={pick}>
          <Upload size={16} strokeWidth={2} />
          Upload
        </Button>
        <input ref={input} type="file" accept={voiceAccept} multiple className="hidden" onChange={(e) => void take(Array.from(e.target.files ?? [])).finally(() => input.current && (input.current.value = ""))} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
        <Sending />
        {shown.length > 0 ? (
          <div className={cn("grid gap-2", columns)}>
            {shown.map((v) => (
              <VoiceCard key={v.id} voice={v} selected={v.id === selectedId} onSelect={onSelect} />
            ))}
          </div>
        ) : list.isPending ? (
          <p className="py-10 text-center text-sm text-foreground-tertiary">Loading voices</p>
        ) : voices.length > 0 ? (
          <p className="py-10 text-center text-sm text-foreground-tertiary">No voices match that search</p>
        ) : (
          <button type="button" onClick={pick} className="flex min-h-56 flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-secondary px-6 text-center transition-colors outline-none hover:bg-background-glass-thin focus-visible:ring-2 focus-visible:ring-border-focus/60">
            <Upload size={22} strokeWidth={1.75} className="text-foreground-tertiary" />
            <span className="text-sm font-medium text-foreground-primary">Add your first voice</span>
            <span className="max-w-xs text-xs text-foreground-tertiary">Drop in the .pth from HSVC or RVC. RVC voices often come with an .index, add both at once. Only you can see and use your voices.</span>
          </button>
        )}
      </div>
      {over && <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent-brand bg-background-primary/80 text-sm font-medium backdrop-blur-sm">Drop to add the voice</div>}
    </div>
  );
}
