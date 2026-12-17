import { AudioWaveform, Boxes, Check, Ear, Minus, Zap } from "lucide-react";
import {
  flashDehissLevels,
  flashLmModelInfo,
  flashLmModels,
  flashLmPrecisions,
  flashLoopDepths,
  flashReferenceHides,
  flashReferenceLengths,
  flashReferencePartInfo,
  flashReferenceParts,
  flashSamplerInfo,
  flashSamplers,
  Settings,
  type FlashDehiss,
  type FlashLoopDepth,
  type FlashReferenceHide,
  type FlashReferenceSeconds,
} from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useFlashStatus, useYue2Status } from "@/features/engine/use-engine";
import { ResetButton } from "./reset-button";
import { SectionSplit, type SplitItem } from "./section-split";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

function Part({ on, name, note }: { on: boolean; name: string; note: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-background-glass-thin px-3 py-2.5">
      <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full", on ? "bg-accent-success/15 text-accent-success" : "bg-background-glass-thick text-foreground-inactive")}>{on ? <Check size={10} strokeWidth={3} /> : <Minus size={10} strokeWidth={3} />}</span>
      <span className="flex min-w-0 flex-col">
        <span className={cn("truncate text-xs font-medium", on ? "text-foreground-primary" : "text-foreground-secondary")}>{name}</span>
        <span className="truncate text-[11px] text-foreground-tertiary">{on ? note : "Not found"}</span>
      </span>
    </div>
  );
}

function FlashParts() {
  const flash = useFlashStatus();
  const yue2 = useYue2Status();
  const have = flash.data?.installed;
  if (!have) return null;
  return (
    <SettingsSection plain title="Installed parts" body="What Flash found in its models folder. Setup downloads all of them.">
      <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2 @3xl:grid-cols-3">
        <Part on={have.lm.length > 0} name="Language model" note={`${have.lm.join(" and ")} bit`} />
        <Part on={have.dit} name="Renderer" note="Turns the plan into sound" />
        <Part on={have.decoder} name="Decoder" note="Latents to audio" />
        <Part on={have.drafter} name="Drafter" note="Faster plans and scores" />
        <Part on={have.audiotok} name="Language model tokenizer" note="Hears songs for covers" />
        <Part on={!!yue2.data?.installed.tokenizerFlash} name="Flash audio tokenizer" note="Audio Influence fallback" />
        <Part on={have.encoder || have.translator} name="Audio encoder" note="Voice and sound from a song" />
        <Part on={!!yue2.data?.installed.transcriberRefined || !!yue2.data?.installed.transcriber} name="Melody transcriber" note="Scores for covers" />
        <Part on={!!have.hissy} name="Hiss filter" note="Cleans up the high end" />
        <Part on={!!yue2.data?.installed.lyricsAligner} name="Lyrics aligner" note="Times synced lyrics" />
      </div>
    </SettingsSection>
  );
}

