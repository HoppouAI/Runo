import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cropMinSeconds, type SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { RangeWaveform, TimePill, clockTenths } from "@/features/create/range-waveform";
import { useSongPeaks } from "@/features/create/use-audio-source";
import { useClipPlayer } from "@/features/voices/use-clip-player";
import { useSongEdit } from "./audio-edit-dialog";

type Props = { song: SongSummary; open: boolean; onOpenChange: (open: boolean) => void };

const tenth = (t: number) => Math.floor(t * 10) / 10;

export function CropDialog({ song, open, onOpenChange }: Props) {
  const duration = tenth(song.duration);
  const [range, setRange] = useState({ start: 0, end: duration });
  const overview = useSongPeaks(song.id, open);
  const fine = useSongPeaks(song.id, open, "fine");
  const player = useClipPlayer(open ? `/media/songs/${song.id}.mp3` : null, song.duration);
  const { pause } = player;
  const edit = useSongEdit();
  const peaks = fine.data?.peaks ?? overview.data?.peaks;
  const length = range.end - range.start;
  const untouched = range.start <= 0 && range.end >= duration;

  useEffect(() => {
    if (open) setRange({ start: 0, end: duration });
    else pause();
  }, [open, duration, pause]);

  const onRange = (start: number, end: number) => {
    setRange({ start, end });
    if (player.playing && (player.position < start || player.position > end)) player.playRange({ start, end });
  };

  const onSeek = (t: number) => {
    if (!player.playing) return player.seek(t);
    player.playRange({ start: t, end: t < range.end ? range.end : song.duration });
  };

  const togglePlay = () => {
    if (player.playing) return player.pause();
    const inside = player.position >= range.start && player.position < range.end - 0.2;
    player.playRange({ start: inside ? player.position : range.start, end: range.end });
  };

  const submit = () => {
    player.pause();
    edit.mutate(
      { songId: song.id, kind: "crop", start: range.start, end: range.end },
      {
        onSuccess: (r) => {
          toast.success(`Making ${r.song.title}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Crop"
      description={`Keeps only the part between the handles as a new copy of ${song.title}. The original stays as it is.`}
      className="max-w-2xl"
      footer={
        <>
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={edit.isPending || untouched || length < cropMinSeconds}>
            {edit.isPending ? "Starting" : "Save"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {peaks ? (
          <RangeWaveform peaks={peaks} duration={song.duration} start={range.start} end={range.end} onRange={onRange} minLength={cropMinSeconds} position={player.position} playing={player.playing} onSeek={onSeek} />
        ) : (
          <div className="mt-[15px] h-20 w-full animate-pulse rounded-xl border border-white/20 bg-background-primary" />
        )}
        <div className="flex items-center gap-2">
          <Button variant="standard" size="icon-sm" aria-label={player.playing ? "Pause" : "Play the selection"} onClick={togglePlay} disabled={!peaks}>
            {player.playing ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
          </Button>
          <div className="flex flex-1 items-center gap-2 rounded-xl bg-background-glass-thin px-3 py-1.5">
            <span className="text-sm text-foreground-tertiary">Trim</span>
            <TimePill label="Crop start" value={range.start} onCommit={(v) => onRange(Math.max(0, Math.min(v, range.end - cropMinSeconds)), range.end)} />
            <span aria-hidden className="h-px w-2 bg-foreground-tertiary" />
            <TimePill label="Crop end" value={range.end} onCommit={(v) => onRange(range.start, Math.min(duration, Math.max(v, range.start + cropMinSeconds)))} />
            <span className="ml-auto font-mono text-xs text-foreground-tertiary tabular-nums">{clockTenths(length)} kept</span>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
