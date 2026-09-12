import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { autoMelody, coverPitchRange, coverTempoRange, melodyToPercent, scaledBpm, transposeKey, type CoverOptions } from "@opensuno/shared";
import { Switch } from "@/components/ui/switch";
import { TickSlider } from "@/components/ui/tick-slider";
import { useSong } from "@/features/songs/use-songs";
import { useCreateStore } from "./create-store";
import { Row } from "./option-rows";

function melodyLabel(v: number) {
  if (v === 0) return "Fresh start";
  if (v < 25) return "Hints of the tune";
  if (v < 50) return "Recognisable";
  if (v < 75) return "Close to the original";
  return "Almost the same take";
}

function pitchText(pitch: number) {
  return pitch === 0 ? "Original key" : `${pitch > 0 ? "+" : ""}${pitch} st`;
}

function tempoLabel(percent: number, sourceBpm: number) {
  const speed = percent === 100 ? "Original tempo" : percent < 100 ? `${percent}%, slower` : `${percent}%, faster`;
  return sourceBpm > 0 ? `${speed} (${scaledBpm(sourceBpm, percent)} bpm)` : speed;
}

function Stepper({ label, value, min, max, onChange, children }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; children: ReactNode }) {
  const button = "grid size-6 place-items-center rounded-lg bg-background-fog-thick text-foreground-primary transition-opacity disabled:opacity-30 hover:opacity-80";
  return (
    <div className="-mr-2 flex flex-1 items-center justify-end gap-2">
      {children}
      <button type="button" aria-label={`${label} down`} disabled={value <= min} onClick={() => onChange(value - 1)} className={button}>
        <Minus size={12} strokeWidth={2} />
      </button>
      <button type="button" aria-label={`${label} up`} disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>
        <Plus size={12} strokeWidth={2} />
      </button>
    </div>
  );
}

export function CoverOptionRows() {
  const s = useCreateStore();
  const source = useSong(s.audio?.songId ?? null).data?.song;
  const cover = s.cover;
  const patch = (p: Partial<CoverOptions>) => s.set({ cover: { ...cover, ...p } });
  const autoPercent = melodyToPercent(autoMelody(s.audioInfluence));
  const melody = cover.melody ?? autoPercent;
  const key = source?.keyscale ? transposeKey(source.keyscale, cover.pitch) : "";
  const bpm = source?.bpm ? scaledBpm(source.bpm, cover.tempo) : 0;
  return (
    <>
      <Row label="Melody Retention" hint="How much of the source tune and rhythm the cover starts from. Auto follows Audio Influence. Higher keeps the melody and timing almost note for note, lower lets the model rewrite the song around the source structure. Very high values can carry over the original sound too">
        <TickSlider label="Melody Retention" value={melody} onChange={(v) => patch({ melody: v })} thresholdLabel={melodyLabel} />
        <button type="button" onClick={() => patch({ melody: null })} title="Reset to Auto" className="min-w-10 flex-1 text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80">
          {cover.melody === null ? "Auto" : `${melody}%`}
        </button>
      </Row>
      <Row label="Key" hint="Shifts the source up or down in semitones before the cover, so a singer or instrument lands in a comfortable range. The engine is told the new key. Large shifts change the character of the source">
        <Stepper label="Key" value={cover.pitch} min={coverPitchRange.min} max={coverPitchRange.max} onChange={(v) => patch({ pitch: v })}>
          <button type="button" onClick={() => patch({ pitch: 0 })} title="Reset to the original key" className="text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80">
            {pitchText(cover.pitch)}
            {key && <span className="ml-1.5 text-foreground-tertiary">{key}</span>}
          </button>
        </Stepper>
      </Row>
      <Row label="Tempo" hint="Speeds the source up or slows it down before the cover. The song gets shorter or longer to match and the engine is told the new BPM. Stay within about 80% to 125% for natural results">
        <TickSlider label="Tempo" value={cover.tempo} min={coverTempoRange.min} max={coverTempoRange.max} step={5} ticks={7} onChange={(v) => patch({ tempo: v })} thresholdLabel={(v) => tempoLabel(v, source?.bpm ?? 0)} />
        <button type="button" onClick={() => patch({ tempo: 100 })} title="Reset to the original tempo" className="min-w-10 flex-1 text-right text-xs font-medium whitespace-nowrap text-foreground-primary select-none hover:opacity-80">
          {bpm > 0 ? `${bpm} bpm` : `${cover.tempo}%`}
        </button>
      </Row>
      <Row label="Fine Detail" hint="Feeds the source to the model without the usual tokenizer step. Keeps textures, transients and mix details that the tokenizer smooths out, so the cover stays closer to the recording. Remaster uses this too">
        <div className="flex flex-1 items-center justify-end gap-3">
          <span className="text-xs text-foreground-tertiary">{cover.detail ? "Keep the source texture" : "Standard"}</span>
          <Switch checked={cover.detail} onChange={(v) => patch({ detail: v })} label="Fine Detail" />
        </div>
      </Row>
    </>
  );
}