export function FlashTab({ settings, update, pending }: TabProps) {
  const status = useFlashStatus().data;
  const yue2 = useYue2Status().data?.installed;
  const yue2Ready = !!yue2 && yue2.lm.length > 0 && yue2.vae;
  const f = settings.flash;
  const set = (patch: Partial<Settings["flash"]>) => update({ flash: { ...f, ...patch } });
  const installed = status?.installed;
  const trigger = flashLmModelInfo[f.model].trigger;

  const reset = () => {
    const d = Settings.parse({}).flash;
    update({ flash: { ...d, model: f.model, bits: f.bits } });
    toast.success("Reset Flash settings");
  };

  const model = (
    <SettingsSection title="Language model" body="The model that writes the plan, score and music. The renderer that turns it into sound stays the same whatever you pick here.">
      <SettingsRow title="Fine-tune" tag="Restarts Flash" body="Stock is the release. A fine-tune only changes what gets written. Flash songs made with one say so in their details.">
        <Select ariaLabel="Flash fine-tune" value={f.model} onChange={(model) => set({ model })} options={flashLmModels.map((m) => ({ value: m, label: flashLmModelInfo[m].label, description: (installed?.models[m] ?? []).length ? flashLmModelInfo[m].hint : "Not installed" }))} />
      </SettingsRow>
      {trigger && (
        <ToggleRow
          title="Trigger word"
          body={`This fine-tune was trained with "${trigger.trim()}" at the start of every style prompt. On adds it for every Flash song without showing it in the prompt. Off sends prompts as written, which still works and sounds different.`}
          label="Add the fine-tune's trigger word"
          checked={f.trigger}
          onChange={(v) => set({ trigger: v })}
        />
      )}
      <SettingsRow title="Precision" tag="Restarts Flash" body="16 bit is the release weights and needs about 12 GB with the rest of Flash, 8 bit about 10 GB, 4 bit about 9 GB and drifts a little.">
        <Select ariaLabel="Flash language model" value={f.bits} onChange={(bits) => set({ bits })} options={flashLmPrecisions.map((p) => ({ value: p, label: `${p} bit`, description: (installed?.models[f.model] ?? installed?.lm ?? []).includes(p) ? undefined : "Not installed" }))} />
      </SettingsRow>
      <SettingsRow title="Loops" tag="Restarts Flash" body="How many times the model runs its middle layers for every token. 2 is the default it ships with. 3 scored best on SongBench and is about a quarter slower to compose, 1 is fastest and scored best on production quality.">
        <Select ariaLabel="Flash loops" value={String(f.loops)} onChange={(v) => set({ loops: Number(v) as FlashLoopDepth })} options={flashLoopDepths.map((d) => ({ value: String(d), label: d === 2 ? "2, default" : String(d) }))} />
      </SettingsRow>
      <ToggleRow
        title="Drafter"
        tag="Restarts Flash"
        body="A small helper model that guesses the next few plan and score tokens, so those stages write about twice as fast. The music itself is the same with it off. Songs with Style Influence off the middle skip it."
        label="Use the Flash drafter"
        checked={f.drafter}
        disabled={!installed?.drafter}
        onChange={(drafter) => set({ drafter })}
      />
    </SettingsSection>
  );

  const writing = (
    <SettingsSection title="Writing and rendering" body="Defaults for every Flash song, More Options on the Create page can change both per song.">
      <ToggleRow title="Write a score first" body="Flash writes a lead sheet before the music by default, the recipe it scored best with. Off goes straight to the music." label="Flash writes a score first" checked={f.score} onChange={(score) => set({ score })} />
      <ToggleRow
        title="Render with YuE2"
        body="Flash still writes the plan, score and music, then YuE2's renderer and decoder turn that music into sound instead of Flash's own. Same song note for note, YuE2's sound, and it still streams while Flash writes. Flash's renderer stays out of memory. Extend, Replace Section and Start From Recording keep Flash's renderer. Needs YuE2 installed."
        label="Render Flash songs with YuE2"
        checked={f.yue2Render}
        disabled={!yue2Ready}
        onChange={(yue2Render) => set({ yue2Render })}
      />
      {!f.yue2Render && (
        <SettingsRow title="Sampler" body="How the renderer steps from noise to sound.">
          <Select ariaLabel="Flash sampler" value={f.sampler} onChange={(sampler) => set({ sampler })} options={flashSamplers.map((v) => ({ value: v, label: flashSamplerInfo[v].label, description: flashSamplerInfo[v].hint }))} />
        </SettingsRow>
      )}
      {!f.yue2Render && (
        <SettingsRow
          title="Hiss filter"
          body="Takes the crunchy hiss off the high end of finished Flash songs, the raspy vocals and crackly reverb tails. 1 is how it was trained, 1.5 is the top of its normal range and 2 is only for stubborn robotic sounds. Adds a few seconds per song. Hissyfilter by mcnameface, needs hissyfilter.gguf in the Flash models folder."
        >
          <Select
            ariaLabel="Flash hiss filter"
            value={String(f.dehiss)}
            disabled={!installed?.hissy}
            onChange={(v) => set({ dehiss: Number(v) as FlashDehiss })}
            options={flashDehissLevels.map((d) => ({ value: String(d), label: d === 0 ? "Off" : d === 1 ? "1, as trained" : String(d), description: installed?.hissy ? undefined : "Not installed" }))}
          />
        </SettingsRow>
      )}
    </SettingsSection>
  );

  const hearing = (
    <SettingsSection title="Hearing other songs" body="How covers, Extend and Audio Influence hear a source song.">
      <ToggleRow
        title="Language model tokenizer"
        body="Covers, Audio Influence and Extend hear the source song through a copy of Flash's language model trained to read audio, with the song's style and lyrics in front of it. Off uses the separate Flash audio tokenizer. Needs its two model files in the Flash models folder."
        label="Flash hears songs through its language model"
        checked={f.audiotok}
        disabled={!installed?.audiotok}
        onChange={(audiotok) => set({ audiotok })}
      />
      <ToggleRow
        title="Voice and sound from a song"
        body="Adds a Voice and sound from a song button to the Create page on Flash. Flash listens to about half a minute of the picked song and writes the new song on from it, so the singer and the sound carry over, then that part is cut off. Off hides the button for everyone. Needs the latent translator."
        label="Flash can borrow a voice and sound from a song"
        checked={f.voicePick}
        disabled={!installed?.translator}
        onChange={(voicePick) => set({ voicePick })}
      />
      <ToggleRow
        title="Audio Influence on covers"
        body="Flash covers hear the source recording next to its score, and the Audio Influence slider under More Options, Advanced sets how hard they lean on it. Off hides the slider for everyone and covers only follow the score, which also starts them a few seconds sooner."
        label="Flash covers hear the source"
        checked={f.audioInfluence}
        onChange={(audioInfluence) => set({ audioInfluence })}
      />
      {f.audioInfluence && (
        <SettingsRow title="Reference length" body="How much of the source Audio Influence plays to Flash. Short clips give the sound without a whole performance to copy, the full song follows the original closest and takes the longest to prepare and compose.">
          <Select ariaLabel="Flash reference length" value={String(f.referenceSeconds)} onChange={(v) => set({ referenceSeconds: Number(v) as FlashReferenceSeconds })} options={flashReferenceLengths.map((d) => ({ value: String(d), label: d === 0 ? "Full song" : d === 40 ? "40 seconds, default" : `${d} seconds` }))} />
        </SettingsRow>
      )}
      {f.audioInfluence && f.referenceSeconds === 0 && (
        <SettingsRow
          title="Hide the matching moment"
          body="With the full song as the reference, Flash can hear the exact moment it is writing. This keeps that stretch of the source out of earshot while the music is written, so the cover picks up the sound of the song without tracing it bar for bar. The number is how far each side of the moment is hidden."
        >
          <Select ariaLabel="Flash reference hide" value={String(f.referenceHide)} onChange={(v) => set({ referenceHide: Number(v) as FlashReferenceHide })} options={flashReferenceHides.map((d) => ({ value: String(d), label: d === 0 ? "Off, default" : `${d} seconds` }))} />
        </SettingsRow>
      )}
      {f.audioInfluence && f.referenceSeconds !== 0 && (
        <SettingsRow title="Reference part" body="Which part of the source the clip is cut from. The first chorus and first verse come from the song's transcribed sections, and fall back to a quarter of the way in when it has none.">
          <Select ariaLabel="Flash reference part" value={f.referencePart} onChange={(referencePart) => set({ referencePart })} options={flashReferenceParts.map((v) => ({ value: v, label: flashReferencePartInfo[v].label, description: flashReferencePartInfo[v].hint }))} />
        </SettingsRow>
      )}
      {f.audioInfluence && (
        <ToggleRow
          title="Keep the vocals in the reference"
          body="Off takes the vocals out of the clip first, so Flash only picks up the instruments, groove and mix. On plays it the clip as it is, singer included, which carries more of the original performance into the cover and skips the vocal removal step."
          label="Flash reference keeps its vocals"
          checked={f.referenceVocals}
          onChange={(referenceVocals) => set({ referenceVocals })}
        />
      )}
    </SettingsSection>
  );

  const items: SplitItem[] = [
    { id: "parts", label: "Installed parts", blurb: "What Flash found", icon: Boxes, panel: <FlashParts /> },
    { id: "model", label: "Language model", blurb: "Fine-tune, precision, loops", icon: Zap, panel: model },
    { id: "writing", label: "Writing and rendering", blurb: "Score, sampler, hiss filter", icon: AudioWaveform, panel: writing },
    { id: "hearing", label: "Hearing other songs", blurb: "Covers and Audio Influence", icon: Ear, panel: hearing },
  ];

  return (
    <div className="flex flex-col gap-8">
      <SectionSplit label="ACE Music Flash" items={items} />
      <ResetButton title="Reset Flash settings?" description="This puts every Flash setting on this page back to its default except the fine-tune and precision you picked." onReset={reset} disabled={pending} />
    </div>
  );
}
