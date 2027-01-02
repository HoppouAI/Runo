import { useEffect, useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { player } from "../engine/player";
import { noteName } from "../model";
import { useTheirKeys } from "../people/live-notes";

const isBlack = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
const typed = "AWSEDFTGYHUJKOLP";

export function useHeldNotes(trackId: string) {
  const [held, setHeld] = useState<ReadonlySet<number>>(new Set());
  useEffect(
    () =>
      player.onNote((note) => {
        if (note.trackId !== trackId) return;
        setHeld((old) => {
          const next = new Set(old);
          if (note.on) next.add(note.pitch);
          else next.delete(note.pitch);
          return next;
        });
      }),
    [trackId],
  );
  const theirs = Object.values(useTheirKeys((s) => s.keys)).filter((k) => k.trackId === trackId);
  return theirs.length === 0 ? held : new Set([...held, ...theirs.flatMap((k) => k.pitches)]);
}

type Props = { trackId: string; from: number; count: number; typing: number | null; scale: Set<number> | null; color: string; range?: [number, number] };

export function PianoKeys({ trackId, from, count, typing, scale, color }: Props) {
  const held = useHeldNotes(trackId);
  const current = useRef<number | null>(null);
  const pitches = Array.from({ length: count }, (_, i) => from + i).filter((p) => p <= 127);
  const whites = pitches.filter((p) => !isBlack(p));
  const width = 100 / whites.length;

  const at = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset.pitch ?? NaN);
  const press = (pitch: number, e: PointerEvent) => {
    if (Number.isNaN(pitch) || pitch === current.current) return;
    if (current.current !== null) player.noteOff(trackId, current.current);
    current.current = pitch;
    const box = (e.target as HTMLElement).getBoundingClientRect();
    const velocity = Math.min(1, Math.max(0.35, 0.35 + ((e.clientY - box.top) / Math.max(1, box.height)) * 0.65));
    void player.noteOn(trackId, pitch, velocity).catch(say);
  };
  const release = () => {
    if (current.current !== null) player.noteOff(trackId, current.current);
    current.current = null;
  };

  const label = (pitch: number) => {
    const key = typing !== null ? typed[pitch - typing] : undefined;
    return key ?? (pitch % 12 === 0 ? noteName(pitch) : "");
  };

  return (
    <div
      className="relative h-full w-full touch-none select-none"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        press(at(e), e);
        window.addEventListener("pointerup", release, { once: true });
      }}
      onPointerMove={(e) => current.current !== null && press(at(e), e)}
    >
      {whites.map((pitch, i) => (
        <div
          key={pitch}
          data-pitch={pitch}
          className="absolute top-0 bottom-0 flex flex-col items-center justify-end gap-1 rounded-b-md border border-ink-50 bg-ink-900 pb-2 text-[11px] font-semibold text-ink-300"
          style={{ left: `${i * width}%`, width: `${width}%`, background: held.has(pitch) ? color : undefined }}
        >
          {scale?.has(pitch % 12) && <span className="pointer-events-none size-1.5 rounded-full" style={{ background: held.has(pitch) ? "#121114" : color }} />}
          <span className="pointer-events-none">{label(pitch)}</span>
        </div>
      ))}
      {pitches.filter(isBlack).map((pitch) => {
        const before = whites.filter((w) => w < pitch).length;
        return (
          <div
            key={pitch}
            data-pitch={pitch}
            className={cn("absolute top-0 z-1 flex h-[60%] flex-col items-center justify-end gap-1 rounded-b-md border border-ink-50 bg-ink-100 pb-1.5 text-[10px] font-semibold text-ink-700")}
            style={{ left: `${before * width - width * 0.31}%`, width: `${width * 0.62}%`, background: held.has(pitch) ? color : undefined }}
          >
            {scale?.has(pitch % 12) && <span className="pointer-events-none size-1.5 rounded-full" style={{ background: color }} />}
            <span className="pointer-events-none">{label(pitch)}</span>
          </div>
        );
      })}
    </div>
  );
}
