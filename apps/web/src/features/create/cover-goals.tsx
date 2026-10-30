import type { CoverGoal, Song } from "@runo/shared";
import { SlideTabs } from "@/components/ui/slide-tabs";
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
  if (!audio) return null;
  const goal = coverGoalOf(audio);

  const pick = (next: CoverGoal) => {
    const info = coverGoalFor(next);
    set({ audio: { ...audio, goal: next }, audioInfluence: info.audioInfluence, styleInfluence: info.styleInfluence, ...coverGoalPatch({ styles, lyrics }, next, source) });
  };

  return (
    <div className="flex flex-col gap-2">
      <SlideTabs ariaLabel="What changes in this cover" value={goal} onChange={pick} options={coverGoalInfo.map((g) => ({ value: g.value, label: <GoalLabel label={g.label} /> }))} />
      <p key={goal} className="animate-fade-in text-xs text-foreground-tertiary">
        {coverGoalFor(goal).hint}
      </p>
    </div>
  );
}
