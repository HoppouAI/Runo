import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { SharedSong } from "@runo/shared";
import { Download, Headphones, Link2, Pause, Play, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toaster, toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { ApiError } from "@/lib/api";
import { formatDuration, songArtUrl, styleChips } from "@/lib/format";
import { RunoLogo } from "@/app/logo";
import { UserAvatar } from "@/features/auth/user-avatar";
import { useAuth } from "@/features/auth/use-auth";
import { useSees } from "@/features/auth/use-parts";
import { formatDate, tierLabel } from "@/features/song/song-meta";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { useRemixShared, useSharedSong } from "./use-share";
import { SharePlayerBar, useShareAudio } from "./share-player";
import { ShareLyrics } from "./share-lyrics";
import { usePageTitle } from "@/lib/use-page-title";

export function SharePage() {
  const { token = "" } = useParams<{ token: string }>();
  const shared = useSharedSong(token);
  usePageTitle(shared.data?.title);

  return (
    <div className="h-dvh overflow-y-auto bg-background-primary text-foreground-primary">
      <header className="relative z-10 mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Link to="/create" aria-label="Open Runo">
          <RunoLogo className="h-4 w-auto" />
        </Link>
        <Link to="/create" className="text-sm text-foreground-tertiary hover:text-foreground-primary">
          Make your own
        </Link>
      </header>
      {shared.isPending ? (
        <div className="mx-auto h-96 max-w-5xl rounded-xl bg-background-secondary" />
      ) : shared.data ? (
        <SharedView key={token} song={shared.data} />
      ) : (
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 rounded-xl bg-background-secondary px-6 py-20 text-center">
          <p className="font-display font-bold text-3xl">This link doesn't work anymore</p>
          <p className="max-w-sm text-sm text-foreground-tertiary">The owner may have stopped sharing the song, made a new link, or deleted it.</p>
        </div>
      )}
      <Toaster />
    </div>
  );
}

function SharedView({ song }: { song: SharedSong }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const auth = useAuth();
  const remix = useRemixShared(song.token);
  const audio = useShareAudio(song, Math.max(0, Number(params.get("t")) || 0));
  const [expanded, setExpanded] = useState(false);
  const signedIn = !!auth.data?.user;
  const sees = useSees();

  const onRemix = () => {
    if (!signedIn) {
      toast.info("Sign in to Runo to remix this song");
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
  const copyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    void navigator.clipboard.writeText(url).then(
      () => toast.success("Link copied"),
      () => toast.error("Could not copy the link"),
    );
  };

  const allChips = styleChips(song.caption, 40);
  const tags = allChips.length > 0 && allChips.every((c) => c.length <= 32);
  const chips = expanded ? allChips : allChips.slice(0, 8);
  const more = tags ? allChips.length > chips.length : song.caption.length > 180;
  const model = song.modelTier ? (tierLabel[song.modelTier] ?? song.modelTier) : "";
  const details: [string, string][] = [
    ["Duration", formatDuration(audio.duration)],
    ["Model", model],
    ["Tempo", song.bpm ? `${song.bpm} bpm` : ""],
    ["Key", song.keyscale],
    ["Time signature", song.timesignature],
    ["Language", song.vocalLanguage],
    ["Plays", String(song.playCount)],
    ["Created", formatDate(song.createdAt)],
  ];

  return (
    <>
      {audio.element}
      <section className="relative -mt-16 overflow-hidden pt-16">
        <div aria-hidden="true" className="absolute inset-0">
          <div className="absolute inset-0 scale-110 bg-cover bg-center opacity-60 blur-3xl" style={{ backgroundImage: `url(${songArtUrl(song.artSeed)})` }} />
          <div className="absolute inset-0 bg-linear-to-b from-background-primary/40 via-background-primary/70 to-background-primary" />
        </div>
        <div className="relative mx-auto flex max-w-5xl flex-col gap-6 px-4 pt-4 pb-8 sm:flex-row sm:items-end">
          <button type="button" onClick={audio.toggle} aria-label={audio.playing ? "Pause" : "Play"} className="group relative aspect-square w-full max-w-72 shrink-0 self-center overflow-hidden rounded-xl shadow-[0_12px_40px_rgba(0,0,0,0.35)] outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 sm:size-60 sm:self-auto">
            <img src={songArtUrl(song.artSeed)} alt="" className="size-full object-cover" />
            <span className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity", audio.playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
              {audio.playing ? <Pause size={48} fill="currentColor" strokeWidth={0} /> : <Play size={48} fill="currentColor" strokeWidth={0} className="ml-2" />}
            </span>
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <h1 className="font-display font-bold text-4xl leading-tight tracking-tight wrap-break-word sm:text-5xl">{song.title}</h1>
            <div className="flex items-center gap-2 text-sm">
              <UserAvatar user={song.owner} className="size-7" />
              <span className="min-w-0 truncate font-medium">{song.owner.displayName}</span>
            </div>
            {!tags && song.caption && (
              <div className="flex max-w-2xl flex-col items-start gap-1">
                <p className={cn("text-sm leading-5 wrap-anywhere text-foreground-secondary", !expanded && "line-clamp-2")}>{song.caption}</p>
                {more && (
                  <button type="button" onClick={() => setExpanded((v) => !v)} className="text-xs text-foreground-tertiary hover:text-foreground-primary">
                    {expanded ? "Show less" : "Show full styles"}
                  </button>
                )}
              </div>
            )}
            {tags && (
              <div className="flex flex-wrap gap-1.5">
                {chips.map((chip, i) => (
                  <span key={i} className="rounded-full bg-background-glass-thin px-2.5 py-1 text-xs text-foreground-secondary ring-1 ring-border-primary ring-inset">
                    {chip}
                  </span>
                ))}
                {more && (
                  <button type="button" onClick={() => setExpanded(true)} className="rounded-full px-2 py-1 text-xs text-foreground-tertiary hover:text-foreground-primary">
                    + more
                  </button>
                )}
              </div>
            )}
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-foreground-tertiary">
              <span>{formatDate(song.createdAt)}</span>
              <span aria-hidden>·</span>
              <span className="tabular-nums">{formatDuration(audio.duration)}</span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Headphones size={14} strokeWidth={1.75} />
                {song.playCount}
              </span>
              {model && <span className="rounded-[0.5em] bg-background-fog-thin px-1 font-mono text-[10px] text-foreground-secondary uppercase ring-1 ring-current/40 ring-inset">{model}</span>}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button variant="primary" size="lg" onClick={audio.toggle} className="px-6">
                {audio.playing ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} />}
                {audio.playing ? "Pause" : "Play"}
              </Button>
              {song.allowRemix && sees("create") && (
                <Button variant="standard" size="lg" onClick={onRemix} disabled={remix.isPending}>
                  <Wand2 size={16} strokeWidth={1.75} />
                  Remix
                </Button>
              )}
              {song.allowDownload && (
                <a href={`/media/share/${song.token}.mp3?download`} download aria-label="Download MP3" title="Download MP3" className="inline-flex size-12 items-center justify-center rounded-full bg-background-tertiary hover:bg-ink-200">
                  <Download size={18} strokeWidth={1.75} />
                </a>
              )}
              <Button variant="standard" size="icon-lg" aria-label="Copy link" title="Copy link" onClick={copyLink}>
                <Link2 size={18} strokeWidth={1.75} />
              </Button>
            </div>
          </div>
        </div>
      </section>
      <main className={cn("mx-auto grid max-w-5xl gap-6 px-4 pb-32", song.showPrompt && "md:grid-cols-[minmax(0,1fr)_18rem]")}>
        {song.showPrompt && (
          <section className="rounded-xl bg-background-secondary p-5">
            <h2 className="mb-3 text-sm font-medium text-foreground-tertiary">Lyrics</h2>
            <ShareLyrics song={song} audio={audio} />
          </section>
        )}
        <aside className="flex flex-col gap-4 self-start">
          {song.origin && <OriginCard origin={song.origin} />}
          <section className="rounded-xl bg-background-secondary p-5">
            <h2 className="mb-3 text-sm font-medium text-foreground-tertiary">Details</h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
              {details
                .filter(([, v]) => v)
                .map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-foreground-tertiary">{label}</dt>
                    <dd className="wrap-break-word">{value}</dd>
                  </div>
                ))}
            </dl>
          </section>
        </aside>
      </main>
      <SharePlayerBar song={song} audio={audio} />
    </>
  );
}

function OriginCard({ origin }: { origin: NonNullable<SharedSong["origin"]> }) {
  const body = (
    <>
      <img src={songArtUrl(origin.artSeed)} alt="" className="size-10 rounded-md object-cover" />
      <span className={cn("min-w-0 truncate text-sm leading-5 font-medium", origin.token && "hover:underline")}>{origin.title}</span>
    </>
  );
  return (
    <div className="rounded-xl bg-background-secondary p-4">
      <p className="mb-2 text-xs leading-4 text-foreground-tertiary">{origin.label}</p>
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
