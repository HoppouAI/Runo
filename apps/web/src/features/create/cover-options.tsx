import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { autoMelody, guidanceRange, coverPitchRange, coverV2AutoRetention, coverV2BoostRange, coverV2BlendPasses, coverV2BlendRange, coverV2BlendSafe, coverTempoRange, melodyToPercent, scaledBpm, transposeKey, type CoverOptions } from "@runo/shared";
import { Switch } from "@/components/ui/switch";
import { TickSlider } from "@/components/ui/tick-slider";
import { useSong } from "@/features/songs/use-songs";
import { useAudioMode } from "./audio-mode";
import { useCreateStore } from "./create-store";
import { EditableValue } from "./editable-value";
import { Row } from "./option-rows";

function melodyLabel(v: number, autoPercent: number) {
  if (v < 0) return `Auto, follows Audio Influence (${autoPercent}%)`;
  if (v === 0) return "Fresh start";
  if (v < 25) return "Hints of the take";
  if (v < 50) return "Recognisable take";
  if (v < 75) return "Close to the original take";
  return "Almost the same take";
}

function retentionLabel(v: number) {
  if (v < 0) return `Auto, keeps the melody (${coverV2AutoRetention}%)`;
  if (v < 30) return "Loose, the melody can drift";
  if (v < 65) return "Keeps the melody, restyles the sound";
  if (v < 85) return "Mostly the original sound";
  return "Barely changes the original";
}

function guidanceLabel(v: number) {
  if (v <= 1) return "Off, how Cover V2 always worked";
  if (v <= 1.5) return "A bit more of your styles, melody holds";
  if (v <= 2) return "More style, can bend the melody and timing";
  return "About the same as 2 on the HoppouAI models";
}

function boostLabel(v: number) {
  if (v <= 1) return "Off, style words and lyrics count the same";
  if (v <= 1.5) return "New instruments come in a little";
  if (v <= 2) return "A bit more of the new instruments";
  if (v <= 3) return "Your styles clearly come through";
  return "Untested, may start to hurt the vocals";
}

function blendLabel(v: number) {
  if (v <= 0) return "Off, plain Cover V2";
  if (v <= 15) return "A touch looser, a bit more of your instruments";
  if (v <= coverV2BlendSafe) return "More of your instruments, the melody should hold";
  if (v <= 40) return `${coverV2BlendPasses(v)} passes, further into your style, the melody should hold`;
  return `${coverV2BlendPasses(v)} passes, the most of your style, the groove can loosen a little`;
}

const melodyAuto = -10;

function pitchText(pitch: number) {
  return pitch === 0 ? "Original key" : `${pitch > 0 ? "+" : ""}${pitch} st`;
}

function tempoLabel(percent: number | null, sourceBpm: number) {
  if (percent === null) return "Auto, original tempo";
  const shown = Math.round(percent);
  const speed = shown === 100 ? "Original tempo" : percent < 100 ? `${shown}%, slower` : `${shown}%, faster`;
  return sourceBpm > 0 ? `${speed} (${scaledBpm(sourceBpm, percent)} bpm)` : speed;
}

const tempoStep = 5;
const tempoAuto = coverTempoRange.min - tempoStep * 2;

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

function useCoverOptions() {
  const s = useCreateStore();
  const source = useSong(s.audio?.songId ?? null).data?.song;
  const cover = s.cover;
  const patch = (p: Partial<CoverOptions>) => s.set({ cover: { ...cover, ...p } });
  return { cover, patch, source, audioInfluence: s.audioInfluence, v2: useAudioMode() === "cover-v2" };
}

