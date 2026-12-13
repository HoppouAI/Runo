import { useRef, useState } from "react";
import { ChevronDown, Mic, Mic2, Plus, Search, SquarePlay, Upload } from "lucide-react";
import type { Song } from "@runo/shared";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useCreateStore } from "./create-store";
import { LibraryPicker } from "./library-picker";
import { RecordDialog } from "./record-dialog";
import { transferText, useUploadAudio, type Transfer } from "./use-audio-source";
import { useAskAnalysis } from "@/features/uploads/upload-choice";
import { YoutubePopover } from "@/features/uploads/youtube-popover";
import { VoicePickerDialog } from "@/features/voices/voice-slot";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { useScoreEngine } from "@/features/setup/use-setup";

const segment = "flex h-full w-full items-center justify-center gap-1 bg-background-fog-thin p-3 text-sm font-medium text-foreground-primary transition-colors hover:bg-background-fog-thick disabled:text-foreground-inactive disabled:hover:bg-background-fog-thin";

export function AddAudioRow() {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const yue2 = useScoreEngine();
  const upload = useUploadAudio();
  const fileInput = useRef<HTMLInputElement>(null);
  const [browse, setBrowse] = useState(false);
  const [record, setRecord] = useState(false);
  const [voice, setVoice] = useState(false);
  const [progress, setProgress] = useState<Transfer | null>(null);
  const askAnalysis = useAskAnalysis();
  const audioButton = useRef<HTMLButtonElement>(null);
  const [youtube, setYoutube] = useState(false);

  const send = async (file: Blob, name: string) => {
    const choice = await askAnalysis(name);
    if (!choice) return;
    setProgress({ ratio: 0, eta: null });
    upload.mutate(
      { file, name, workspaceId, ...choice, onProgress: setProgress },
      {
        onSuccess: ({ song }) => guardedAttach(song, "cover"),
        onError: (err) => toast.error(err.message),
        onSettled: () => setProgress(null),
      },
    );
  };

  const onFile = (list: FileList | null) => {
    const file = list?.[0];
    if (file) void send(file, file.name);
    if (fileInput.current) fileInput.current.value = "";
  };

  const pick = (song: Song) => guardedAttach(song, "cover");

  return (
    <>
      <div className={cn("grid h-14 w-full gap-px overflow-hidden rounded-full", yue2 ? "grid-cols-1" : "grid-cols-2")}>
        <Menu
          align="center"
          popupClassName="min-w-40 p-1"
          itemClassName="h-10 gap-2 rounded-lg px-3 py-2 text-[15px] font-medium"
          items={[
            { label: "Browse", icon: <Search />, onClick: () => setBrowse(true) },
            { label: "Upload", icon: <Upload />, onClick: () => fileInput.current?.click() },
            { label: "Record", icon: <Mic />, onClick: () => setRecord(true) },
            { label: "YouTube", icon: <SquarePlay />, onClick: () => requestAnimationFrame(() => setYoutube(true)) },
          ]}
          trigger={
            <button ref={audioButton} type="button" className={cn(segment, "group")} aria-label="Add audio - Browse, upload, or record audio" disabled={progress !== null}>
              <span className="relative size-4">
                <Plus size={16} strokeWidth={2} className="absolute inset-0 transition duration-200 group-data-popup-open:rotate-90 group-data-popup-open:opacity-0" />
                <ChevronDown size={16} strokeWidth={2} className="absolute inset-0 -rotate-90 opacity-0 transition duration-200 group-data-popup-open:rotate-180 group-data-popup-open:opacity-100" />
              </span>
              {progress === null ? "Audio" : transferText(progress)}
            </button>
          }
        />
        {!yue2 && (
          <button type="button" onClick={() => setVoice(true)} className={segment} aria-label="Add voice">
            <Mic2 size={16} strokeWidth={2} />
            Voice
          </button>
        )}
      </div>
      <input ref={fileInput} type="file" accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.webm" className="hidden" onChange={(e) => onFile(e.target.files)} />
      <LibraryPicker audioOnly={yue2} open={browse} onOpenChange={setBrowse} onPick={pick} />
      <RecordDialog open={record} onOpenChange={setRecord} onDone={(file, name) => void send(file, name)} />
      <VoicePickerDialog open={voice} onOpenChange={setVoice} />
      <YoutubePopover open={youtube} onOpenChange={setYoutube} anchor={audioButton} workspaceId={workspaceId} onAccepted={(song) => guardedAttach(song, "cover")} />
    </>
  );
}
