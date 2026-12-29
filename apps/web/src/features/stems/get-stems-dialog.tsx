import { useState } from "react";
import { Link } from "react-router";
import { Pause, Play, X } from "lucide-react";
import type { Separator, SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useSongPeaks } from "@/features/create/use-audio-source";
import { Waveform } from "@/features/create/waveform";
import { usePlayer } from "@/features/player/player-store";
import { useSeparate } from "@/features/songs/use-songs";
import { SmallChoice } from "./small-choice";
import { MissingModels, separators, SplitPicker, useSeparator, type SplitChoice } from "./split-picker";
import { StudioExtract } from "./studio-extract";

type Props = { song: SongSummary; open: boolean; onOpenChange: (open: boolean) => void };

type Choice = Separator | "studio";

const choices: { value: Choice; label: string; description: string }[] = [...separators, { value: "studio", label: "Studio model", description: "Plays the part again" }];

export function GetStemsDialog({ song, open, onOpenChange }: Props) {
  const usual = useSeparator();
  const [picked, setSeparator] = useState<Choice | null>(null);
  const separator = picked ?? usual;
  const separate = useSeparate();

  const submit = (body: SplitChoice) =>
    separate.mutate(
      { id: song.id, body },
      {
        onSuccess: (r) => {
          toast.success(body.mode === "auto" ? `Splitting ${song.title}, silent stems get dropped when it is done` : `Extracting ${r.songs.length} ${r.songs.length === 1 ? "stem" : "stems"} from ${song.title}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label="Extract Stems" className="max-w-xl rounded-2xl border border-border-primary">
      <div className="flex items-center justify-between gap-4 p-5 pb-4">
        <h2 className="text-2xl font-medium text-foreground-primary">Extract Stems</h2>
        <Button variant="tertiary" size="icon-xs" aria-label="Close" onClick={() => onOpenChange(false)}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col overflow-y-auto px-5 pb-5">
        <div className="rounded-xl bg-background-glass-thin pt-4">
          <SourceRows song={song} />

          <div className="mt-3 border-t border-border-primary px-4 pt-3 pb-3">
            <SmallChoice label="Separate with" value={separator} options={choices} onChange={setSeparator} />

            {separator === "studio" ? <StudioExtract song={song} onDone={() => onOpenChange(false)} /> : <SplitPicker busy={separate.isPending} action="Extract" separator={separator} onSplit={submit} />}
          </div>
        </div>
        {separator !== "studio" && <MissingModels separator={separator} />}
      </div>
    </DialogShell>
  );
}

function SourceRows({ song }: { song: SongSummary }) {
  const peaks = useSongPeaks(song.id, song.status === "done");
  const current = usePlayer((s) => s.queue[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => (s.queue[s.index]?.id === song.id ? s.position : null));
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const seek = usePlayer((s) => s.seek);
  const active = current && playing;

  const onPlay = () => {
    if (current) toggle();
    else play(song);
  };

  const onSeek = (seconds: number) => {
    if (!current) play(song);
    else if (!playing) toggle();
    seek(seconds);
  };

  return (
    <>
      <div className="flex items-center gap-3 px-4">
        <img src={songArtUrl(song.artSeed)} alt="" className="h-[3.1875rem] w-[2.375rem] shrink-0 rounded object-cover" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link to={`/song/${song.id}`} className="truncate text-sm text-foreground-primary hover:underline">
            {song.title}
          </Link>
          {song.caption && <span className="line-clamp-1 text-xs text-foreground-tertiary">{song.caption}</span>}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between px-4">
        <button type="button" onClick={onPlay} className="flex items-center gap-1.5 text-xs text-foreground-tertiary hover:text-foreground-primary">
          {active ? <Pause size={10} strokeWidth={0} fill="currentColor" /> : <Play size={10} strokeWidth={0} fill="currentColor" />}
          Full Song
        </button>
        <span className="font-mono text-[10px] text-foreground-tertiary tabular-nums">
          {position !== null ? `${formatDuration(position)} / ` : ""}
          {formatDuration(song.duration)}
        </span>
      </div>
      <div className="mt-1.5 px-4">
        {peaks.data ? (
          <Waveform compact peaks={peaks.data.peaks} duration={song.duration} mode="plain" rangeStart={0} rangeEnd={song.duration} extendBy={0} position={position} playing={active} onSeek={onSeek} />
        ) : (
          <div className="h-[2.6875rem] rounded-md bg-background-glass-thin" />
        )}
      </div>
    </>
  );
}
