import type { ReactNode } from "react";
import { ChevronDown, Dices } from "lucide-react";
import { flashHearsInfluence, maxClips, seedMax, type VocalGender } from "@runo/shared";
import { SlideTabs } from "@/components/ui/slide-tabs";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { useSettings } from "@/features/setup/use-setup";
import { useYue2Status } from "@/features/engine/use-engine";
import { IconButton, Knob, LineSlider } from "../controls";
import { useStudio } from "../studio-store";
import { MakeLoras } from "./loras";
import { blankDraft, useMake, type Draft, type Follow, type MakeKind } from "./make-store";
import { matches, projectFit } from "./request";
import { useSourceSong } from "./source-card";

type Props = { kind: MakeKind; draft: Draft };

export function useHears() {
  const settings = useSettings().data;
  const installed = useYue2Status().data?.installed;
  return settings?.flash.audioInfluence !== false && !!(installed?.tokenizer || installed?.tokenizerWannabe || installed?.tokenizerFlash);
}

function Line({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <span className="flex min-w-0 flex-col">
        <span className="text-[13px]">{label}</span>
        {hint && <span className="text-xs text-foreground-tertiary">{hint}</span>}
      </span>
      {children}
    </div>
  );
}

const voices: { value: VocalGender; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
];

const follows: { value: Follow; label: string; hint: string }[] = [
  { value: "score", label: "Keep it", hint: "Follows the original melody and chords, at its tempo and key unless you match the project." },
  { value: "remix", label: "Remix", hint: "Knows the original song and writes a new arrangement of it." },
  { value: "free", label: "Loose", hint: "Only listens to the original and makes its own version." },
];

function Picks<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 rounded-lg bg-background-glass-thin p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cn("h-7 min-w-8 rounded-md px-2 text-xs font-medium", value === o.value ? "bg-foreground-primary text-ink-50" : "text-foreground-secondary hover:text-foreground-primary")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function FollowPick({ draft }: { draft: Draft }) {
  const change = useMake((s) => s.change);
  return (
    <section className="flex flex-col gap-2">
      <SlideTabs ariaLabel="How close the cover stays" value={draft.follow} onChange={(follow) => change("cover", { follow })} options={follows} />
      <p className="px-1 text-xs text-foreground-tertiary">{follows.find((f) => f.value === draft.follow)?.hint}</p>
    </section>
  );
}

const shortestSong = 30;
const lengthText = (v: number) => (v === 0 ? "Auto" : formatDuration(v));

export function MainOptions({ kind, draft }: Props) {
  const change = useMake((s) => s.change);
  const doc = useStudio((s) => s.doc);
  const usual = useSettings().data?.clipsPerCreate ?? 2;
  const set = (patch: Partial<Draft>) => change(kind, patch);
  const fit = projectFit(doc);
  const clips = draft.clips || usual;
  const { song } = useSourceSong();
  const original = kind === "cover" ? Math.round(song?.duration ?? 0) : 0;
  const counts = [1, 2, 4, maxClips];
  return (
    <section className="flex flex-col gap-1.5 rounded-xl bg-background-tertiary px-3 py-2">
      <Line label="Instrumental">
        <Switch checked={draft.instrumental} onChange={(instrumental) => set({ instrumental })} label="Instrumental" />
      </Line>
      {!draft.instrumental && (
        <Line label="Singer">
          <Picks label="Singer" value={draft.gender} options={voices} onChange={(gender) => set({ gender })} />
        </Line>
      )}
      <Line label="Match the project" hint={[`${fit.bpm} bpm`, fit.keyscale].filter(Boolean).join(", ")}>
        <Switch checked={matches(kind, draft, doc)} onChange={(match) => set({ match })} label="Match the project's tempo and key" />
      </Line>
      <Line label="Length">
        <span className="flex w-40 items-center gap-2.5">
          <LineSlider label="Length" min={0} max={600} step={10} reset={0} value={draft.duration} onChange={(v) => set({ duration: v > 0 ? Math.max(shortestSong, v) : 0 })} format={lengthText} />
          <span className="w-9 shrink-0 text-right font-mono text-xs text-foreground-secondary">{lengthText(draft.duration)}</span>
        </span>
      </Line>
      {original >= shortestSong && original <= 600 && original !== draft.duration && (
        <button type="button" onClick={() => set({ duration: original })} className="-mt-1.5 self-end pb-1 text-xs font-medium text-accent-brand hover:underline">
          Same as the original, {formatDuration(original)}
        </button>
      )}
      <Line label="Versions">
        <Picks label="Versions" value={clips} options={(counts.includes(clips) ? counts : [...counts, clips].sort((a, b) => a - b)).map((value) => ({ value, label: String(value) }))} onChange={(v) => set({ clips: v })} />
      </Line>
    </section>
  );
}

