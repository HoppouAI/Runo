import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { SharedSong } from "@opensuno/shared";
import { Download, Headphones, Pause, Play, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toaster, toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { api, ApiError } from "@/lib/api";
import { formatDuration, songArtUrl, styleChips } from "@/lib/format";
import { OpenSunoLogo } from "@/app/logo";
import { UserAvatar } from "@/features/auth/user-avatar";
import { useAuth } from "@/features/auth/use-auth";
import { ProgressBar } from "@/features/player/progress-bar";
import { formatDate, tierLabel } from "@/features/song/song-meta";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { useRemixShared, useSharedSong } from "./use-share";

export function SharePage() {
  const { token = "" } = useParams<{ token: string }>();
  const shared = useSharedSong(token);

  useEffect(() => {
    if (shared.data) document.title = `${shared.data.title} | OpenSuno`;
  }, [shared.data]);

  return (
    <div className="h-dvh overflow-y-auto bg-background-primary text-foreground-primary">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Link to="/create" aria-label="Open OpenSuno">
          <OpenSunoLogo className="h-4 w-auto" />
        </Link>
        <Link to="/create" className="text-sm text-foreground-tertiary hover:text-foreground-primary">
          Make your own
        </Link>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-12">
        {shared.isPending ? (
          <div className="h-96 rounded-xl bg-background-secondary" />
        ) : shared.data ? (
          <SharedView key={token} song={shared.data} />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl bg-background-secondary px-6 py-20 text-center">
            <p className="font-serif text-3xl">This link doesn't work anymore</p>
            <p className="max-w-sm text-sm text-foreground-tertiary">The owner may have stopped sharing the song, made a new link, or deleted it.</p>
          </div>
        )}
      </main>
      <Toaster />
    </div>
  );
}

function SharedView({ song }: { song: SharedSong }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const auth = useAuth();
  const remix = useRemixShared(song.token);
  const audio = useRef<HTMLAudioElement>(null);
  const counted = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(song.duration);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<"lyrics" | "details">(song.showPrompt ? "lyrics" : "details");
  const start = Math.max(0, Number(params.get("t")) || 0);
  const signedIn = !!auth.data?.user;

  const onLoaded = () => {
    const el = audio.current;
    if (!el) return;
    if (Number.isFinite(el.duration)) setDuration(el.duration);
    if (start > 0 && start < el.duration) {
      el.currentTime = start;
      setPosition(start);
    }
  };
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (!el.paused) return el.pause();
    void el.play().catch(() => toast.error("The browser blocked playback, press play again"));
    if (!counted.current) {
      counted.current = true;
      void api.post(`/share/${song.token}/play`).catch(() => undefined);
    }
  };
  const seek = (seconds: number) => {
    if (audio.current) audio.current.currentTime = seconds;
    setPosition(seconds);
  };
  const onRemix = () => {
    if (!signedIn) {
      toast.info("Sign in to OpenSuno to remix this song");
      return void navigate("/create");
    }
    remix.mutate(undefined, {
      onSuccess: ({ song: copy }) => {
        toast.success("Saved a copy to your library");
        guardedAttach(copy, "cover");
        void navigate("/create");
      },
      onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not remix this song"),
    });
  };

  const chips = styleChips(song.caption, 40);
  const long = song.caption.length > 160;
  const details: [string, string][] = [
    ["Duration", formatDuration(duration)],
    ["Model", song.modelTier ? (tierLabel[song.modelTier] ?? song.modelTier) : ""],
    ["Tempo", song.bpm ? `${song.bpm} bpm` : ""],
    ["Key", song.keyscale],
    ["Time signature", song.timesignature],
    ["Language", song.vocalLanguage],
    ["Plays", String(song.playCount)],
    ["Created", formatDate(song.createdAt)],
  ];

  return (
    <div className="flex flex-col rounded-xl bg-background-secondary">
      <audio
        ref={audio}
        src={`/media/share/${song.token}.mp3`}
        preload="metadata"
        onLoadedMetadata={onLoaded}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <div className="flex flex-wrap gap-5 p-4 sm:p-6">
        <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="group relative aspect-square w-full shrink-0 overflow-hidden rounded-xl ring-1 ring-border-primary ring-inset outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 sm:size-75">
          <img src={songArtUrl(song.artSeed)} alt="" className="size-full object-cover" />
          <span className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity", playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
            {playing ? <Pause size={48} fill="currentColor" strokeWidth={0} /> : <Play size={48} fill="currentColor" strokeWidth={0} className="ml-2" />}
          </span>
        </button>
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-3">
          <h1 className="font-serif text-4xl leading-tight tracking-tight wrap-break-word">{song.title}</h1>
          <div className="flex items-center gap-2 text-sm">
            <UserAvatar user={song.owner} className="size-6" />
            <span className="font-medium">{song.owner.displayName}</span>
          </div>
          {chips.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className={cn("text-xs leading-4 text-foreground-secondary", !expanded && "line-clamp-2")}>{chips.join(", ")}</p>
              {long && (
                <button type="button" onClick={() => setExpanded((v) => !v)} className="self-start text-xs text-foreground-tertiary underline-offset-2 hover:underline">
                  {expanded ? "Show less" : "+ Show full styles"}
                </button>
              )}
            </div>
          )}
          <p className="text-sm text-foreground-secondary">
            {formatDate(song.createdAt)}
            {song.modelTier && <span className="ml-2 rounded-[0.5em] bg-background-fog-thin px-1 font-mono text-[10px] uppercase ring-1 ring-current/40 ring-inset">{tierLabel[song.modelTier] ?? song.modelTier}</span>}
          </p>
          {song.origin && <OriginCard origin={song.origin} />}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex h-10 items-center gap-1.5 rounded-full bg-background-tertiary px-3 text-sm tabular-nums" title="Plays">
              <Headphones size={15} strokeWidth={1.75} />
              {song.playCount}
            </span>
            {song.allowDownload && (
              <a href={`/media/share/${song.token}.mp3?download`} download aria-label="Download MP3" className="inline-flex size-10 items-center justify-center rounded-full bg-background-tertiary hover:bg-dumbo-200">
                <Download size={16} strokeWidth={1.75} />
              </a>
            )}
          </div>
          <div className="flex items-center gap-2">
            {song.allowRemix && (
              <Button variant="standard" size="lg" onClick={onRemix} disabled={remix.isPending}>
                <Wand2 size={16} strokeWidth={1.75} />
                Remix
              </Button>
            )}
            <Button variant="primary" size="lg" onClick={toggle} className="px-6" aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} />}
            </Button>
          </div>
          <ProgressBar position={position} duration={duration} onSeek={seek} className="max-w-md pt-1" />
        </div>
      </div>
      <div className="flex flex-col gap-4 px-4 pb-6 sm:px-6">
        <div role="tablist" className="flex gap-2">
          {(song.showPrompt ? (["lyrics", "details"] as const) : (["details"] as const)).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn("rounded-md px-3 py-2 text-sm font-medium transition-colors", tab === t ? "bg-foreground-primary text-background-primary" : "bg-background-tertiary text-foreground-primary hover:bg-foreground-primary/30")}
            >
              {t === "lyrics" ? "Lyrics" : "Details"}
            </button>
          ))}
        </div>
        {tab === "lyrics" ? (
          <div className="rounded-lg bg-background-primary p-3 text-base leading-6 whitespace-pre-wrap">{song.instrumental ? "[Instrumental]" : song.lyrics || "No lyrics for this one."}</div>
        ) : (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 rounded-lg bg-background-primary p-4 text-sm">
            {details
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-foreground-tertiary">{label}</dt>
                  <dd className="wrap-break-word">{value}</dd>
                </div>
              ))}
          </dl>
        )}
      </div>
    </div>
  );
}

function OriginCard({ origin }: { origin: NonNullable<SharedSong["origin"]> }) {
  const body = (
    <>
      <img src={songArtUrl(origin.artSeed)} alt="" className="size-10 rounded-md object-cover" />
      <span className={cn("min-w-0 truncate text-xs leading-4 font-medium", origin.token && "hover:underline")}>{origin.title}</span>
    </>
  );
  return (
    <div className="max-w-55 rounded-lg bg-background-tertiary px-3 py-3">
      <p className="mb-1 text-xs leading-4 text-foreground-tertiary">{origin.label}</p>
      {origin.token ? (
        <Link to={`/s/${origin.token}`} className="flex items-center gap-3">
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3">{body}</div>
      )}
    </div>
  );
}
