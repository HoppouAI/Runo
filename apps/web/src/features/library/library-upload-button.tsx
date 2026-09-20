import { useRef, useState } from "react";
import { Plus, SquarePlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { useCreateStore } from "@/features/create/create-store";
import { useUploadAudio } from "@/features/create/use-audio-source";
import { YoutubeDialog } from "@/features/uploads/youtube-dialog";

export function LibraryUploadButton() {
  const upload = useUploadAudio();
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const input = useRef<HTMLInputElement>(null);
  const [youtube, setYoutube] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const onFile = (list: FileList | null) => {
    const file = list?.[0];
    if (input.current) input.current.value = "";
    if (!file) return;
    setProgress(0);
    upload.mutate(
      { file, name: file.name, workspaceId, onProgress: setProgress },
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
          {progress === null ? "Audio" : `Uploading ${Math.round(progress * 100)}%`}
        </Button>
        <Menu
          align="end"
          trigger={
            <Button variant="secondary" size="lg" aria-label="More ways to import audio" className="rounded-l-none px-2 py-2.5" disabled={progress !== null}>
              <SquarePlay size={16} strokeWidth={1.75} />
            </Button>
          }
          items={[{ label: "Import from YouTube", icon: <SquarePlay size={16} strokeWidth={1.75} />, onClick: () => setYoutube(true) }]}
        />
      </div>
      <input ref={input} type="file" accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.webm" className="hidden" onChange={(e) => onFile(e.target.files)} />
      <YoutubeDialog open={youtube} onOpenChange={setYoutube} workspaceId={workspaceId} onAccepted={(song) => toast.success(`Importing ${song.title}, it shows up under Uploads when ready`)} />
    </>
  );
}
