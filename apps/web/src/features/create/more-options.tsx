import type { ReactNode } from "react";
import { Ban, RotateCcw, X } from "lucide-react";
import { bpmLimits, flashDehissLevels, flashHearsInfluence, guidanceRange, keyRoots, maxModeFactor, tierInfo, yue2CotInfo, yue2DualDefaults, yue2Steps, yue2WriterLabels, type CoverV3Order, type SamplePlacement, type VocalGender, type Yue2Cot } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { TickSlider } from "@/components/ui/tick-slider";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { LoraRows } from "@/features/loras/lora-rows";
import { useSettings } from "@/features/setup/use-setup";
import { useFlashStatus, useYue2Status } from "@/features/engine/use-engine";
import { useSongTempo } from "@/features/songs/use-songs";
import { useAudioMode } from "./audio-mode";
import { advancedDirty, optionsDirty, type OptionsView } from "./create-store";
import { EditableValue } from "./editable-value";
import { useForm, useFormEngine, useFormScope } from "./form-scope";
import { ChoiceRow, Row, SeedRow, SliderRow } from "./option-rows";
import { CoverSliderRows, CoverToggleRows, SourceRetentionRow } from "./cover-options";
import { ResizableCard } from "./resizable-card";

const genders: { value: VocalGender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

const sampleUses: { value: SamplePlacement; label: string }[] = [
  { value: "loop", label: "Chop" },
  { value: "intro", label: "As-is" },
];

const coverOrders: { value: CoverV3Order; label: string }[] = [
  { value: "after", label: "After" },
  { value: "before", label: "Before" },
];
const onOff = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" },
];
const hissChoices = flashDehissLevels.map((value) => ({ value, label: value === 0 ? "Off" : String(value) }));
const useScoreChoices = [
  { value: "on", label: "On" },
  { value: "remix", label: "Remix" },
  { value: "off", label: "Off" },
];
const clipOptions = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: n, label: String(n) }));
const cotOptions = (Object.keys(yue2CotInfo) as Yue2Cot[]).map((c) => ({ value: c, label: yue2CotInfo[c].short }));
const renderOptions = [
  { value: yue2Steps.fast, label: "Fast" },
  { value: yue2Steps.quality, label: "Quality" },
];

function weirdnessLabel(v: number) {
  if (v < 20) return "Very predictable";
  if (v < 40) return "Safe";
  if (v < 60) return "Expected results";
  if (v < 80) return "Experimental";
  return "Chaotic";
}

const guidanceSteps = (g: number) => Math.round((g - 1) * 10);
const guidanceValue = (v: number) => Math.round(10 + v) / 10;
const guidanceFormat = { text: (v: number) => guidanceValue(v).toFixed(1), parse: guidanceSteps };

function yue2GuidanceLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 10) return "Gentle";
  if (v < 20) return "Moderate";
  if (v < 30) return "Strong";
  return "Very strong";
}

function influenceLabel(v: number) {
  if (v < 20) return "Loose";
  if (v < 40) return "Light";
  if (v < 60) return "Moderate";
  if (v < 80) return "Strong";
  return "Strict";
}

function audioLabel(v: number) {
  if (v < 20) return "Reimagined";
  if (v < 40) return "Loose cover";
  if (v < 60) return "Balanced";
  if (v < 80) return "Faithful";
  return "Close to the original";
}

function remixLabel(v: number) {
  if (v === 0) return "Flash's own take";
  if (v < 35) return "Loose remix";
  if (v < 65) return "Balanced";
  if (v < 85) return "Close";
  return "Sticks to the melody";
}

function scoreLabel(v: number) {
  if (v >= 95) return "Original song";
  if (v >= 80) return "Faithful";
  if (v >= 60) return "Close";
  if (v >= 30) return "Hooks kept";
  return "Loosely inspired";
}

const minDuration = 30;
const maxDuration = 600;

function durationLabel(v: number) {
  return v === 0 ? "Auto" : formatDuration(v);
}

function parseClock(text: string) {
  const m = /^\s*(?:(\d+):)?(\d*(?:\.\d+)?)\s*$/.exec(text);
  if (!m || (!m[1] && !m[2])) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2] || 0);
}

const keyOptions = [
  { value: "", label: "Auto" },
  ...keyRoots.map((k) => ({ value: `${k} major`, label: `${k} major`, group: "Major" })),
  ...keyRoots.map((k) => ({ value: `${k} minor`, label: `${k} minor`, group: "Minor" })),
];

