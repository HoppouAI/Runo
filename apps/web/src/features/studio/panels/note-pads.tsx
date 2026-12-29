import { useEffect, useRef, useState } from "react";
import { studioNoteNames, type StudioTrack } from "@runo/shared";
import { cn } from "@/lib/cn";
import { player } from "../engine/player";
import { useFrame } from "../frames";
import { clamp, noteName } from "../model";
import { editTune } from "./tune-dial";

const pads = [
  { n: 1, names: ["C♯", "D♭"], at: "col-start-2" },
  { n: 3, names: ["D♯", "E♭"], at: "col-start-4" },
  { n: 6, names: ["F♯", "G♭"], at: "col-start-8" },
  { n: 8, names: ["G♯", "A♭"], at: "col-start-10" },
  { n: 10, names: ["A♯", "B♭"], at: "col-start-12" },
];
const holdMs = 140;

function useSung(track: StudioTrack) {
  const [target, setTarget] = useState<number | null>(null);
  const needle = useRef<HTMLSpanElement>(null);
  const seen = useRef(0);
  const shown = useRef<number | null>(null);
  useEffect(() => {
    player.watch(track.id);
    return () => player.watch("");
  }, [track.id]);
  useFrame(() => {
    const sung = track.tune.on ? player.sung(track.id) : null;
    const now = performance.now();
    if (sung) seen.current = now;
    if (sung && needle.current) needle.current.style.left = `${50 + clamp(sung.note - sung.target, -1, 1) * 50}%`;
    const next = sung ? sung.target : now - seen.current < holdMs ? shown.current : null;
    if (next === shown.current) return;
    shown.current = next;
    setTarget(next);
  });
  return { target, needle };
}

export function NotePads({ track, notes, root }: { track: StudioTrack; notes: boolean[]; root: number }) {
  const { tune } = track;
  const { target, needle } = useSung(track);
  const locked = !tune.custom && tune.useProjectKey;
  const singing = target === null ? null : ((target % 12) + 12) % 12;
  const left = (n: number) => !!tune.custom && !!notes[n] && !!tune.bypass?.[n];
  const press = (n: number) => {
    if (!tune.custom) return editTune(track, { key: n });
    const state = left(n) ? "off" : notes[n] ? "left" : "on";
    const bypass = tune.bypass ?? Array.from({ length: 12 }, () => false);
    editTune(track, { custom: notes.map((on, i) => (i === n ? state !== "off" : on)), bypass: bypass.map((b, i) => (i === n ? state === "left" : b)) });
  };
  const look = (n: number) =>
    n === singing
      ? "border-accent-blue bg-accent-blue text-ink-50"
      : left(n)
        ? "border-dashed border-foreground-secondary text-foreground-secondary"
        : n === root && !tune.custom
          ? "border-foreground-primary bg-foreground-primary text-ink-50"
          : notes[n]
            ? "border-foreground-primary text-foreground-primary"
            : "border-border-primary text-foreground-tertiary";
  const about = (n: number) => `${studioNoteNames[n]}${left(n) ? ", left alone" : ""}`;
  return (
    <div className="flex w-60 flex-col gap-3">
      <div className="grid grid-cols-14 gap-x-0.5 gap-y-2" title={locked ? "These follow the project key" : tune.custom ? "Click a note to tune to it, click again to leave it alone, and once more to turn it off" : "Pick the key"}>
        {pads.map(({ n, names, at }) => (
          <button key={n} type="button" disabled={locked} aria-label={about(n)} aria-pressed={notes[n]} onClick={() => press(n)} className={cn("relative row-start-1 h-7.5 w-full rounded-md border text-[11px] leading-none font-semibold transition-colors duration-75", at, "col-span-2 mx-auto max-w-8", look(n))}>
            <span className="absolute top-0.5 left-1">{names[0]}</span>
            <span className="absolute right-1 bottom-0.5">{names[1]}</span>
          </button>
        ))}
        {[0, 2, 4, 5, 7, 9, 11].map((n) => (
          <button key={n} type="button" disabled={locked} aria-label={about(n)} aria-pressed={notes[n]} onClick={() => press(n)} className={cn("col-span-2 row-start-2 mx-auto h-7.5 w-full max-w-8 rounded-md border text-[13px] font-semibold transition-colors duration-75", look(n))}>
            {studioNoteNames[n]}
          </button>
        ))}
      </div>
      <div className="flex h-5 items-center gap-2 px-1 text-xs" title="The note you are pulled to, and how far off you sang">
        <span className={cn("w-9 font-semibold tabular-nums", target === null ? "text-foreground-inactive" : "text-accent-blue")}>{target === null ? "" : noteName(target)}</span>
        <span className="relative h-1 flex-1 rounded-full bg-background-glass-thick">
          <span className="absolute top-1/2 left-1/2 h-2.5 w-px -translate-y-1/2 bg-foreground-tertiary" />
          <span ref={needle} className={cn("absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-blue transition-opacity", target === null && "opacity-0")} />
        </span>
      </div>
    </div>
  );
}
