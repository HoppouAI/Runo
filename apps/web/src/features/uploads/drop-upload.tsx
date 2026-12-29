import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { Upload } from "lucide-react";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreateStore } from "@/features/create/create-store";
import { transferText, useUploadAudio } from "@/features/create/use-audio-source";
import { useAskAnalysis } from "./upload-choice";
import { useSees } from "@/features/auth/use-parts";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { isVoiceFile, useAddVoices } from "@/features/voice-models/voice-browser";
import { useVoiceStore } from "@/features/voice-models/voice-store";

const audioExt = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|webm|aif|aiff|wma)$/i;

function isAudio(file: File) {
  return file.type.startsWith("audio/") || audioExt.test(file.name);
}

function hasFiles(e: DragEvent) {
  return !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
}

type Progress = { name: string; index: number; total: number; ratio: number; eta: number | null };

export function DropUpload() {
  const upload = useUploadAudio();
  const askAnalysis = useAskAnalysis();
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const location = useLocation();
  const onCreate = location.pathname === "/" || location.pathname.startsWith("/create");
  const onVoice = location.pathname === "/voice";
  const addVoices = useAddVoices();
  const sees = useSees();
  const taking = sees("create") || sees("library") || (onVoice && sees("voice"));
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const timer = useRef<number | null>(null);
  const busy = useRef(false);
  const latest = useRef({ send: upload.mutateAsync, workspaceId, onCreate, onVoice, addVoices, askAnalysis, taking });
  latest.current = { send: upload.mutateAsync, workspaceId, onCreate, onVoice, addVoices, askAnalysis, taking };

  useEffect(() => {
    const stop = () => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = null;
      setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (!latest.current.taking || !hasFiles(e) || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      if (e.target instanceof Element && e.target.closest("[data-audio-drop]")) return stop();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      setDragging(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(stop, 250);
    };
    const drop = async (e: DragEvent) => {
      if (!latest.current.taking || !hasFiles(e) || e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      stop();
      if (busy.current) return;
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (latest.current.onVoice && files.some(isVoiceFile)) {
        const voice = await latest.current.addVoices(files.filter(isVoiceFile));
        if (voice) useVoiceStore.getState().set({ voiceId: voice.id });
        return;
      }
      const audio = files.filter(isAudio);
      if (audio.length === 0) {
        toast.error(files.length === 1 ? "That is not an audio file" : "None of those are audio files");
        return;
      }
      if (audio.length < files.length) toast.error(`Skipped ${files.length - audio.length} file${files.length - audio.length === 1 ? "" : "s"} that ${files.length - audio.length === 1 ? "is" : "are"} not audio`);
      busy.current = true;
      const { send, workspaceId, onCreate, onVoice, askAnalysis } = latest.current;
      const choice = onVoice ? { skipAnalysis: true, normalize: false } : await askAnalysis(audio.length === 1 ? (audio[0]?.name ?? "") : `${audio.length} files`);
      if (!choice) {
        busy.current = false;
        return;
      }
      let attached = false;
      for (const [index, file] of audio.entries()) {
        setProgress({ name: file.name, index, total: audio.length, ratio: 0, eta: null });
        try {
          const { song } = await send({ file, name: file.name, workspaceId, ...choice, onProgress: (t) => setProgress({ name: file.name, index, total: audio.length, ...t }) });
          if ((onCreate || onVoice) && !attached) {
            if (onVoice) useVoiceStore.getState().attach(song);
            else guardedAttach(song, "cover");
            attached = true;
          } else {
            toast.success(`Importing ${song.title}, it shows up under Uploads when ready`);
          }
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "The upload failed");
        }
      }
      setProgress(null);
      busy.current = false;
    };
    const dropListener = (e: DragEvent) => void drop(e);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", dropListener);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", dropListener);
      stop();
    };
  }, []);

  const show = dragging || progress !== null;
  if (!show) return null;

  return (
    <div className={cn("pointer-events-none fixed inset-0 z-65 flex items-center justify-center bg-background-primary/70 p-8 backdrop-blur-sm", progress && "pointer-events-auto")} aria-live="polite">
      <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-accent-brand/60 bg-background-secondary px-8 py-12 text-center shadow-[inset_0_0_90px_rgba(253,66,156,0.18)]">
        <Upload size={28} strokeWidth={1.5} className="text-accent-brand" />
        {progress ? (
          <>
            <h2 className="font-display font-bold text-3xl">Uploading</h2>
            <p className="max-w-xs truncate text-sm text-foreground-secondary">{progress.name}</p>
            <p className="text-xs tabular-nums text-foreground-tertiary">
              {progress.total > 1 ? `${progress.index + 1} of ${progress.total}, ` : ""}
              {transferText(progress)}
            </p>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-background-glass-thick">
              <div style={{ width: `${Math.max(3, Math.round(progress.ratio * 100))}%` }} className="h-full bg-accent-brand transition-[width] duration-200" />
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display font-bold text-3xl">Drop to upload</h2>
            <p className="text-sm text-foreground-secondary">{onVoice ? "Audio becomes what you convert. A .pth from HSVC or RVC gets added to your voices, drop its .index along with it." : onCreate ? "The first file becomes the audio for your next song, the rest land under Uploads in the Library." : "Audio files land under Uploads in the Library, ready for covers, remasters and extends."}</p>
          </>
        )}
      </div>
    </div>
  );
}
