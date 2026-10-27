import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { CoverGoal, Song } from "@runo/shared";
import { cn } from "@/lib/cn";
import { useSong } from "@/features/songs/use-songs";
import { useCreateStore, type AudioSelection } from "./create-store";

export type CoverGoalInfo = {
  value: CoverGoal;
  label: string;
  audioInfluence: number;
  styleInfluence: number;
  hint: string;
  placeholder: string;
};

export const coverGoalInfo: CoverGoalInfo[] = [
  {
    value: "restyle",
    label: "Restyle",
    audioInfluence: 40,
    styleInfluence: 60,
    hint: "Describe the whole new sound in Styles, singer included if you want a different one. The tune and the words stay.",
    placeholder: "vibrant delhi street ambience, tabla and dhol rhythms, acoustic guitar on the melody, indian flutes, an accented male indian vocal up front",
  },
  {
    value: "instruments",
    label: "New instruments",
    audioInfluence: 70,
    styleInfluence: 70,
    hint: "Describe the new instruments and production in Styles. Enhance keeps the original singer and only rewrites the arrangement around them.",
    placeholder: "trap, saturated 808 sub bass, stuttering hi hats, dark synth pads, sparse and heavy",
  },
  {
    value: "vocals",
    label: "New singer",
    audioInfluence: 80,
    styleInfluence: 60,
    hint: "Describe the new voice in Styles and press Enhance, it keeps the original arrangement around it. Add a Voice below the card for a specific timbre.",
    placeholder: "husky female vocal, half sung half spoken, close and intimate",
  },
  {
    value: "lyrics",
    label: "New lyrics",
    audioInfluence: 75,
    styleInfluence: 50,
    hint: "Rewrite the words in Lyrics, keeping the line count and rhythm close to the original so they land on the melody. Styles keeps the original sound.",
    placeholder: "dreamy synthpop, warm analog bass, breathy female vocals",
  },
];

export function coverGoalOf(audio: AudioSelection): CoverGoal {
  return audio?.goal ?? "restyle";
}

export function coverGoalFor(goal: CoverGoal) {
  return coverGoalInfo.find((g) => g.value === goal) ?? coverGoalInfo[0]!;
}

type Text = { styles: string; lyrics: string };

export function coverGoalPatch(current: Text, goal: CoverGoal, source: Song | undefined): Partial<Text> {
  if (!source) return {};
  const patch: Partial<Text> = {};
  const untouched = current.styles.trim() === source.caption.trim();
  if ((goal === "restyle" || goal === "instruments") && untouched) patch.styles = "";
  if ((goal === "vocals" || goal === "lyrics") && !current.styles.trim()) patch.styles = source.caption;
  if (goal === "lyrics" && !current.lyrics.trim() && !source.instrumental) patch.lyrics = source.lyrics;
  return patch;
}

function GoalLabel({ label }: { label: string }) {
  if (!label.startsWith("New ")) return label;
  return (
    <>
      <span className="@max-[22rem]:hidden">New </span>
      <span className="@max-[22rem]:capitalize">{label.slice(4)}</span>
    </>
  );
}

export function CoverGoalRow() {
  const audio = useCreateStore((s) => s.audio);
  const styles = useCreateStore((s) => s.styles);
  const lyrics = useCreateStore((s) => s.lyrics);
  const set = useCreateStore((s) => s.set);
  const source = useSong(audio?.songId ?? null).data?.song;
  const track = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  const goal = audio ? coverGoalOf(audio) : "restyle";

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const on = el.querySelector<HTMLElement>(`[data-goal="${goal}"]`);
      if (on) setBox({ left: on.offsetLeft, width: on.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [goal, audio !== null]);

  if (!audio) return null;

  const pick = (next: CoverGoal) => {
    const info = coverGoalFor(next);
    set({ audio: { ...audio, goal: next }, audioInfluence: info.audioInfluence, styleInfluence: info.styleInfluence, ...coverGoalPatch({ styles, lyrics }, next, source) });
  };

  const index = Math.max(0, coverGoalInfo.findIndex((g) => g.value === goal));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = coverGoalInfo[(index + step + coverGoalInfo.length) % coverGoalInfo.length]!;
    pick(next.value);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-goal="${next.value}"]`)?.focus();
  };

  return (
    <div className="flex flex-col gap-2">
      <div ref={track} role="radiogroup" aria-label="What changes in this cover" onKeyDown={onKey} className="@container relative isolate flex rounded-xl p-1 glass-border">
        {box && (
          <span
            aria-hidden
            className="absolute top-1 left-0 -z-10 h-8 rounded-lg bg-background-glass-thick transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.3,0.64,1)] motion-reduce:transition-none"
            style={{ width: box.width, transform: `translateX(${box.left}px)` }}
          />
        )}
        {coverGoalInfo.map((g) => {
          const on = goal === g.value;
          return (
            <button
              key={g.value}
              type="button"
              role="radio"
              data-goal={g.value}
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => pick(g.value)}
              className={cn("h-8 min-w-0 flex-auto truncate rounded-lg px-2 text-xs font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-1 focus-visible:ring-border-focus", on ? "text-foreground-primary" : "text-foreground-tertiary hover:text-foreground-primary")}
            >
              <GoalLabel label={g.label} />
            </button>
          );
        })}
      </div>
      <p key={goal} className="animate-fade-in text-xs text-foreground-tertiary">
        {coverGoalFor(goal).hint}
      </p>
    </div>
  );
}
