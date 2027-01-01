import { useMemo } from "react";
import { AudioLines, X } from "lucide-react";
import type { StudioMatchTune, StudioTrack } from "@runo/shared";
import { LineSlider } from "../controls";
import { showLane } from "../keyframes";
import { openMatch, recordingsOf, setStrength, stopMatch, strengthOf, useMatch } from "../match-effects";
import { mayEdit, useStudio } from "../studio-store";
import { TypeIn } from "../type-in";

const percent = (v: number) => `${Math.round(v * 100)}%`;

function Tuning({ tune, on }: { tune: StudioMatchTune; on: boolean }) {
  if (tune.use !== "tune") return <span className="text-xs text-foreground-tertiary">{tune.use === "loose" ? "The other vocal is not auto-tuned, so the pitch stays as it is." : "This track is already as in tune as the other vocal."}</span>;
  if (!on) return null;
  return (
    <button type="button" title="Change it in the Pitch panel" onClick={() => useStudio.getState().set({ bottom: "tune" })} className="flex justify-between text-[13px] outline-none hover:underline focus-visible:underline">
      <span>Auto-tune</span>
      <span className="text-foreground-secondary">{percent(tune.amount)}</span>
    </button>
  );
}

export function MatchStrip({ track }: { track: StudioTrack }) {
  const matched = useMatch((s) => s.matched[track.id]);
  const running = useMatch((s) => s.running[track.id]);
  const strength = useMemo(() => strengthOf(track, matched), [track, matched]);
  const change = (value: number) => matched && setStrength(track, matched, value);
  const lane = matched?.points[0]?.lane;
  const sounds = new Set(matched?.result.parts.map((p) => p.sound)).size;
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
          {lane && (
            <button type="button" onClick={() => showLane(track.id, lane)} className="self-start text-left text-xs text-foreground-tertiary underline-offset-2 outline-none hover:text-foreground-primary hover:underline focus-visible:underline">
              {sounds} different sounds over the song. Show the keyframes
            </button>
          )}
        </div>
      )}
      {matched?.result.tune && !running && <Tuning tune={matched.result.tune} on={track.tune.on} />}
      {running ? (
        <div role="progressbar" aria-label="Matching the vocal" aria-valuenow={Math.round(running.progress * 100)} aria-valuemin={0} aria-valuemax={100} className="relative flex h-8 w-full items-center gap-2 overflow-hidden rounded-lg bg-background-tertiary pr-1 pl-3 text-xs">
          <span className="absolute inset-y-0 left-0 bg-accent-brand/25 transition-[width] duration-300" style={{ width: percent(running.progress) }} />
          <span title={running.doing} className="relative min-w-0 flex-1 truncate font-medium">
            {running.doing}
          </span>
          <span className="relative tabular-nums text-foreground-secondary">{percent(running.progress)}</span>
          <button type="button" aria-label="Stop matching" title="Stop" onClick={() => stopMatch(track.id)} className="relative flex size-6 shrink-0 items-center justify-center rounded-md text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary">
            <X size={14} />
          </button>
        </div>
      ) : (
        <button type="button" disabled={recordingsOf(track).length === 0} onClick={() => mayEdit() && openMatch(track.id)} className="flex h-8 w-full items-center justify-center gap-2 rounded-lg bg-background-tertiary text-[13px] font-semibold hover:bg-background-quaternary disabled:opacity-40">
          <AudioLines size={14} /> Match a Vocal
        </button>
      )}
    </div>
  );
}
