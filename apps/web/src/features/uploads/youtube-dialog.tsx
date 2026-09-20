import { useEffect, useState } from "react";
import { Loader2, SquarePlay } from "lucide-react";
import type { Song } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { useProgress } from "@/features/engine/progress-store";
import { useSong } from "@/features/songs/use-songs";
import { useYoutube, useYoutubeStatus } from "./use-youtube";

type Stage = "input" | "ready" | "importing" | "done";

const importStage: Partial<Record<Song["status"], string>> = {
  queued: "Waiting in line",
  planning: "Getting the audio ready",
  generating: "Converting the audio",
  finishing: "Listening for lyrics, tempo and key",
};

export function YoutubeDialog({ open, onOpenChange, workspaceId, onAccepted }: { open: boolean; onOpenChange: (open: boolean) => void; workspaceId: string; onAccepted?: (song: Song) => void }) {
  const { info, start } = useYoutube();
  const status = useYoutubeStatus();
  const progress = useProgress((s) => s.progress);
  const [url, setUrl] = useState("");
  const [stage, setStage] = useState<Stage>("input");
  const [error, setError] = useState("");
  const [imported, setImported] = useState<Song | null>(null);
  const [jobId, setJobId] = useState("");
  const song = useSong(imported && stage === "importing" ? imported.id : null).data?.song ?? imported;
  const mine = progress && jobId && progress.jobId === jobId ? progress : null;

  useEffect(() => {
    if (!open) return;
    setStage("input");
    setError("");
    setImported(null);
    setJobId("");
  }, [open]);

  useEffect(() => {
    if (!imported || stage !== "importing" || !song) return;
    if (song.status === "done") setStage("done");
    else if (song.status === "failed") setError(song.error || "The video could not be imported");
  }, [song, imported, stage]);

  const look = () => {
    setError("");
    info.mutate(url.trim(), {
      onSuccess: () => setStage("ready"),
      onError: (err) => setError(err.message),
    });
  };

  const send = () => {
    setError("");
    start.mutate(
      { url: url.trim(), title: info.data?.title ?? "", workspaceId },
      {
        onSuccess: ({ song, job }) => {
          setImported(song);
          setJobId(job.id);
          setStage("importing");
          onAccepted?.(song);
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  const busy = stage === "importing" && song?.status !== "failed";
  const percent = mine && mine.total > 0 ? Math.min(100, Math.round((mine.step / mine.total) * 100)) : null;
  const detail = mine?.detail ?? (song ? importStage[song.status] ?? "Working" : "Starting");
  const firstTime = !status.data?.ready;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !busy && onOpenChange(next)}
      title="Import from YouTube"
      description="Paste a video link, the audio is downloaded here and imported like an upload."
      footer={
        stage === "ready" ? (
          <>
            <Button variant="tertiary" size="md" onClick={() => setStage("input")} disabled={start.isPending}>
              Another link
            </Button>
            <Button variant="primary" size="md" onClick={send} disabled={start.isPending}>
              {start.isPending ? <Loader2 size={16} className="animate-spin" /> : <SquarePlay size={16} strokeWidth={1.75} />}
              Import this
            </Button>
          </>
        ) : stage === "done" ? (
          <Button variant="primary" size="md" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        ) : undefined
      }
    >
      {stage === "importing" ? (
        <div className="flex flex-col gap-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-glass-dense">
            <div className={cn("h-full rounded-full bg-accent-brand transition-[width] duration-300", percent === null && "w-1/3 animate-pulse")} style={percent === null ? undefined : { width: `${percent}%` }} />
          </div>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-foreground-secondary">{detail}</span>
            {percent !== null && <span className="shrink-0 tabular-nums text-foreground-tertiary">{percent}%</span>}
          </div>
          <p className="text-xs text-foreground-tertiary">
            You can close this and keep using OpenSuno, the import continues in the background and the song shows up in the Library when it is ready.
          </p>
          {error && <p className="text-xs text-accent-error">{error}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Input
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && url.trim() && stage === "input") look();
                if (e.key === "Enter" && stage === "ready") send();
              }}
              placeholder="https://www.youtube.com/watch?v=..."
              aria-label="YouTube link"
              spellCheck={false}
            />
            {stage === "input" && (
              <Button variant="primary" size="md" onClick={look} disabled={!url.trim() || info.isPending}>
                {info.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
                Look up
              </Button>
            )}
          </div>

          {stage === "input" && !info.isPending && <p className="text-xs text-foreground-tertiary">{firstTime ? "The first import downloads a small helper (about 17 MB), once." : "Videos up to 10 minutes. Downloads straight to this computer."}</p>}

          {info.isPending && <p className="text-xs text-foreground-tertiary">{firstTime ? "Getting the video downloader, this only happens once..." : "Reading the video..."}</p>}

          {stage === "ready" && info.data && (
            <div className="flex gap-3 rounded-xl bg-background-fog-thin p-2 pr-3">
              {info.data.thumbnail && <img src={info.data.thumbnail} alt="" className="h-16 w-28 shrink-0 rounded-lg object-cover" />}
              <div className="flex min-w-0 flex-col gap-0.5 py-1">
                <p className="truncate text-sm font-medium">{info.data.title}</p>
                <p className="truncate text-xs text-foreground-tertiary">
                  {info.data.uploader}
                  {info.data.duration > 0 ? `, ${formatDuration(info.data.duration)}` : ""}
                </p>
                {info.data.duration > 600 && <p className="text-xs text-accent-warning">Longer than 10 minutes, it cannot be used as a source</p>}
              </div>
            </div>
          )}

          {stage === "done" && song && <p className="text-sm text-foreground-secondary">Imported as {song.title}.</p>}
          {error && <p className="text-xs text-accent-error">{error}</p>}
        </div>
      )}
    </Dialog>
  );
}