export function SourceRetentionRow() {
  const { cover, patch, audioInfluence, v2 } = useCoverOptions();
  const autoPercent = melodyToPercent(autoMelody(audioInfluence));
  const onMelody = (v: number) => patch({ melody: v < 0 ? null : v });
  return (
    <Row label="Source Retention" hint={v2 ? "How much of the original stays locked in before the edit starts. Every value keeps the song's structure, Auto keeps the melody and vocal line while Style Influence restyles the sound. Lower lets the edit change more of the sound and melody, higher keeps more of the original sound and less of your style" : "How much of the original take the render starts from: tune, sound and words together. All the way left is Auto, which follows Audio Influence. Keep it low (10 to 20) for new lyrics or a new singer, the structure and tune already come through Audio Influence. High values hold the original words and voice in place"} onReset={cover.melody === null ? undefined : () => patch({ melody: null })}>
        <TickSlider label="Source Retention" value={cover.melody ?? melodyAuto} min={melodyAuto} ticks={12} onChange={onMelody} thresholdLabel={(v) => (v2 ? retentionLabel(v) : melodyLabel(v, autoPercent))} />
        <EditableValue
          label="Source Retention"
          value={cover.melody ?? 0}
          onCommit={(v) => patch({ melody: Math.min(100, v) })}
          onClear={() => patch({ melody: null })}
          text={cover.melody === null ? "Auto" : String(cover.melody)}
          suffix={cover.melody === null ? "" : "%"}
          clamp={(v) => Math.max(0, Math.round(v))}
          title="Double click to type an exact value, leave the box empty for Auto"
        />
    </Row>
  );
}

function CoverV2Rows() {
  const { cover, patch } = useCoverOptions();
  const g = guidanceRange;
  const b = coverV2BoostRange;
  const m = coverV2BlendRange;
  const ticks = (r: { min: number; max: number; step: number }) => Math.round((r.max - r.min) / r.step) + 1;
  const pick = (v: number) => (v <= 1 ? null : v);
  return (
    <>
      <Row label="Guidance" hint="Pushes Cover V2 harder toward your styles. 1.5 brings in a bit more of the new instruments while the melody holds, 2 and up can bend the melody and timing. All the way left is Off. Adds a little render time" onReset={cover.guidance === null ? undefined : () => patch({ guidance: null })}>
        <TickSlider label="Guidance" value={cover.guidance ?? g.min} min={g.min} max={g.max} step={g.step} ticks={ticks(g)} onChange={(v) => patch({ guidance: pick(v) })} thresholdLabel={guidanceLabel} />
        <EditableValue
          label="Guidance"
          value={cover.guidance ?? 1}
          onCommit={(v) => patch({ guidance: pick(v) })}
          onClear={() => patch({ guidance: null })}
          text={cover.guidance === null ? "Off" : String(cover.guidance)}
          clamp={(v) => Math.min(5, Math.max(1, Math.round(v * 100) / 100))}
          suffix=""
          title="Double click to type an exact value, leave the box empty for Off"
        />
      </Row>
      <Row label="Style Boost" hint="Makes Cover V2 listen to your style words more than to the lyrics, so the new instruments come through over the original's. 3 is the most tested, higher is untested. All the way left is Off. Works on top of Guidance and adds no render time" onReset={cover.styleBoost === null ? undefined : () => patch({ styleBoost: null })}>
        <TickSlider label="Style Boost" value={cover.styleBoost ?? b.min} min={b.min} max={b.max} step={b.step} ticks={ticks(b)} onChange={(v) => patch({ styleBoost: pick(v) })} thresholdLabel={boostLabel} />
        <EditableValue
          label="Style Boost"
          value={cover.styleBoost ?? 1}
          onCommit={(v) => patch({ styleBoost: pick(v) })}
          onClear={() => patch({ styleBoost: null })}
          text={cover.styleBoost === null ? "Off" : String(cover.styleBoost)}
          clamp={(v) => Math.min(10, Math.max(1, Math.round(v * 100) / 100))}
          suffix=""
          title="Double click to type an exact value, leave the box empty for Off"
        />
      </Row>
      <Row label="Cover Blend" hint="Moves Cover V2 toward normal Cover. Around 25% brings in more of your style's instruments while the melody holds, 15% is barely different. Past 25% it repeats that pass instead of going further, each repeat pulls more of your style in while the melody should hold. Pairs well with Sounds like. All the way left is Off. Each pass adds about 3 seconds of render time" onReset={cover.blend === null ? undefined : () => patch({ blend: null })}>
        <TickSlider label="Cover Blend" value={cover.blend ?? m.min} min={m.min} max={m.max} step={m.step} ticks={ticks(m)} onChange={(v) => patch({ blend: v <= 0 ? null : v })} thresholdLabel={blendLabel} />
        <EditableValue
          label="Cover Blend"
          value={cover.blend ?? 0}
          onCommit={(v) => patch({ blend: v <= 0 ? null : v })}
          onClear={() => patch({ blend: null })}
          text={cover.blend === null ? "Off" : String(cover.blend)}
          clamp={(v) => Math.min(100, Math.max(0, Math.round(v)))}
          suffix={cover.blend === null ? "" : "%"}
          title="Double click to type an exact value, leave the box empty for Off"
        />
      </Row>
    </>
  );
}

