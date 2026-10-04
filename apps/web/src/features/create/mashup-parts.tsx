import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, X } from "lucide-react";
import { mashupLength, mashupLimits, mashupLyrics } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { mashupPick, useCreateStore, type MashupPick } from "./create-store";
import { LibraryPicker } from "./library-picker";
import { RangeWaveform, TimePill } from "./range-waveform";
import { useSongPeaks } from "./use-audio-source";

const norm = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");

const autoLyrics = (parts: MashupPick[]) => {
  const text = mashupLyrics(parts);
  return text === "[Instrumental]" ? "" : text;
};

function PartWave({ part, onRange }: { part: MashupPick; onRange: (start: number, end: number) => void }) {
  const peaks = useSongPeaks(part.songId);
  if (!peaks.data) return <div className="mt-[15px] h-20 w-full rounded-xl border border-white/20 bg-background-secondary" />;
  return <RangeWaveform peaks={peaks.data.peaks} duration={part.duration} start={part.start} end={part.end} onRange={onRange} minLength={mashupLimits.min} />;
}

export function MashupParts() {
  const audio = useCreateStore((s) => s.audio);
  const lyrics = useCreateStore((s) => s.lyrics);
  const set = useCreateStore((s) => s.set);
  const [browse, setBrowse] = useState(false);
  const [open, setOpen] = useState(0);
  if (!audio) return null;
  const parts = audio.parts ?? [];
  const total = mashupLength(parts);
  const full = parts.length >= mashupLimits.parts;

  const commit = (next: MashupPick[]) => {
    const first = next[0];
    if (!first) return;
    const own = !lyrics.trim() || norm(lyrics) === norm(autoLyrics(parts));
    set({ audio: { ...audio, parts: next, songId: first.songId, title: first.title, duration: first.duration }, ...(own ? { lyrics: autoLyrics(next) } : {}) });
  };
  const edit = (i: number, patch: Partial<MashupPick>) => commit(parts.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const move = (i: number, by: number) => {
    const next = [...parts];
    const [part] = next.splice(i, 1);
    if (!part) return;
    next.splice(i + by, 0, part);
    commit(next);
    setOpen(i + by);
  };
  const remove = (i: number) => {
    commit(parts.filter((_, j) => j !== i));
    setOpen(-1);
  };

  return (
    <div className="flex flex-col gap-2">
      {parts.map((part, i) => {
        const expanded = open === i;
        return (
          <div key={`${part.songId}-${i}`} className="flex flex-col gap-2 rounded-xl bg-background-glass-thin px-2 py-2">
            <div className="flex items-center gap-2">
              <span className="w-4 shrink-0 text-center font-mono text-xs text-foreground-tertiary">{i + 1}</span>
              <img src={songArtUrl(part.artSeed)} alt="" className="size-8 shrink-0 rounded-lg object-cover" />
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? -1 : i)} className="flex min-w-0 flex-1 flex-col text-left">
                <span className="truncate text-sm">{part.title}</span>
                <span className="font-mono text-xs text-foreground-tertiary">
                  {formatDuration(part.start)} to {formatDuration(part.end)}
                </span>
              </button>
              <ChevronDown size={14} strokeWidth={1.75} className={cn("shrink-0 text-foreground-tertiary transition-transform", !expanded && "-rotate-90")} />
              <Button variant="tertiary" size="icon-xs" aria-label="Move part up" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={14} strokeWidth={1.75} />
              </Button>
              <Button variant="tertiary" size="icon-xs" aria-label="Move part down" disabled={i === parts.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={14} strokeWidth={1.75} />
              </Button>
              <Button variant="tertiary" size="icon-xs" aria-label="Remove part" disabled={parts.length < 2} onClick={() => remove(i)}>
                <X size={14} strokeWidth={1.75} />
              </Button>
            </div>
            {expanded && (
              <>
                <PartWave part={part} onRange={(start, end) => edit(i, { start, end })} />
                <div className="flex items-center gap-2 px-2">
                  <span className="text-foreground-tertiary">From</span>
                  <TimePill label="Part start" value={part.start} onCommit={(v) => edit(i, { start: Math.max(0, Math.min(v, part.end - mashupLimits.min)) })} />
                  <span className="text-foreground-tertiary">to</span>
                  <TimePill label="Part end" value={part.end} onCommit={(v) => edit(i, { end: Math.min(part.duration, Math.max(v, part.start + mashupLimits.min)) })} />
                </div>
              </>
            )}
          </div>
        );
      })}
      <div className="flex items-center gap-2 px-1">
        <Button variant="tertiary" size="sm" disabled={full} onClick={() => setBrowse(true)}>
          <Plus size={14} strokeWidth={1.75} />
          Add a part
        </Button>
        <span className={cn("ml-auto font-mono text-xs", total > mashupLimits.total ? "text-accent-error" : "text-foreground-tertiary")}>{formatDuration(total)} total</span>
      </div>
      <LibraryPicker
        open={browse}
        onOpenChange={setBrowse}
        title="Add a part to the mashup"
        description="Pick a song, then drag the handles to choose which part of it plays."
        onPick={(song) => {
          commit([...parts, mashupPick(song)]);
          setOpen(parts.length);
        }}
      />
    </div>
  );
}
