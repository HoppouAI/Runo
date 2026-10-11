import { useEffect, useRef, useState, type RefObject } from "react";
import { Popover } from "@base-ui/react/popover";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, SquarePlay, X } from "lucide-react";
import { isYoutubeUrl, type Settings, type Song } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { arrowClass, Nub } from "@/components/ui/menu";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { settingsKeys, useSettings } from "@/features/setup/use-setup";
import { useYoutube, useYoutubeStatus } from "./use-youtube";

const maxSeconds = 600;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: RefObject<Element | null>;
  workspaceId: string;
  onAccepted?: (song: Song) => void;
  align?: "start" | "center" | "end";
};

function OptionRow({ title, body, checked, onChange }: { title: string; body: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 px-1">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm text-foreground-primary">{title}</span>
        <span className="text-xs text-foreground-tertiary">{body}</span>
      </span>
      <Switch checked={checked} onChange={onChange} label={title} />
    </label>
  );
}

export function YoutubePopover({ open, onOpenChange, anchor, workspaceId, onAccepted, align = "start" }: Props) {
  const { info, start } = useYoutube();
  const status = useYoutubeStatus();
  const client = useQueryClient();
  const settings = useSettings().data;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [looked, setLooked] = useState("");
  const [error, setError] = useState("");
  const [listen, setListen] = useState(true);
  const [normalize, setNormalize] = useState(false);
  const reset = info.reset;

  useEffect(() => {
    if (!open) return;
    const s = settingsRef.current;
    setUrl("");
    setLooked("");
    setError("");
    setListen(s?.uploadAnalysis !== "skip");
    setNormalize(s?.normalizeUploads ?? false);
    reset();
  }, [open, reset]);

  const video = looked && looked === url.trim() ? info.data : undefined;
  const tooLong = (video?.duration ?? 0) > maxSeconds;
  const firstTime = !status.data?.ready;

  const look = (raw = url) => {
    const link = raw.trim();
    if (!link || info.isPending) return;
    if (!isYoutubeUrl(link)) return setError("That does not look like a YouTube link");
    setError("");
    info.mutate(link, {
      onSuccess: () => setLooked(link),
      onError: (err) => setError(err.message),
    });
  };

  const clear = () => {
    setUrl("");
    setLooked("");
    setError("");
    reset();
    input.current?.focus();
  };

  const changeNormalize = (on: boolean) => {
    setNormalize(on);
    api
      .put<Settings>("/settings", { normalizeUploads: on })
      .then((data) => client.setQueryData(settingsKeys.all, data))
      .catch((err: Error) => toast.error(err.message));
  };

  const send = () => {
    if (!video || tooLong || start.isPending) return;
    start.mutate(
      { url: looked, title: video.title, workspaceId, skipAnalysis: !listen, normalize },
      {
        onSuccess: ({ song }) => {
          onOpenChange(false);
          onAccepted?.(song);
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" align={align} sideOffset={12} collisionPadding={16} className="z-50 outline-none">
          <Popover.Popup aria-label="Import from YouTube" initialFocus={input} className="popup flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3 p-3">
            <Popover.Arrow className={arrowClass}>
              <Nub />
            </Popover.Arrow>
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2">
                <SquarePlay size={16} strokeWidth={1.75} className="text-accent-brand" />
                <span className="text-sm font-medium text-foreground-primary">Import from YouTube</span>
              </div>
              <Popover.Close
                render={
                  <Button variant="tertiary" size="icon-xs" aria-label="Close">
                    <X size={16} strokeWidth={1.75} />
                  </Button>
                }
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  ref={input}
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setError("");
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData("text").trim();
                    if (!isYoutubeUrl(pasted)) return;
                    e.preventDefault();
                    setUrl(pasted);
                    look(pasted);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (video) send();
                    else look();
                  }}
                  placeholder="Paste a YouTube link"
                  aria-label="YouTube link"
                  spellCheck={false}
                  className="h-10 w-full rounded-lg bg-background-glass-thin pr-9 pl-3 text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/40"
                />
                {url && (
                  <button type="button" onClick={clear} aria-label="Clear link" className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-foreground-tertiary hover:bg-background-glass-thick hover:text-foreground-primary">
                    <X size={14} strokeWidth={2} />
                  </button>
                )}
              </div>
              {!video && (
                <Button variant="secondary" size="md" onClick={() => look()} disabled={!url.trim() || info.isPending} className="h-10 shrink-0">
                  {info.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
                  Look up
                </Button>
              )}
            </div>

            {info.isPending && <p className="px-1 text-xs text-foreground-tertiary">{firstTime ? "Getting the video downloader, this only happens once..." : "Reading the video..."}</p>}
            {!info.isPending && !video && !error && <p className="px-1 text-xs text-foreground-tertiary">{firstTime ? "Paste a link to look it up. The first import downloads a small helper, about 17 MB, once." : "Paste a link to look it up. Videos up to 10 minutes."}</p>}

            {video && (
              <>
                <div className="flex gap-3 rounded-lg bg-background-glass-thin p-2 pr-3">
                  {video.thumbnail ? <img src={video.thumbnail} alt="" className="h-14 w-24 shrink-0 rounded-md object-cover" /> : <div className="h-14 w-24 shrink-0 rounded-md bg-background-glass-thick" />}
                  <div className="flex min-w-0 flex-col justify-center gap-0.5">
                    <p className="line-clamp-2 text-sm font-medium leading-5 text-foreground-primary">{video.title}</p>
                    <p className={cn("truncate text-xs", tooLong ? "text-accent-warning" : "text-foreground-tertiary")}>
                      {[video.uploader, video.duration > 0 ? formatDuration(video.duration) : ""].filter(Boolean).join(", ")}
                    </p>
                  </div>
                </div>
                {tooLong ? (
                  <p className="flex items-center gap-1.5 px-1 text-xs text-accent-warning">
                    <AlertTriangle size={13} strokeWidth={2} />
                    Longer than 10 minutes, it cannot be imported
                  </p>
                ) : (
                  <div className="flex flex-col gap-3 border-t border-border-primary pt-3">
                    <OptionRow title="Listen for lyrics and details" body="Fills in the lyrics, tempo, key and a description. Covers come out better, takes a bit longer." checked={listen} onChange={setListen} />
                    <OptionRow title="Normalize audio" body="Turns songs mastered too loud down to a normal level so they do not clip. Quiet ones come up a little." checked={normalize} onChange={changeNormalize} />
                  </div>
                )}
              </>
            )}

            {error && <p className="px-1 text-xs text-accent-error">{error}</p>}

            {video && !tooLong && (
              <div className="flex items-center justify-between gap-3 px-1">
                <span className="text-xs text-foreground-tertiary">Downloads in the background, watch it in the sidebar.</span>
                <Button variant="primary" size="md" onClick={send} disabled={start.isPending} className="shrink-0">
                  {start.isPending ? <Loader2 size={14} className="animate-spin" /> : <SquarePlay size={16} strokeWidth={1.75} />}
                  Import
                </Button>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