export function CoverSliderRows() {
  const { cover, patch, source, v2 } = useCoverOptions();
  const sourceBpm = source?.bpm ?? 0;
  const bpm = cover.tempo !== null && sourceBpm > 0 ? scaledBpm(sourceBpm, cover.tempo) : 0;
  const onTempo = (v: number) => patch({ tempo: v <= tempoAuto ? null : Math.max(coverTempoRange.min, v) });
  return (
    <>
      <SourceRetentionRow />
      {v2 && <CoverV2Rows />}
      <Row label="Tempo" hint="Speeds the source up or slows it down before the cover, 50% to 200%. All the way left is Auto, the original tempo. The song gets shorter or longer to match and the engine is told the new BPM. Stay within about 80% to 125% for natural results" onReset={cover.tempo === null ? undefined : () => patch({ tempo: null })}>
        <TickSlider label="Tempo" value={cover.tempo ?? tempoAuto} min={tempoAuto} max={coverTempoRange.max} step={tempoStep} ticks={9} onChange={onTempo} thresholdLabel={(v) => tempoLabel(v <= tempoAuto ? null : v, sourceBpm)} />
        <EditableValue
          label="Tempo"
          value={cover.tempo ?? 100}
          draft={sourceBpm > 0 ? String(bpm || sourceBpm) : String(Math.round(cover.tempo ?? 100))}
          onCommit={(v) => patch({ tempo: v })}
          onClear={() => patch({ tempo: null })}
          text={cover.tempo === null ? "Auto" : bpm > 0 ? `${bpm} bpm` : String(Math.round(cover.tempo))}
          suffix={cover.tempo === null ? "" : bpm > 0 ? "" : "%"}
          clamp={(v) => Math.min(coverTempoRange.max, Math.max(coverTempoRange.min, Math.round((sourceBpm > 0 ? (v / sourceBpm) * 100 : v) * 100) / 100))}
          title={sourceBpm > 0 ? "Double click to type an exact BPM, leave the box empty for Auto" : "Double click to type an exact percent, leave the box empty for Auto"}
          className="whitespace-nowrap"
        />
      </Row>
    </>
  );
}

export function CoverToggleRows() {
  const { cover, patch, source, v2 } = useCoverOptions();
  const key = source?.keyscale ? transposeKey(source.keyscale, cover.pitch) : "";
  return (
    <>
      <Row label="Key" hint="Shifts the source up or down in semitones before the cover, so a singer or instrument lands in a comfortable range. The engine is told the new key. Large shifts change the character of the source" onReset={cover.pitch === 0 ? undefined : () => patch({ pitch: 0 })}>
        <Stepper label="Key" value={cover.pitch} min={coverPitchRange.min} max={coverPitchRange.max} onChange={(v) => patch({ pitch: v })}>
          <button type="button" onClick={() => patch({ pitch: 0 })} title="Reset to the original key" className="text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80">
            {pitchText(cover.pitch)}
            {key && <span className="ml-1.5 text-foreground-tertiary">{key}</span>}
          </button>
        </Stepper>
      </Row>
      {!v2 && (
        <Row label="Fine Detail" hint="Feeds the source to the model without the usual tokenizer step, the Remaster path. Keeps textures, transients and mix details, so the cover stays close to the recording, including its singer. Turn it off when you want a new voice or new lyrics">
          <div className="flex flex-1 items-center justify-end gap-3">
            <span className="text-xs text-foreground-tertiary">{cover.detail ? "Keep the source texture" : "Standard"}</span>
            <Switch checked={cover.detail} onChange={(v) => patch({ detail: v })} label="Fine Detail" />
          </div>
        </Row>
      )}
    </>
  );
}
