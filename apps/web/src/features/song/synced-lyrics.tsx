import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Captions, Download, FileText, RefreshCw } from "lucide-react";
import { activeLine, isTagLine, songHasLyrics, toLrc, toSrt, type LyricSync, type Song, type SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { usePlayer } from "@/features/player/player-store";

export type LyricsFormat = "srt" | "lrc";

const syncKey = (id: string) => ["songs", "lyric-sync", id] as const;

export function canSyncLyrics(song: SongSummary | Song) {
  return song.status === "done" && song.hasLatent && song.modelTier !== "yue2" && !song.instrumental && songHasLyrics(song);
}

async function fetchSync(client: QueryClient, id: string, fresh = false) {
  const { sync } = await api.post<{ sync: LyricSync }>(`/songs/${id}/lyric-sync${fresh ? "?fresh=1" : ""}`);
  client.setQueryData(syncKey(id), sync);
  return sync;
}

function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useLyricsDownload() {
  const client = useQueryClient();
  return (song: SongSummary | Song, format: LyricsFormat) => {
    const cached = client.getQueryData<LyricSync | null>(syncKey(song.id));
    if (!cached) toast.info("Syncing the lyrics to the song, the download starts when it is ready");
    void (cached ? Promise.resolve(cached) : fetchSync(client, song.id)).then(
      (sync) => (format === "srt" ? saveFile(`${song.title}.srt`, toSrt(sync.lines), "application/x-subrip") : saveFile(`${song.title}.lrc`, toLrc(sync.lines), "text/plain")),
      (err: Error) => toast.error(err.message),
    );
  };
}

export function SyncedLyrics({ song, className }: { song: Song; className?: string }) {
  const client = useQueryClient();
  const eligible = canSyncLyrics(song);
  const query = useQuery({
    queryKey: syncKey(song.id),
    queryFn: () => api.get<{ sync: LyricSync | null }>(`/songs/${song.id}/lyric-sync`).then((r) => r.sync),
    enabled: eligible,
    staleTime: Infinity,
  });
  const sync = eligible ? (query.data ?? null) : null;
  const run = useMutation({ mutationFn: (fresh: boolean) => fetchSync(client, song.id, fresh), onError: (err: Error) => toast.error(err.message) });
  const position = usePlayer((s) => (s.queue[s.index]?.id === song.id ? s.position : -1));
  const playing = usePlayer((s) => s.playing && s.queue[s.index]?.id === song.id);
  const active = sync && position >= 0 ? activeLine(sync.lines, position) : -1;
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const download = useLyricsDownload();

  useEffect(() => {
    if (playing && active >= 0) activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active, playing]);

  const jump = (seconds: number) => {
    const player = usePlayer.getState();
    if (player.queue[player.index]?.id !== song.id) player.play(song);
    else if (!player.playing) player.toggle();
    usePlayer.getState().seek(seconds);
  };

  const plain = song.instrumental ? "[Instrumental]" : song.lyrics;
  return (
    <div className="flex flex-col gap-3">
      {sync ? (
        <div className={cn("flex flex-col items-start", className)}>
          {sync.lines.map((line, i) =>
            isTagLine(line.text) ? (
              <span key={i} className="mt-3 text-xs text-foreground-tertiary first:mt-0">
                {line.text}
              </span>
            ) : (
              <button
                key={i}
                ref={i === active ? activeRef : undefined}
                type="button"
                onClick={() => jump(line.start)}
                className={cn("text-left transition-colors hover:text-foreground-primary", position < 0 ? "text-foreground-primary" : i === active ? "font-medium text-foreground-primary" : "text-foreground-tertiary")}
              >
                {line.text}
              </button>
            ),
          )}
        </div>
      ) : (
        <div className={cn("whitespace-pre-wrap", className)}>{plain || "No lyrics were written for this one."}</div>
      )}
      {eligible && (
        <div className="flex items-center gap-1 text-xs text-foreground-tertiary">
          {sync ? (
            <>
              <span title="How clearly the model lines the sung words up with your lyrics. Higher is better, most songs land between 0.05 and 0.2" className="mr-auto tabular-nums">
                Lyric match {sync.ditScore.toFixed(2)}
              </span>
              <Menu
                trigger={
                  <Button variant="ghost" size="xs" aria-label="Download synced lyrics">
                    <Download size={14} strokeWidth={1.75} />
                    Synced lyrics
                  </Button>
                }
                items={[
                  { label: "SRT subtitles", icon: <Captions />, onClick: () => download(song, "srt") },
                  { label: "LRC lyrics", icon: <FileText />, onClick: () => download(song, "lrc") },
                ]}
              />
              <Button variant="ghost" size="xs" disabled={run.isPending} onClick={() => run.mutate(true)} title="Time the lyrics to the song again, use it when the lines drift or after fixing the words">
                <RefreshCw size={14} strokeWidth={1.75} className={cn(run.isPending && "animate-spin")} />
                {run.isPending ? "Re-syncing..." : "Re-sync"}
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="xs" disabled={run.isPending || query.isPending} onClick={() => run.mutate(false)} title="Time every lyric line to the song so it follows along while playing" className="-ml-3">
              <Captions size={14} strokeWidth={1.75} />
              {run.isPending ? "Syncing lyrics..." : "Sync lyrics to the song"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
