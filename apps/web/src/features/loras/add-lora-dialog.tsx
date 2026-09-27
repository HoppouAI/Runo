import { useRef, useState, type DragEvent } from "react";
import { Copy, Download, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { transferText } from "@/features/create/use-audio-source";
import type { Transfer } from "@/lib/chunked-upload";
import { useLoraMutations } from "./use-loras";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; folder: string };

const accepted = [".safetensors", ".zip"];

function acceptable(file: File) {
  const lower = file.name.toLowerCase();
  return accepted.some((ext) => lower.endsWith(ext));
}

export function AddLoraDialog({ open, onOpenChange, folder }: Props) {
  const { upload, fetchLora } = useLoraMutations();
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState("");
  const [over, setOver] = useState(false);
  const [current, setCurrent] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [transfer, setTransfer] = useState<Transfer | null>(null);

  const uploadAll = async (files: File[]) => {
    const good = files.filter(acceptable);
    if (good.length === 0) return toast.error("Pick .safetensors files or a zip of a LoRA folder");
    setProgress({ done: 0, total: good.length });
    let added = 0;
    for (const [i, file] of good.entries()) {
      setCurrent(file.name);
      setProgress({ done: i, total: good.length });
      try {
        setTransfer(null);
        const res = await upload.mutateAsync({ file, onProgress: setTransfer });
        added += res.ids.length;
      } catch (err) {
        toast.error(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    setProgress(null);
    setTransfer(null);
    setCurrent("");
    if (added > 0) {
      toast.success(added === 1 ? "LoRA added, the engine reloads it when it is free" : `${added} LoRAs added, the engine reloads them when it is free`);
      onOpenChange(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void uploadAll(Array.from(e.dataTransfer.files));
  };

  const startFetch = () => {
    const text = source.trim();
    if (!text) return;
    fetchLora.mutate(text, {
      onSuccess: (res) => {
        toast.success(res.items.length === 1 ? "Downloading 1 file, watch the LoRAs tab" : `Downloading ${res.items.length} files, watch the LoRAs tab`);
        setSource("");
        onOpenChange(false);
      },
      onError: (err) => toast.error(err.message),
    });
  };

  const copyPath = () => {
    void navigator.clipboard.writeText(folder).then(() => toast.success("Folder path copied"));
  };

  const busy = progress !== null;

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)} title="Add a LoRA" description="LoRAs are small add-ons trained on top of a sound model. Each one fits either the 2B or the XL models." className="max-w-lg">
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
          over ? "border-accent-brand bg-accent-brand/10" : "border-border-secondary bg-background-glass-thin hover:bg-background-glass-thick",
          busy && "opacity-60",
        )}
      >
        {busy ? <Loader2 size={22} strokeWidth={1.75} className="animate-spin text-accent-brand" /> : <Upload size={22} strokeWidth={1.75} className="text-foreground-tertiary" />}
        {busy ? (
          <span className="text-sm text-foreground-primary">
            Uploading {current} ({progress.done + 1} of {progress.total})
            {transfer && <span className="block text-xs text-foreground-tertiary tabular-nums">{transferText(transfer)}</span>}
          </span>
        ) : (
          <>
            <span className="text-sm text-foreground-primary">Drop files here or click to browse</span>
            <span className="text-xs text-foreground-tertiary">A .safetensors file, or a zip of a folder with adapter_model.safetensors inside</span>
          </>
        )}
        <input ref={input} type="file" accept={accepted.join(",")} multiple className="hidden" onChange={(e) => void uploadAll(Array.from(e.target.files ?? [])).finally(() => (e.target.value = ""))} />
      </button>

      <Field label="From HuggingFace" hint="Repo name or a link to the file">
        <div className="flex gap-2">
          <Input value={source} onChange={(e) => setSource(e.target.value)} onKeyDown={(e) => e.key === "Enter" && startFetch()} placeholder="ACE-Step/ACE-Step-v1.5-chinese-new-year-LoRA" disabled={busy} />
          <Button variant="primary" size="md" onClick={startFetch} disabled={!source.trim() || fetchLora.isPending || busy} className="shrink-0 gap-1.5">
            {fetchLora.isPending ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} strokeWidth={2} />}
            Download
          </Button>
        </div>
      </Field>

      <div className="flex items-center justify-between gap-3 rounded-xl bg-background-fog-thin px-3 py-2 text-xs text-foreground-tertiary">
        <span className="min-w-0">
          Already have files? Drop them into <span className="font-mono break-all text-foreground-secondary">{folder}</span> and press Rescan.
        </span>
        <Button variant="tertiary" size="icon-xs" aria-label="Copy folder path" onClick={copyPath} className="shrink-0">
          <Copy size={13} strokeWidth={1.75} />
        </Button>
      </div>
    </Dialog>
  );
}