const timeOptions = [
  { value: "", label: "Auto" },
  { value: "2", label: "2/4" },
  { value: "3", label: "3/4" },
  { value: "4", label: "4/4" },
  { value: "6", label: "6/8" },
];

const bpmLabel = (v: number) => (v === 0 ? "Auto" : `${v} BPM`);
const fixBpm = (v: number) => (v > 0 && v < bpmLimits.min ? bpmLimits.min : v);

function BpmRow({ value, onChange, hint = "Tempo of the new song. Auto lets the composer pick one that fits the style" }: { value: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <Row label="BPM" hint={hint} onReset={value === 0 ? undefined : () => onChange(0)}>
      <TickSlider label="BPM" value={value} min={0} max={bpmLimits.max} step={1} ticks={12} onChange={(v) => onChange(fixBpm(v))} thresholdLabel={bpmLabel} />
      <EditableValue label="BPM" value={value} onCommit={(v) => onChange(fixBpm(v))} onClear={() => onChange(0)} text={value === 0 ? "Auto" : String(value)} suffix="" clamp={(v) => Math.min(bpmLimits.max, Math.max(0, Math.round(v)))} title="Double click to type a tempo, leave the box empty for Auto" />
    </Row>
  );
}

function CoverBpmRow({ value, onChange, songId, hint }: { value: number | null; onChange: (v: number | null) => void; songId: string | null; hint: string }) {
  const original = Math.min(bpmLimits.max, useSongTempo(songId).data?.bpm ?? 0);
  const shown = value ?? (original || 120);
  const pick = (v: number) => onChange(v > 0 && fixBpm(v) === original ? null : fixBpm(v));
  const name = (v: number) => (value === null && v === shown ? (original ? `Original, ${original} BPM` : "The original's tempo") : bpmLabel(v));
  return (
    <Row label="BPM" hint={hint} onReset={value === null ? undefined : () => onChange(null)}>
      <TickSlider label="BPM" value={shown} min={0} max={bpmLimits.max} step={1} ticks={12} onChange={pick} thresholdLabel={name} />
      <EditableValue label="BPM" value={shown} onCommit={pick} onClear={() => onChange(null)} text={value === 0 ? "Auto" : value === null && !original ? "Original" : String(shown)} suffix="" clamp={(v) => Math.min(bpmLimits.max, Math.max(0, Math.round(v)))} title="Double click to type a tempo, leave the box empty for the original's" />
    </Row>
  );
}

function KeyRow({ value, onChange, hint = "Musical key of the new song. Auto lets the composer pick" }: { value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Row label="Key" hint={hint} onReset={value === "" ? undefined : () => onChange("")}>
      <div className="-mr-2 flex flex-1 justify-end">
        <Select ariaLabel="Key" size="sm" value={value} onChange={onChange} options={keyOptions} />
      </div>
    </Row>
  );
}

function guidanceLabel(v: number) {
  if (v <= 1) return "Off, the model's own sound";
  if (v <= 1.5) return "Follows your styles a bit closer";
  if (v <= 2) return "Follows your styles harder, can get harsher";
  return "Strong, can start to sound overcooked";
}

