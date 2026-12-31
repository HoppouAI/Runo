import { useMemo } from "react";
import { AudioLines } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { LineSlider } from "../controls";
import { openMatch, recordingsOf, setStrength, strengthOf, useMatch } from "../match-effects";
import { mayEdit } from "../studio-store";
import { TypeIn } from "../type-in";

const percent = (v: number) => `${Math.round(v * 100)}%`;

export function MatchStrip({ track }: { track: StudioTrack }) {
  const matched = useMatch((s) => s.matched[track.id]);
  const strength = useMemo(() => strengthOf(track, matched), [track, matched]);
  const change = (value: number) => matched && setStrength(track, matched, value);
  if (track.type !== "audio") return null;
  return (
    <div className="flex w-full flex-col gap-2 border-t border-border-primary pt-3">
      {matched && strength !== null && (
        <div className="flex flex-col gap-1.5" title="How far the matched effects go">
          <span className="flex justify-between text-[13px]">
            <span>Strength</span>
            <TypeIn label="Match strength" min={0} max={1} value={strength} onChange={change} format={percent} className="text-foreground-secondary" />
          </span>
          <LineSlider label="Match strength" min={0} max={1} step={0.01} reset={1} value={strength} onChange={change} format={percent} />
          {matched.result.emptyAbove > 0 && <span className="text-xs text-foreground-tertiary">This recording has nothing above {(matched.result.emptyAbove / 1000).toFixed(1)} kHz, so it can't get as bright as the other one.</span>}
        </div>
      )}
      <button type="button" disabled={recordingsOf(track).length === 0} onClick={() => mayEdit() && openMatch(track.id)} className="flex h-8 w-full items-center justify-center gap-2 rounded-lg bg-background-tertiary text-[13px] font-semibold hover:bg-background-quaternary disabled:opacity-40">
        <AudioLines size={14} /> Match a Vocal
      </button>
    </div>
  );
}
