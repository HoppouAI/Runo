import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { dehissLevels, editLabels, type EditKind, type Job, type Song, type SongEditRequestInput, type SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { jobKeys, songKeys } from "@/features/songs/use-songs";

export function useSongEdit() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: SongEditRequestInput) => api.post<{ song: Song; job: Job }>("/edits", body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

type Props = { song: SongSummary; kind: Exclude<EditKind, "reverse" | "crop" | "normalize">; open: boolean; onOpenChange: (open: boolean) => void };

const speedPresets = [0.75, 1, 1.25, 1.5];

export function AudioEditDialog({ song, kind, open, onOpenChange }: Props) {
  const [speed, setSpeed] = useState(1.25);
  const [keepPitch, setKeepPitch] = useState(true);
  const [seconds, setSeconds] = useState(3);
  const [strength, setStrength] = useState(1);
  const edit = useSongEdit();
  const isSpeed = kind === "speed";
  const isHiss = kind === "dehiss";
  const maxFade = Math.max(0.5, Math.min(30, Math.floor(song.duration / 2)));

  useEffect(() => {
    if (!open) return;
    setSpeed(1.25);
    setKeepPitch(true);
    setSeconds(Math.min(3, maxFade));
    setStrength(1);
  }, [open, maxFade]);

  const submit = () => {
    edit.mutate(
      { songId: song.id, kind, speed, keepPitch, fadeSeconds: seconds, dehissStrength: strength },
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
      title={editLabels[kind]}
      description={isSpeed ? `A copy of ${song.title} played faster or slower. The original stays as it is.` : isHiss ? `A copy of ${song.title} with the crunchy hiss taken off the high end, the raspy vocals and crackly reverb tails. The original stays as it is.` : `A copy of ${song.title} that ${kind === "fade-in" ? "fades up from silence" : "fades down to silence"}. The original stays as it is.`}
      footer={
        <>
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={edit.isPending || (isSpeed && speed === 1)}>
            {edit.isPending ? "Starting" : "Apply"}
          </Button>
        </>
      }
    >
      {isHiss ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground-primary">Strength</span>
          <div className="flex flex-wrap gap-1.5">
            {dehissLevels.map((level) => (
              <Button key={level} variant={strength === level ? "primary" : "standard"} size="xs" onClick={() => setStrength(level)}>
                {level === 1 ? "1, as trained" : level}
              </Button>
            ))}
          </div>
          <span className="text-xs leading-5 text-foreground-tertiary">1 is how the filter was trained and fits most songs. 1.5 is the top of its normal range, 2 is only for stubborn robotic sounds and can dull the highs.</span>
        </div>
      ) : isSpeed ? (
        <>
          <Slider label="Speed" value={speed} onChange={setSpeed} min={0.5} max={2} step={0.05} format={(v) => `${v.toFixed(2)}x`} hint={`New length ${formatDuration(song.duration / speed)}`} />
          <div className="flex flex-wrap gap-1.5">
            {speedPresets.map((p) => (
              <Button key={p} variant={speed === p ? "primary" : "standard"} size="xs" onClick={() => setSpeed(p)}>
                {p}x
              </Button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-4 rounded-xl bg-background-glass-thin px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground-primary">Keep pitch</span>
              <span className="text-xs text-foreground-tertiary">{keepPitch ? "Only the tempo changes, the key stays the same." : "Tape style, faster is higher and slower is lower."}</span>
            </div>
            <Switch checked={keepPitch} onChange={setKeepPitch} label="Keep pitch" />
          </div>
        </>
      ) : (
        <Slider label="Fade length" value={seconds} onChange={setSeconds} min={0.5} max={maxFade} step={0.5} format={(v) => `${v.toFixed(1)} s`} hint={kind === "fade-in" ? "From the start of the song" : "Before the end of the song"} />
      )}
    </Dialog>
  );
}