const percent = (v: number) => `${Math.round(v)}%`;
const moreKeys = ["close", "singer", "melodyOnly", "hears", "weird", "push", "exclude", "keepStyle", "seed", "lora", "ditLora"] as const;

export function MoreOptions({ kind, draft }: Props) {
  const more = useMake((s) => s.more);
  const change = useMake((s) => s.change);
  const hears = useHears();
  const cover = kind === "cover";
  const remix = cover && draft.follow === "remix";
  const set = (patch: Partial<Draft>) => change(kind, patch);
  const changed = moreKeys.some((k) => draft[k] !== blankDraft[k]);
  const reset = () => set(Object.fromEntries(moreKeys.map((k) => [k, blankDraft[k]])));
  const knob = { min: 0, max: 100, step: 1, size: 48, format: percent };
  return (
    <section className="flex flex-col rounded-xl bg-background-tertiary">
      <button type="button" aria-expanded={more} onClick={() => useMake.setState({ more: !more })} className="flex h-10 items-center gap-2 px-3 text-left text-[13px] font-semibold outline-none focus-visible:underline">
        <ChevronDown size={15} className={cn("transition-transform", !more && "-rotate-90")} />
        More options
        {changed && !more && <span aria-label="Changed" className="size-1.5 rounded-full bg-accent-brand" />}
      </button>
      {more && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          <div className="flex justify-around">
            <Knob {...knob} label="Weirdness" reset={50} center={50} value={draft.weird} onChange={(weird) => set({ weird })} />
            <Knob {...knob} label="Style" reset={50} center={50} value={draft.push} onChange={(push) => set({ push })} />
            {remix && <Knob {...knob} label="Closeness" reset={50} value={draft.close} onChange={(close) => set({ close })} />}
            {cover && hears && <Knob {...knob} label="Audio" reset={flashHearsInfluence} value={draft.hears} onChange={(v) => set({ hears: v })} />}
          </div>
          <p className="text-xs text-foreground-tertiary">
            Weirdness takes more chances, Style leans harder on your style text.
            {remix && " Closeness sticks to the original melody."}
            {cover && hears && " Audio borrows more of the original's sound."}
          </p>
          {remix && hears && !draft.instrumental && (
            <Line label="Keep the singer" hint="Tries to carry the same voice over">
              <Switch checked={draft.singer} onChange={(singer) => set({ singer })} label="Keep the singer" />
            </Line>
          )}
          {cover && draft.follow !== "free" && (
            <Line label="Melody only" hint="Lets it pick new chords">
              <Switch checked={draft.melodyOnly} onChange={(melodyOnly) => set({ melodyOnly })} label="Melody only" />
            </Line>
          )}
          <Line label="Use my style word for word">
            <Switch checked={draft.keepStyle} onChange={(keepStyle) => set({ keepStyle })} label="Use my style word for word" />
          </Line>
          <input aria-label="Keep out" value={draft.exclude} maxLength={500} onChange={(e) => set({ exclude: e.target.value })} placeholder="Keep out, like heavy reverb or trap drums" className="h-9 rounded-lg bg-background-glass-thin px-3 text-[13px] outline-none select-text placeholder:text-foreground-inactive max-md:text-base" />
          <Line label="Seed">
            <span className="flex items-center gap-1">
              <input aria-label="Seed" inputMode="numeric" value={draft.seed < 0 ? "" : draft.seed} placeholder="Random" onChange={(e) => set({ seed: e.target.value.replace(/\D/g, "") ? Math.min(seedMax, Number(e.target.value.replace(/\D/g, ""))) : -1 })} className="h-8 w-28 rounded-lg bg-background-glass-thin px-2 text-right font-mono text-xs outline-none select-text placeholder:font-sans" />
              <IconButton label="Roll a seed" onClick={() => set({ seed: Math.floor(Math.random() * seedMax) })}>
                <Dices size={15} />
              </IconButton>
            </span>
          </Line>
          <MakeLoras kind={kind} draft={draft} />
          {changed && (
            <button type="button" onClick={reset} className="self-start text-xs text-foreground-tertiary hover:text-foreground-primary">
              Put these back to normal
            </button>
          )}
        </div>
      )}
    </section>
  );
}
