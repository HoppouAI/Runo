import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, SquarePlay } from "lucide-react";
import type { Settings, Song } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { formatDuration } from "@/lib/format";
import { api } from "@/lib/api";
import { settingsKeys, useSettings } from "@/features/setup/use-setup";
import { useYoutube, useYoutubeStatus } from "./use-youtube";
import { useAskAnalysis } from "./upload-choice";

type Stage = "input" | "ready";

export function YoutubeDialog({ open, onOpenChange, workspaceId, onAccepted }: { open: boolean; onOpenChange: (open: boolean) => void; workspaceId: string; onAccepted?: (song: Song) => void }) {
  const { info, start } = useYoutube();
  const status = useYoutubeStatus();
  const [url, setUrl] = useState("");
  const [stage, setStage] = useState<Stage>("input");
  const [error, setError] = useState("");
  const askAnalysis = useAskAnalysis();
  const client = useQueryClient();
  const saved = useSettings().data?.normalizeUploads ?? false;
  const [normalize, setNormalize] = useState(saved);
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const reset = info.reset;

  useEffect(() => {
    if (!open) return;
    setUrl("");
    setStage("input");
    setError("");
    setNormalize(savedRef.current);
    reset();
  }, [open, reset]);

  const changeNormalize = (on: boolean) => {
    setNormalize(on);
    api
      .put<Settings>("/settings", { normalizeUploads: on })
      .then((data) => client.setQueryData(settingsKeys.all, data))
      .catch((err: Error) => toast.error(err.message));
  };

  const another = () => {
    setUrl("");
    setStage("input");
    setError("");
    reset();
  };

  const look = () => {
    setError("");
    info.mutate(url.trim(), {
      onSuccess: () => setStage("ready"),
      onError: (err) => setError(err.message),
    });
  };

  const send = async () => {
    onOpenChange(false);
    const choice = await askAnalysis(info.data?.title ?? url.trim(), normalize);
    if (!choice) return;
    start.mutate(
      { url: url.trim(), title: info.data?.title ?? "", workspaceId, ...choice },
      {
        onSuccess: ({ song }) => onAccepted?.(song),
        onError: (err) => toast.error(err.message),
      },
    );
  };

  const firstTime = !status.data?.ready;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Import from YouTube"
      description="Paste a video link, the audio is downloaded here and imported like an upload."
      footer={
        stage === "ready" ? (
          <>
            <Button variant="tertiary" size="md" onClick={another}>
              Another link
            </Button>
            <Button variant="primary" size="md" onClick={() => void send()}>
              <SquarePlay size={16} strokeWidth={1.75} />
              Import this
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && url.trim() && stage === "input") look();
              if (e.key === "Enter" && stage === "ready") void send();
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

        {stage === "ready" && (
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="flex flex-col gap-0.5">
              <span className="text-sm text-foreground-secondary">Normalize audio</span>
              <span className="text-xs text-foreground-tertiary">Turns songs that are mastered too loud down to a normal level so they do not clip. Quiet ones come up a little.</span>
            </span>
            <Switch checked={normalize} onChange={changeNormalize} label="Normalize audio" />
          </label>
        )}

        {stage === "ready" && <p className="text-xs text-foreground-tertiary">Pressing Import closes this window straight away and the download finishes in the background, watch it in the sidebar.</p>}
        {error && <p className="text-xs text-accent-error">{error}</p>}
      </div>
    </Dialog>
  );
}