function GuidanceRow({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const r = guidanceRange;
  const pick = (v: number) => (v <= 1 ? null : v);
  return (
    <Row label="Guidance" hint="Makes 8 step models follow your styles harder. They are trained to work without it, so a little goes a long way. All the way left is Off. Makes the render take longer. Quality and Studio models already get guidance from Style Influence" onReset={value === null ? undefined : () => onChange(null)}>
      <TickSlider label="Guidance" value={value ?? r.min} min={r.min} max={r.max} step={r.step} ticks={Math.round((r.max - r.min) / r.step) + 1} onChange={(v) => onChange(pick(v))} thresholdLabel={guidanceLabel} />
      <EditableValue label="Guidance" value={value ?? 1} onCommit={(v) => onChange(pick(v))} onClear={() => onChange(null)} text={value === null ? "Off" : String(value)} suffix="" clamp={(v) => Math.min(5, Math.max(1, Math.round(v * 100) / 100))} title="Double click to type an exact value, leave the box empty for Off" />
    </Row>
  );
}

function DurationRow({ value, onChange, hint }: { value: number; onChange: (v: number) => void; hint: string }) {
  return (
    <Row label="Duration" hint={hint} onReset={value === 0 ? undefined : () => onChange(0)}>
      <TickSlider label="Duration" value={value} min={0} max={maxDuration} step={10} ticks={11} onChange={(v) => onChange(v > 0 && v < minDuration ? minDuration : v)} thresholdLabel={durationLabel} />
      <EditableValue
        label="Duration"
        value={value}
        draft={value > 0 ? formatDuration(value) : ""}
        parse={parseClock}
        onCommit={(v) => onChange(v > 0 && v < minDuration ? minDuration : v)}
        onClear={() => onChange(0)}
        text={durationLabel(value)}
        suffix=""
        clamp={(v) => Math.min(maxDuration, Math.max(0, Math.round(v)))}
        title="Double click to type a length like 3:30, leave the box empty for Auto"
      />
    </Row>
  );
}

function ExcludeBox({ value, onChange, hint }: { value: string; onChange: (v: string) => void; hint: string }) {
  return (
    <label title={hint} className="flex min-h-13 cursor-text items-center gap-2.5 rounded-xl bg-background-primary px-4 text-xs text-foreground-primary">
      <Ban size={14} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
      <input value={value} maxLength={500} onChange={(e) => onChange(e.target.value)} placeholder="Exclude styles" aria-label="Exclude styles" className="h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-inactive" />
      {value && (
        <button type="button" aria-label="Clear exclude styles" title="Clear" onClick={() => onChange("")} className="grid size-5 shrink-0 place-items-center rounded-full text-foreground-tertiary transition-colors hover:text-foreground-primary">
          <X size={13} strokeWidth={2} />
        </button>
      )}
    </label>
  );
}

export function MoreOptionsCard() {
  const s = useForm((all) => all);
  const { hidden } = useFormScope();
  const settings = useSettings().data;
  const engine = useFormEngine();
  const audioMode = useAudioMode();
  const yue2 = engine === "yue2";
  const flash = engine === "flash";
  const yue2Status = useYue2Status();
  const flashStatus = useFlashStatus();
  const collapsed = s.collapsed.more;
  const dirty = optionsDirty(s);
  const showAudio = (audioMode === "cover" || audioMode === "cover-v2") && !yue2 && !flash;
  const coverV2 = audioMode === "cover-v2";
  const sampling = audioMode === "sample" && !yue2 && !flash;
  const sampleLoop = sampling && (s.audio?.placement ?? "loop") === "loop";
  const coverV3 = audioMode === "cover-v3";
  const composes = (!s.audio || audioMode === "sample") && !yue2 && !flash;
  const mashup = audioMode === "mashup" && !yue2 && !flash;
  const composerRemix = audioMode === "remix" && !yue2;
  const writerOn = yue2 && !!settings?.yue2.writer;
  const writing = writerOn && s.yue2Writer && (!s.yue2Abc.trim() || audioMode === "continue");
  const scoreSlider = writing && (audioMode === "cover" || audioMode === "mashup") && !s.yue2Abc.trim();
  const yue2Cover = yue2 && audioMode === "cover" && !writing && !!(yue2Status.data?.installed.tokenizer || yue2Status.data?.installed.tokenizerWannabe) && settings?.yue2.referenceClip !== false;
  const dual = yue2 && !!settings?.yue2.dualGuidance && !s.instrumental && audioMode !== "continue" && !(yue2Cover && s.audioInfluence > 0);
  const flashCover = flash && (audioMode === "cover" || audioMode === "mashup");
  const ownTempo = !hidden.includes("tempo");
  const flashCoverMeta = flash && audioMode === "cover" && ownTempo;
  const remixCover = flashCoverMeta && s.flashRemix;
  const flashHears = flash && audioMode === "cover" && settings?.flash.audioInfluence !== false && !!(yue2Status.data?.installed.tokenizer || yue2Status.data?.installed.tokenizerWannabe || yue2Status.data?.installed.tokenizerFlash);
  const flashOwnRender = !settings?.flash.yue2Render || (s.audio ? audioMode === "extend" || audioMode === "sample" || audioMode === "replace" : !!s.reference);
  const flashHiss = flash && flashOwnRender && !!flashStatus.data?.installed.hissy;
  const flashKeeps = flash && settings?.flash.audioInfluence !== false && (s.audio ? audioMode === "extend" || audioMode === "sample" : !!s.reference && !!settings?.flash.voicePick);
  const showDuration =((!s.audio || audioMode === "sample" || coverV3 || mashup || composerRemix) && !yue2) || flashCover;  const showPlanning = yue2 && !s.audio && !s.yue2Abc.trim() && !writing;
  const showMeta = !s.audio && !yue2 && ownTempo;
  const clips = s.clips ?? settings?.clipsPerCreate ?? 2;
  const cot = s.yue2Cot ?? settings?.yue2.cot ?? "full";
  const steps = s.yue2Steps ?? settings?.yue2.steps ?? yue2Steps.fast;
  const turbo = settings ? tierInfo[settings.modelTier] : null;
  const maxHint = turbo && `Renders the song at ${turbo.steps * maxModeFactor} steps instead of ${turbo.steps} for a little more detail, only adds a few seconds.${settings && settings.advanced.steps > 0 ? ` Off for now, your Diffusion steps override under Settings, ACE-Step is set to ${settings.advanced.steps}` : ""}`;
  const advanced = s.optionsView === "advanced";
  const simpleRetention = coverV2 && !yue2;
  const hiddenChanges = !advanced && (advancedDirty(s, simpleRetention) || (flashHears && s.flashInfluence !== flashHearsInfluence) || (flash && ((audioMode === "cover" && s.flashRemix) || audioMode === "mashup" || audioMode === "sample") && s.flashRemixInfluence !== 50) || (flashKeeps && s.keepInfluence !== 0));
  const sourceRows = showAudio || coverV3 || sampling;
  const songGuidance = !s.audio && !yue2 && !flash && !!turbo?.turbo;
  const flashScore = s.flashScore ?? settings?.flash.score ?? true;
  const weirdHint = yue2 ? "How freely YuE2 performs the score. Middle is the model's own setting" : flash ? "How freely Flash writes the music on top of its score. Middle is the model's own setting, higher takes more chances and can wander" : "How adventurous the composer gets with structure and lyrics";

  const feel = (
    <>
      <SliderRow label="Weirdness" hint={weirdHint} value={s.weirdness} onChange={(v) => s.set({ weirdness: v })} thresholdLabel={weirdnessLabel} />
      {dual && (
        <SliderRow
          label="Music Guidance"
          hint="How hard YuE2 pulls toward your style while it composes. 1.0 is off, 2.4 is the default. Higher follows the genre and sound harder but can get harsh"
          value={guidanceSteps(s.yue2MusicGuidance)}
          onChange={(v) => s.set({ yue2MusicGuidance: guidanceValue(v) })}
          thresholdLabel={yue2GuidanceLabel}
          defaultValue={guidanceSteps(yue2DualDefaults.music)}
          max={40}
          ticks={9}
          format={guidanceFormat}
        />
      )}
      {dual && (
        <SliderRow
          label="Lyrics Guidance"
          hint="How hard YuE2 pulls toward singing your words. 1.0 is off, 1.6 is the default. Higher gives steadier, clearer pronunciation, too high can sound stiff"
          value={guidanceSteps(s.yue2LyricsGuidance)}
          onChange={(v) => s.set({ yue2LyricsGuidance: guidanceValue(v) })}
          thresholdLabel={yue2GuidanceLabel}
          defaultValue={guidanceSteps(yue2DualDefaults.lyrics)}
          max={40}
          ticks={9}
          format={guidanceFormat}
        />
      )}
      {!dual && <SliderRow label="Style Influence" hint={flash ? "How hard Flash leans on your style while it plans, writes the score and composes. Middle is off, the model's own setting. Higher names and plays more of what you asked for, lower lets it drift to its own taste. Away from the middle composing is a little slower" : yue2 ? "Above the middle turns on text guidance for YuE2, which follows the style prompt harder and takes about twice as long to compose" : coverV2 ? "How hard Cover V2 pushes the song toward your style. The top end can start dropping a few words" : "How strictly the sound follows your style prompt"} value={s.styleInfluence} onChange={(v) => s.set({ styleInfluence: v })} thresholdLabel={influenceLabel} />}
      {showAudio && !coverV2 && <SliderRow label="Audio Influence" hint="How much of the source recording survives the cover. Low keeps the song structure and reimagines everything else, high keeps the melody and arrangement and only changes the sound. Quality and Studio models follow the melody best" value={s.audioInfluence} onChange={(v) => s.set({ audioInfluence: v })} thresholdLabel={audioLabel} defaultValue={25} />}
      {coverV3 && s.audio && <SliderRow label="Audio Influence" hint="How long the model keeps listening to the original while it writes. All the way up it hears it the whole time and follows its flow closest. Lower it lets go partway through, so it only borrows the start of the idea and makes more of its own song" value={s.audio.influence ?? 100} onChange={(v) => s.audio && s.set({ audio: { ...s.audio, influence: v } })} thresholdLabel={audioLabel} defaultValue={100} />}
      {sampleLoop && <SliderRow label="Audio Influence" hint="How much of the looped sample survives in the new song. Low only borrows its groove and structure, high keeps it close to the original sound" value={s.audioInfluence} onChange={(v) => s.set({ audioInfluence: v })} thresholdLabel={audioLabel} defaultValue={60} />}
      {mashup && <SliderRow label="Audio Influence" hint="How close the mashup stays to the two songs. Low keeps their structure and reimagines the sound, high keeps both melodies and arrangements and mostly smooths the joins" value={s.audioInfluence} onChange={(v) => s.set({ audioInfluence: v })} thresholdLabel={audioLabel} defaultValue={25} />}
      {scoreSlider && <SliderRow label="Score Influence" hint="How closely the score writer follows the original: melody, chords, sections, tempo and key. From 95 up it keeps all of them and only changes the sound. Around 80 it keeps the form and stays near the key and tempo, reharmonizes and makes small melody edits. Lower frees the key, tempo and chords and reworks the melody more, and the bottom keeps just the hooks. The words never change" value={s.yue2ScoreInfluence} onChange={(v) => s.set({ yue2ScoreInfluence: v })} thresholdLabel={scoreLabel} defaultValue={100} />}
      {yue2Cover && <SliderRow label="Audio Influence" hint="How closely YuE2 follows a clip of the original it hears before it performs, usually its first chorus. 0 only follows the score, higher carries more of the source's singer, groove and mix into the cover. Pair it with Style Influence to push the new genre harder. Needs Keep arrangement and no BPM in the style" value={s.audioInfluence} onChange={(v) => s.set({ audioInfluence: v })} thresholdLabel={audioLabel} defaultValue={25} />}
    </>
  );
  const scoreFree = flash && audioMode === "cover" && s.flashSkipScore && !s.flashRemix && !s.yue2Abc.trim();
  const flashAudioHint = scoreFree
    ? "How hard Flash follows the original while it writes the cover. With the score off it hears the whole song, and this slider is what keeps the tune, tempo and key. At 42, the default, it simply hears it and writes something inspired by it, higher pushes it toward the original, and the top end follows it closely without copying it. Pair it with Style Influence to push your new style against it. Composing is slower above or below 42"
    : "How hard Flash leans on the sound of the original while it plans and performs the cover. It hears a clip of the source, usually 40 seconds from across the song, so it picks up the singer, instruments, groove and mix without a whole performance to copy. If this server has the Reference Slot v2 LoRA it is added for you, unless you pick another LoRA. 0 only follows the score. The low end borrows a little of the source and leaves room for a restyle, at 42, the default, Flash simply hears it, and above that it gets pushed toward it, harder the higher you go. Pair it with Style Influence to push your new style against it. Composing is slower above or below 42";
  const flashAudio = flashHears && <SliderRow label="Audio Influence" hint={flashAudioHint} value={s.flashInfluence} onChange={(v) => s.set({ flashInfluence: v })} thresholdLabel={audioLabel} defaultValue={flashHearsInfluence} />;
  const remixing = flash && ((audioMode === "cover" && s.flashRemix) || audioMode === "mashup" || audioMode === "sample") && !s.yue2Abc.trim();
  const remixHint =
    audioMode === "mashup"
      ? "How closely the mashup sticks to the two songs' melodies. Flash reads the combined score, the first song's verses with the second song's choruses, as a song it already wrote, then remixes it in your style with its own tempo, key and arrangement. 0 leaves it to Flash, higher pushes it toward the original melodies. Above 0 it is a little slower"
      : audioMode === "sample"
        ? "How closely the new song sticks to the sampled part's melody. Flash reads the slice's score as a song it already wrote, then builds a new song in your style around it. 0 leaves it to Flash, higher pushes the new score toward the sample. Above 0 writing the score is a little slower"
        : s.flashRemixNoScore
          ? "How closely a remix sticks to the original. With Write Score off Flash goes straight to the music, so this pushes the music itself toward the original's score. 0 leaves it to Flash. Above 0 composing is a little slower"
          : "How closely a remix sticks to the original melody. Flash reads the original's score as a song it already wrote, then writes a new one in your style with its own key and arrangement. 0 leaves it to Flash, so it keeps the hooks and reworks the rest. Higher pushes the new score toward the original's melody and rhythm, the top end stays close to it. Above 0 writing the score is a little slower";
  const remixScore = remixing && <SliderRow label="Score Influence" hint={remixHint} value={s.flashRemixInfluence} onChange={(v) => s.set({ flashRemixInfluence: v })} thresholdLabel={remixLabel} defaultValue={50} />;
  const keepAudio = flashKeeps &&<SliderRow label="Audio Influence" hint="How hard Flash leans on the sound of the part it keeps while it writes the new part. It hears a clip of it, the loudest stretch when the kept part is long. 0 leaves it off and Flash only goes by the audio it continues from. Around 40 it simply hears the clip, and above that it gets pushed toward it. Above 0 composing is slower" value={s.keepInfluence} onChange={(v) => s.set({ keepInfluence: v })} thresholdLabel={audioLabel} defaultValue={0} />;
  const duration = showDuration && <DurationRow value={s.duration} onChange={(v) => s.set({ duration: v })} hint={flashCover ? "How long the cover runs. Auto lets Flash plan the length itself from the score and your lyrics, usually close to the original. A set length is followed, shorter ends early and longer lets it keep going past the end of the score" : flash && audioMode === "sample" ? "How long the new song runs. Auto picks a length from the size of the slice" : flash ? "How long the song should be. Auto lets Flash plan the length itself from your style and lyrics" : composerRemix ? "How long the new version runs. Auto keeps the original's length, a set length makes the composer arrange the song to fit" : mashup ? "How long the mashup runs. Auto lands on the average length of the two songs, a set length takes longer or shorter sections from each song so it fits" : coverV3 ? "How long the new song runs. Auto gives each take its own length around the original, stretched or shortened to fit your lyrics with room for an intro, and the model arranges the song to fit, so no two come out the same. Set a length to lock it" : "How long the song should be. Auto lets the composer decide from the lyrics"} />;
  const max = !yue2 && !flash && turbo?.turbo && maxHint && <ChoiceRow label="Max Mode" hint={maxHint} value={s.maxMode ? "on" : "off"} options={onOff} onChange={(v) => s.set({ maxMode: v === "on" })} />;
  const streamHint = flash
    ? "Start listening while the rest is still being made, the first 20 seconds play once Flash has written about 30 seconds of music. New audio follows every 20 seconds of song and the finished song takes over when it is done. Off renders the whole song in one pass at the end"
    : "Start listening about 10 seconds in while the rest of the song is still being made. New audio arrives every 20 seconds or so, and the finished song takes over when it is done";
  const streaming = (yue2 || flash) && <ChoiceRow label="Streaming" hint={streamHint} value={s.yue2Stream ? "on" : "off"} options={onOff} onChange={(v) => s.set({ yue2Stream: v === "on" })} />;
  const excludeHint = flash
    ? "Styles to keep out of the song, like vocal reverb, layered vocals or trap drums. Flash steers away from them while it plans, writes the score and composes. It turns Style Influence on a little if it is at the middle"
    : "Styles the composer should steer away from, like autotune, trap drums or a sad mood. It shapes the melody, structure and arrangement the composer writes, the sound itself still follows your Styles";
  const exclude = (composes || flash) && <ExcludeBox value={s.excludeStyles} onChange={(v) => s.set({ excludeStyles: v })} hint={excludeHint} />;
  const writerName = settings ? yue2WriterLabels[settings.yue2.writerProvider] : "";
  const writer = writerOn && <ChoiceRow label="Score Writer" hint={`${writerName} writes the score before YuE2 sings it. It reads your style and lyrics, and for covers, mashups and continuations it also reads the transcribed score of the source songs and reworks it. Off lets YuE2 plan the score itself. A score you edited by hand is kept as it is`} value={s.yue2Writer ? "on" : "off"} options={onOff} onChange={(v) => s.set({ yue2Writer: v === "on" })} />;

  return (
    <ResizableCard
      title="More Options"
      collapsed={collapsed}
      onToggle={() => s.toggleCard("more")}
      actions={
        <>
          {!collapsed && <ViewToggle value={s.optionsView} onChange={s.setOptionsView} />}
          <Button variant="tertiary" size="icon-sm" aria-label="Reset All" disabled={!dirty} onClick={s.resetOptions}>
            <RotateCcw size={16} strokeWidth={1.75} />
          </Button>
        </>
      }
    >
      {!advanced ? (
        <div className="flex flex-col gap-2 px-3 pb-3">
          {exclude}
          {feel}
          {simpleRetention && <SourceRetentionRow />}
          {duration}
          {max}
          {streaming}
          {writer}
          {hiddenChanges && (
            <button type="button" onClick={() => s.setOptionsView("advanced")} className="px-1 pt-1 text-left text-xs text-foreground-tertiary hover:text-foreground-primary">
              Some advanced options are changed and still apply, show them
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4 px-3 pb-3">
          {exclude}
          <Group title="Sound">
            {feel}
            {remixScore}
            {flashAudio}
            {keepAudio}
            {songGuidance && <GuidanceRow value={s.guidance} onChange={(guidance) => s.set({ guidance })} />}
            {showAudio && <CoverSliderRows />}
          </Group>
          {sourceRows && (
            <Group title="Source audio">
              {showAudio && <CoverToggleRows />}
              {coverV3 && s.audio && <ChoiceRow label="New Song Goes" hint="Where the new song sits next to the original while the model listens. After writes it as if it follows the original. Before writes it as if it leads into the original, the same trick as Add Intro" value={s.audio.order ?? "after"} options={coverOrders} onChange={(v) => s.audio && s.set({ audio: { ...s.audio, order: v } })} />}
              {sampling && s.audio && <ChoiceRow label="Sample Use" hint="Chop loops the slice through the whole new song and flips it into your styles. As-is opens the new song with the slice untouched and writes the rest fresh" value={s.audio.placement ?? "loop"} options={sampleUses} onChange={(v) => s.audio && s.set({ audio: { ...s.audio, placement: v } })} />}
            </Group>
          )}
          <Group title="Song">
            {duration}
            {showMeta && <BpmRow value={s.bpm} onChange={(v) => s.set({ bpm: v })} />}
            {showMeta && <KeyRow value={s.keyscale} onChange={(v) => s.set({ keyscale: v })} />}
            {flashCoverMeta && <CoverBpmRow songId={s.audio?.songId ?? null} value={s.coverBpm} onChange={(v) => s.set({ coverBpm: v })} hint={remixCover || scoreFree ? "Tempo of the cover. It starts at the original's tempo. All the way left is Auto, which leaves it up to Flash" : "Tempo of the cover. It starts at the original's tempo. With another one the score is sped up or slowed down to match and the song gets shorter or longer. The score sets the tempo here, so Auto keeps the original's too"} />}
            {flashCoverMeta && <KeyRow value={s.keyscale} onChange={(v) => s.set({ keyscale: v })} hint={remixCover ? "Key of the remix. Auto leaves it up to Flash" : "Key of the cover. The melody and chords move to this key. A minor song stays minor, so picking C major for one gives you A minor. Auto keeps the original key"} />}
            {showMeta && <ChoiceRow label="Time Signature" hint="Beats per bar. Auto lets the composer pick" value={s.timesignature} options={timeOptions} onChange={(v) => s.set({ timesignature: s.timesignature === v ? "" : v })} />}
            <ChoiceRow label="Vocal Gender" hint="Adds male or female vocals to the style prompt" value={s.vocalGender} options={genders} onChange={(v) => s.set({ vocalGender: s.vocalGender === v ? "any" : v })} />
          </Group>
          <Group title="Render">
            {max}
            {streaming}
            {writer}
            {showPlanning && <ChoiceRow label="Planning" hint="What YuE2 writes down before it sings. Full score (melody and chords) is the most coherent, Melody plans just the vocal line, None goes straight to audio, fastest and loosest. Covers always plan from the transcribed melody" value={cot} options={cotOptions} onChange={(v) => s.set({ yue2Cot: v })} />}
            {flash && !s.audio && !s.yue2Abc.trim() && <ChoiceRow label="Score" hint="Flash writes a lead sheet (melody and chords in ABC) before the music, which is the recipe it scored best with. Off goes straight from the plan to the music, a little faster and looser. Covers always follow the source's score" value={flashScore ? "on" : "off"} options={onOff} onChange={(v) => s.set({ flashScore: v === "on" })} />}
            {flash && audioMode === "cover" && !hidden.includes("follow") && !s.yue2Abc.trim() && <ChoiceRow label="Use Score" hint={`On transcribes the original into a lead sheet and Flash follows it note for note, at the original's tempo and key unless you set BPM or Key above. Remix hands Flash the original's score and lyrics as a song it already wrote, then it writes a new plan and score in your style, so it picks its own arrangement and key, keeps the original's tempo unless you change BPM, and reworks the melody while keeping the hooks. Score Influence sets how close the remix stays.${flashHears ? " Off skips the transcription and Flash hears the whole original instead, then Audio Influence sets how closely it follows: low writes something inspired by it, high keeps the tune, tempo and key. Off is faster to start and keeps more of the song's feel" : ""}`} value={s.flashRemix ? "remix" : s.flashSkipScore && flashHears ? "off" : "on"} options={flashHears ? useScoreChoices : useScoreChoices.slice(0, 2)} onChange={(v) => s.set(v === "off" ? { flashSkipScore: true, flashRemix: false, audioInfluence: Math.max(s.audioInfluence, 75) } : { flashSkipScore: false, flashRemix: v === "remix" })} />}
            {remixing && <ChoiceRow label="Original Lyrics" hint="Whether Flash sees the original's words next to its score in the song it already wrote. Off gives it your lyrics there too, so with edited lyrics it sings yours instead of drifting back to the old ones. On shows it the old words on their notes, which can help it line new lines up with the melody but can pull the old words back in. Only matters when you changed the lyrics" value={s.flashRemixLyrics ? "on" : "off"} options={onOff} onChange={(v) => s.set({ flashRemixLyrics: v === "on" })} />}
            {remixing && audioMode === "mashup" && <ChoiceRow label="Write Score" hint="Off, Flash goes straight from its plan to the music, reading both songs' tunes off the combined score as it goes, so it is freer with them. On, it writes its own new score for the mashup first and then makes the music from it. Off starts sooner, but the new song has no sheet music" value={s.flashMashupScore ? "on" : "off"} options={onOff} onChange={(v) => s.set({ flashMashupScore: v === "on" })} />}
            {remixing && audioMode === "cover" && flashHears && <ChoiceRow label="Keep Singer (experimental)" hint="On also plays Flash the original's first verse and chorus as part of the song it already wrote, so the remix can carry the same singer into your new style. Some of the old band can come along with the voice. Leaves less room for very long songs. Only copy voices you have the okay to use" value={s.flashRemixSinger ? "on" : "off"} options={onOff} onChange={(v) => s.set({ flashRemixSinger: v === "on" })} />}
            {remixing && audioMode === "cover" && <ChoiceRow label="Write Score" hint="On, Flash writes its own new score for the remix first and then makes the music from it. Off skips that and Flash goes straight from its plan to the music, reading the tune off the original's score as it goes. Off starts much sooner and often keeps the original's tempo and key, but the new song has no sheet music" value={s.flashRemixNoScore ? "off" : "on"} options={onOff} onChange={(v) => s.set({ flashRemixNoScore: v === "off" })} />}
            {flash && audioMode === "cover" && !s.yue2Abc.trim() && !scoreFree && <ChoiceRow label="Melody Only" hint="Off follows the source's melody and chords. On hands Flash just the melody with the chord names left out, so the tune stays and the accompaniment gets more freedom to reharmonize" value={s.flashMelodyOnly ? "on" : "off"} options={onOff} onChange={(v) => s.set({ flashMelodyOnly: v === "on" })} />}
            {flashHiss && <ChoiceRow label="Hiss Filter" hint="Cleans the crunchy hiss off the high end of the finished song, the raspy vocals and crackly reverb tails. 1 is how it was trained, 1.5 is the top of its normal range and 2 is only for stubborn robotic sounds. Adds a few seconds per song" value={s.flashDehiss ?? settings?.flash.dehiss ?? 0} options={hissChoices} onChange={(v) => s.set({ flashDehiss: v })} />}
            {flash && <ChoiceRow label="Rewrite Style" hint="On lets Flash restate your style in its own words before it writes the song, which is how it normally works. Off hands it your style text word for word, so nothing gets added or reinterpreted and the detail you want has to be in what you wrote" value={s.flashKeepStyle ? "off" : "on"} options={onOff} onChange={(v) => s.set({ flashKeepStyle: v === "off" })} />}
            {yue2 && <ChoiceRow label="Render Quality" hint={`Fast renders in ${yue2Steps.fast} steps, good for auditioning. Quality is ${yue2Steps.quality}, the model's default. Composing takes the same time either way`} value={steps} options={renderOptions} onChange={(v) => s.set({ yue2Steps: v })} />}
            {!hidden.includes("clips") && <ChoiceRow label="Songs" hint="How many versions each Create makes. The default lives under Settings, General" value={clips} options={clipOptions} onChange={(v) => s.set({ clips: v })} />}
            <SeedRow value={s.seed} onChange={(v) => s.set({ seed: v })} />
          </Group>
          {!yue2 && (
            <Group title="LoRA">
              <LoraRows ditHeard={flashOwnRender} />
            </Group>
          )}
        </div>
      )}
    </ResizableCard>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="px-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">{title}</h3>
      {children}
    </section>
  );
}

const views: { value: OptionsView; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
];

function ViewToggle({ value, onChange }: { value: OptionsView; onChange: (v: OptionsView) => void }) {
  return (
    <div role="radiogroup" aria-label="Options view" className="flex gap-0.5 rounded-lg bg-background-primary p-0.5">
      {views.map((v) => (
        <button
          key={v.value}
          type="button"
          role="radio"
          aria-checked={value === v.value}
          onClick={() => onChange(v.value)}
          className={cn("rounded-md px-2 py-1 text-xs font-medium text-foreground-tertiary transition-colors hover:text-foreground-primary", value === v.value && "bg-background-fog-thick text-foreground-primary")}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}
