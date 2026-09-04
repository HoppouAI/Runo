import { X } from "lucide-react";
import type { AudioMode } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useSong } from "@/features/songs/use-songs";
import { useCreateStore } from "./create-store";

type Mode = Extract<AudioMode, "cover" | "remaster" | "extend" | "replace">;

const modeOptions: { value: Mode; label: string; description: string }[] = [
  { value: "cover", label: "Cover", description: "Reinterpret the song in your styles" },
  { value: "remaster", label: "Remaster", description: "Same song, cleaner render" },
  { value: "extend", label: "Extend", description: "Continue the song from the end" },
  { value: "replace", label: "Replace Section", description: "Regenerate a time range" },
];

function TimeInput({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-1 flex-col gap-1 text-xs">
      <span className="text-foreground-tertiary">{label}</span>
      <input
        type="number"
        min={0}
        max={max}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="h-9 rounded-lg bg-background-primary px-3 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-border-focus/40"
      />
    </label>
  );
}

export function AudioCard() {
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const detail = useSong(audio?.songId ?? null);
  if (!audio) return null;
  const mode = (modeOptions.some((m) => m.value === audio.mode) ? audio.mode : "cover") as Mode;
  const artSeed = detail.data?.song.artSeed ?? audio.songId;
  const setRange = (patch: Partial<{ rangeStart: number; rangeEnd: number }>) => set({ audio: { ...audio, ...patch } });
  return (
    <section className="flex flex-col gap-3 overflow-hidden rounded-2xl bg-background-fog-thin p-4 text-sm animate-fade-in">
      <div className="flex items-center gap-3">
        <img src={songArtUrl(artSeed)} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{audio.title}</p>
          <p className="text-xs text-foreground-tertiary tabular-nums">
            {formatDuration(mode === "replace" ? audio.rangeStart : 0)} / {formatDuration(audio.duration)}
          </p>
        </div>
        <Button variant="tertiary" size="icon-sm" aria-label="Remove audio" onClick={() => set({ audio: null })}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-foreground-tertiary">What to do with it</span>
        <Select ariaLabel="Audio mode" size="sm" variant="standard" value={mode} onChange={(v) => set({ audio: { ...audio, mode: v } })} options={modeOptions} />
      </div>
      {mode === "replace" && (
        <div className="flex gap-2">
          <TimeInput label="From (seconds)" value={audio.rangeStart} max={audio.duration} onChange={(v) => setRange({ rangeStart: Math.min(v, audio.rangeEnd) })} />
          <TimeInput label="To (seconds)" value={audio.rangeEnd} max={audio.duration} onChange={(v) => setRange({ rangeEnd: Math.min(audio.duration, Math.max(v, audio.rangeStart)) })} />
        </div>
      )}
      {mode === "extend" && <p className="text-xs text-foreground-tertiary">Continues from {formatDuration(audio.duration)} using the extend length in Settings.</p>}
      {mode === "remaster" && <p className="text-xs text-foreground-tertiary">Keeps the same song and re-renders it with the source as a timbre reference.</p>}
    </section>
  );
}
