import { useRef, useState } from "react";
import { Plus, SquarePlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { useCreateStore } from "@/features/create/create-store";
import { transferText, useUploadAudio, type Transfer } from "@/features/create/use-audio-source";
import { useAskAnalysis } from "@/features/uploads/upload-choice";
import { YoutubePopover } from "@/features/uploads/youtube-popover";

export function LibraryUploadButton() {
  const upload = useUploadAudio();
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const input = useRef<HTMLInputElement>(null);
  const [youtube, setYoutube] = useState(false);
  const youtubeButton = useRef<HTMLButtonElement>(null);
  const [progress, setProgress] = useState<Transfer | null>(null);
  const askAnalysis = useAskAnalysis();

  const onFile = async (list: FileList | null) => {
    const file = list?.[0];
    if (input.current) input.current.value = "";
    if (!file) return;
    const choice = await askAnalysis(file.name);
    if (!choice) return;
    setProgress({ ratio: 0, eta: null });
    upload.mutate(
      { file, name: file.name, workspaceId, ...choice, onProgress: setProgress },
      {
        onSuccess: ({ song }) => toast.success(`Importing ${song.title}, it shows up under Uploads when ready`),
        onError: (err) => toast.error(err.message),
        onSettled: () => setProgress(null),
      },
    );
  };

  return (
    <>
      <div className="inline-flex overflow-hidden rounded-xl">
        <Button variant="secondary" size="lg" className="rounded-r-none px-4 py-2.5 text-xs" onClick={() => input.current?.click()} disabled={progress !== null}>
          <Plus size={16} strokeWidth={2} />
          {progress === null ? "Audio" : transferText(progress)}
        </Button>
        <Menu
          align="end"
          trigger={
            <Button ref={youtubeButton} variant="secondary" size="lg" aria-label="More ways to import audio" className="rounded-l-none px-2 py-2.5" disabled={progress !== null}>
              <SquarePlay size={16} strokeWidth={1.75} />
            </Button>
          }
          items={[{ label: "Import from YouTube", icon: <SquarePlay size={16} strokeWidth={1.75} />, onClick: () => requestAnimationFrame(() => setYoutube(true)) }]}
        />
      </div>
      <input ref={input} type="file" accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.webm" className="hidden" onChange={(e) => void onFile(e.target.files)} />
      <YoutubePopover open={youtube} onOpenChange={setYoutube} anchor={youtubeButton} align="end" workspaceId={workspaceId} onAccepted={(song) => toast.success(`Importing ${song.title}, it shows up under Uploads when ready`)} />
    </>
  );
}
