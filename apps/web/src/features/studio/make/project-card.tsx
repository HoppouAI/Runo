import type { ReactNode } from "react";
import { flashHearsInfluence, maxClips } from "@runo/shared";
import { SlideTabs } from "@/components/ui/slide-tabs";
import { Switch } from "@/components/ui/switch";
import { ChoiceRow, Row } from "@/features/create/option-rows";
import { useForm } from "@/features/create/form-scope";
import { useYue2Status } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { formatDuration } from "@/lib/format";
import { useStudio } from "../studio-store";
import { useMake, type MakeKind } from "./make-store";
import { matches, projectFit } from "./request";
import { useSourceSong } from "./source-card";

type Follow = "score" | "remix" | "free";

const follows: { value: Follow; label: string; hint: string }[] = [
  { value: "score", label: "Keep it", hint: "Follows the original melody and chords in your new style." },
  { value: "remix", label: "Remix", hint: "Knows the original song and writes a new arrangement of it." },
  { value: "free", label: "Loose", hint: "Only listens to the original and makes its own version." },
];

function useHears() {
  const settings = useSettings().data;
  const installed = useYue2Status().data?.installed;
  return settings?.flash.audioInfluence !== false && !!(installed?.tokenizer || installed?.tokenizerWannabe || installed?.tokenizerFlash);
}

export function FollowPick() {
  const hears = useHears();
  const remix = useForm((s) => s.flashRemix);
  const skip = useForm((s) => s.flashSkipScore);
  const influence = useForm((s) => s.flashInfluence);
  const set = useForm((s) => s.set);
  const notes = !!useSourceSong().source?.notes;
  const value: Follow = remix ? "remix" : skip && hears ? "free" : "score";
  const pick = (v: Follow) => set({ flashRemix: v === "remix", flashSkipScore: v === "free", ...(notes ? { flashInfluence: v === "free" ? influence || flashHearsInfluence : value === "free" ? 0 : influence } : {}) });
  return (
    <section className="flex flex-col gap-2">
      <SlideTabs ariaLabel="How close the cover stays" value={value} onChange={pick} options={hears ? follows : follows.slice(0, 2)} />
      <p className="px-1 text-xs text-foreground-tertiary">{follows.find((f) => f.value === value)?.hint}</p>
    </section>
  );
}

export const useClipCount = () => {
  const usual = useSettings().data?.clipsPerCreate ?? 2;
  return useForm((s) => s.clips) ?? usual;
};

export function useMatch(kind: MakeKind) {
  const chosen = useMake((s) => s.match[kind]);
  return useStudio((s) => matches(kind, chosen, s.doc));
}

const shortest = 30;
const longest = 600;

const Side = ({ children }: { children: ReactNode }) => <span className="flex min-w-0 flex-1 items-center justify-end gap-2.5 text-foreground-tertiary">{children}</span>;

export function ProjectCard({ kind }: { kind: MakeKind }) {
  const doc = useStudio((s) => s.doc);
  const match = useMatch(kind);
  const muteOld = useMake((s) => s.muteOld);
  const setMatch = useMake((s) => s.setMatch);
  const clips = useClipCount();
  const duration = useForm((s) => s.duration);
  const set = useForm((s) => s.set);
  const { source, song } = useSourceSong();
  const fit = projectFit(doc);
  const counts = [...new Set([1, 2, 4, maxClips, clips])].sort((a, b) => a - b);
  const original = kind === "cover" ? Math.round(song?.duration ?? 0) : 0;
  return (
    <section aria-label="In this project" className="flex flex-col gap-2 rounded-2xl bg-background-fog-thin p-3">
      <h3 className="px-1 pt-1 pb-2 text-sm">In This Project</h3>
      <Row label="Match Project" hint="Asks for the project's tempo and key. The result can be 1 or 2 bpm off, Results shows what it ended up with">
        <Side>
          <span className="truncate">{[`${fit.bpm} bpm`, fit.keyscale].filter(Boolean).join(", ")}</span>
          <Switch size="sm" checked={match} onChange={(on) => setMatch(kind, on)} label="Match the project's tempo and key" />
        </Side>
      </Row>
      {original >= shortest && original <= longest && (
        <Row label="Original Length" hint="Asks for a cover as long as the original. Off lets the model decide, or set your own length under More Options">
          <Side>
            {formatDuration(original)}
            <Switch size="sm" checked={duration === original} onChange={(on) => set({ duration: on ? original : 0 })} label="Same length as the original" />
          </Side>
        </Row>
      )}
      {kind === "cover" && source?.muteTrack && (
        <Row label="Mute Original" hint="Mutes the track you are covering as soon as the new one can be heard">
          <Side>
            <Switch size="sm" checked={muteOld} onChange={(on) => useMake.setState({ muteOld: on })} label="Mute the original track" />
          </Side>
        </Row>
      )}
      <ChoiceRow label="Versions" hint="Each version gets its own track. The first one plays and the others start muted" value={clips} options={counts.map((value) => ({ value, label: String(value) }))} onChange={(v) => set({ clips: v })} />
    </section>
  );
}
