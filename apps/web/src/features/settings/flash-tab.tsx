import { AudioWaveform, Ear, Zap } from "lucide-react";
import {
  flashDehissLevels,
  flashLmFile,
  flashLmModelInfo,
  flashLmModels,
  flashLmPrecisions,
  flashLoopDepths,
  flashReferenceHides,
  flashReferenceLengths,
  flashReferencePartInfo,
  flashReferenceParts,
  flashRenderHears,
  flashSamplerInfo,
  flashSamplers,
  pickReferenceLora,
  Settings,
  type FlashDehiss,
  type FlashLmPrecision,
  type FlashLoopDepth,
  type FlashReferenceHide,
  type FlashReferenceSeconds,
  type FlashRenderHears,
} from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { useFlashStatus, useYue2Status } from "@/features/engine/use-engine";
import { useLoras } from "@/features/loras/use-loras";
import { bestVram } from "@/features/setup/plans";
import { useHardware } from "@/features/setup/use-setup";
import { DownloadsSection } from "./downloads-section";
import { CardGrid, ModelCard } from "./model-card";
import { ResetButton } from "./reset-button";
import { SectionSplit, type SplitItem } from "./section-split";
import { Segmented, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { fileGb, useFileDownload } from "./use-file-download";

const bitLabels: Record<FlashLmPrecision, string> = { "16": "16 bit", "8": "8 bit", "4": "4 bit" };

export function FlashTab({ settings, update, pending }: TabProps) {
  const status = useFlashStatus().data;
  const yue2 = useYue2Status().data?.installed;
  const yue2Ready = !!yue2 && yue2.lm.length > 0 && yue2.vae;
  const vram = bestVram(useHardware().data);
  const smallCard = vram > 0 && vram <= 12;
  const f = settings.flash;
  const set = (patch: Partial<Settings["flash"]>) => update({ flash: { ...f, ...patch } });
  const installed = status?.installed;
  const files = useFileDownload();
  const referenceLora = pickReferenceLora(useLoras().data?.loras.map((l) => l.id) ?? []).replace(/\.safetensors$/, "");

  const reset = () => {
    const d = Settings.parse({}).flash;
    update({ flash: { ...d, model: f.model, bits: f.bits } });
    toast.success("Reset Flash settings");
  };

  const part = (title: string, blurb: string, on: boolean, paths: string[]) => (
    <ModelCard
      title={title}
      blurb={blurb}
      meta={fileGb(paths)}
      selected={false}
      installed={on}
      {...files.card(
        title,
        paths.map((path) => ({ path, label: title })),
      )}
    />
  );

  const model = (
    <>
      <SettingsSection
        plain
        title="Language model"
        body="The model that writes the plan, score and music. Clicking one makes it the model for every Flash song and restarts Flash. Precision is the file size: 16 bit is the release weights and needs about 12 GB with the rest of Flash, 8 bit about 10 GB, 4 bit about 9 GB and drifts a little. To add a style on top of either, pick a Flash LoRA on the Create page."
        action={<Segmented label="Flash precision" value={f.bits} onChange={(bits) => set({ bits })} options={flashLmPrecisions} labels={bitLabels} />}
      >
        <CardGrid>
          {flashLmModels.map((m) => {
            const info = flashLmModelInfo[m];
            const have = installed?.models[m] ?? (m === "stock" ? (installed?.lm ?? []) : []);
            const path = `flash/${flashLmFile(m, f.bits)}.gguf`;
            const label = `Flash ${info.label} ${bitLabels[f.bits]}`;
            return (
              <ModelCard
                key={m}
                title={info.label}
                blurb={info.hint}
                meta={[fileGb([path]), bitLabels[f.bits]].filter(Boolean).join(" · ")}
                selected={f.model === m}
                installed={have.includes(f.bits)}
                otherInstalled={have.filter((b) => b !== f.bits).map((b) => bitLabels[b])}
                onClick={() => set({ model: m })}
                {...files.card(label, [{ path, label }])}
              />
            );
          })}
          {part("Drafter", "A small helper that guesses the next few plan and score tokens so those stages write about twice as fast.", !!installed?.drafter, ["flash/drafter-Q8_0.gguf"])}
        </CardGrid>
      </SettingsSection>
      <SettingsSection title="How it runs">
        <SettingsRow title="Loops" body="How many times the model runs its middle layers for every token. 2 is the default it ships with. 3 scored best on SongBench and is about a quarter slower to compose, 1 is fastest and scored best on production quality. The in between ones mix the last two passes, so 1.5 sits halfway between 1 and 2.">
          <Select ariaLabel="Flash loops" value={String(f.loops)} onChange={(v) => set({ loops: Number(v) as FlashLoopDepth })} options={flashLoopDepths.map((d) => ({ value: String(d), label: d === 2 ? "2, default" : String(d) }))} />
        </SettingsRow>
        <ToggleRow title="Drafter" tag="Restarts Flash" body="Uses the drafter above. The music itself is the same with it off. Songs with Style Influence off the middle skip it." label="Use the Flash drafter" checked={f.drafter} disabled={!installed?.drafter} onChange={(drafter) => set({ drafter })} />
      </SettingsSection>
    </>
  );

  const writing = (
    <>
      <SettingsSection plain title="Renderer and decoder" body="The renderer turns what the language model wrote into sound, the decoder turns that into audio. Both are needed for every Flash song.">
        <CardGrid>
          {part("Renderer", "Turns the plan and music tokens into sound.", !!installed?.dit, ["flash/dit.gguf"])}
          {part("Decoder", "Turns the renderer's latents into 48 kHz audio.", !!installed?.decoder, ["flash/decoder.gguf"])}
          {part("Hiss filter", "Hissyfilter by mcnameface. Takes the crunchy hiss off the high end of finished songs.", !!installed?.hissy, ["flash/hissyfilter.gguf"])}
        </CardGrid>
      </SettingsSection>
      <SettingsSection title="Writing and rendering" body="Defaults for every Flash song, More Options on the Create page can change both per song.">
        <ToggleRow title="Write a score first" body="Flash writes a lead sheet before the music by default, the recipe it scored best with. Off goes straight to the music." label="Flash writes a score first" checked={f.score} onChange={(score) => set({ score })} />
        <ToggleRow
          title="Render with YuE2"
          tag={smallCard ? `Recommended for your ${Math.round(vram)} GB card` : undefined}
          body="Flash still writes the plan, score and music, then YuE2's renderer and decoder turn that music into sound instead of Flash's own. Same song note for note, YuE2's sound, and it still streams while Flash writes. Flash's renderer stays out of memory. Recommended on cards with 12 GB or less: Flash's own renderer does not fit beside its language model there, so songs only start playing once they are fully written, while YuE2's fits and starts playing within seconds. Extend, Replace Section and Start From Recording keep Flash's renderer. Needs YuE2 installed."
          label="Render Flash songs with YuE2"
          checked={f.yue2Render}
          disabled={!yue2Ready}
          onChange={(yue2Render) => set({ yue2Render })}
        />
        {f.yue2Render && (
          <ToggleRow
            title="Renderer hears the original"
            body="On covers with Audio Influence above 0, YuE2's renderer also hears a clip of the original song while it renders, so more of the original's singer and mix comes through. Audio Influence sets the clip length: 5 seconds up to 33, 10 seconds up to 66, 20 seconds above that. Adds a few seconds to each cover."
            label="YuE2's renderer hears a clip of the original on covers"
            checked={f.renderReference}
            onChange={(renderReference) => set({ renderReference })}
          />
        )}
        {!f.yue2Render && (
          <SettingsRow
            title="Renderer hears the original"
            body="On covers with Audio Influence above 0, Flash's renderer also hears the loudest part of the original while it renders, not just the language model, so more of the original's singer and production comes through. Longer clips carry more over and make rendering slower. Needs the song encoder and the language model tokenizer."
          >
            <Select
              ariaLabel="How much of the original Flash's renderer hears"
              value={String(f.renderHears)}
              onChange={(v) => set({ renderHears: Number(v) as FlashRenderHears })}
              options={flashRenderHears.map((d) => ({ value: String(d), label: d === 0 ? "Off" : d === 80 ? "80 seconds, default" : `${d} seconds` }))}
            />
          </SettingsRow>
        )}
        {!f.yue2Render && (
          <SettingsRow title="Sampler" body="How the renderer steps from noise to sound.">
            <Select ariaLabel="Flash sampler" value={f.sampler} onChange={(sampler) => set({ sampler })} options={flashSamplers.map((v) => ({ value: v, label: flashSamplerInfo[v].label, description: flashSamplerInfo[v].hint }))} />
          </SettingsRow>
        )}
        <SettingsRow
          title="Hiss filter"
          body={`How hard the hiss filter works on finished Flash songs by default, the raspy vocals and crackly reverb tails. 1 is how it was trained, 1.5 is the top of its normal range and 2 is only for stubborn robotic sounds. Adds a few seconds per song. Anyone can change it per song under More Options on the Create page.${f.yue2Render ? " Songs rendered with YuE2 skip it, Extend, Sample and Replace Section still use it." : ""}`}
        >
          <Select
            ariaLabel="Flash hiss filter"
            value={String(f.dehiss)}
            disabled={!installed?.hissy}
            onChange={(v) => set({ dehiss: Number(v) as FlashDehiss })}
            options={flashDehissLevels.map((d) => ({ value: String(d), label: d === 0 ? "Off" : d === 1 ? "1, as trained" : String(d), description: installed?.hissy ? undefined : "Not installed" }))}
          />
        </SettingsRow>
      </SettingsSection>
    </>
  );

  const hearing = (
    <>
      <SettingsSection plain title="Listening models" body="What Flash uses to hear a source song for covers, Extend and Audio Influence. Plain songs from a prompt need none of them.">
        <CardGrid>
          {part("Language model tokenizer", "A small add-on that teaches Flash's language model to read audio, so covers hear the source through it. At 4 bit it uses its own 8 bit copy, since the add-on reads poorly there.", !!installed?.audiotok, ["flash/audiotok-lora.safetensors", "flash/audiotok-proj.gguf"])}
          {part("Flash audio tokenizer", "The separate tokenizer covers fall back to when the one above is off or missing.", !!yue2?.tokenizerFlash, ["common/flash-audiotok-v1-f16.gguf"])}
          {part("Song encoder", "Reads a real song into Flash's own sound, for Extend, Replace Section and borrowing a voice.", !!installed?.encoder, ["flash/encoder-ms2.gguf"])}
          {part("Melody transcriber", "SheetSage2 Refined. Writes down a source song's melody and chords as a score for covers.", !!yue2?.transcriberRefined || !!yue2?.transcriber, ["common/sheetsage2-refined-f16.gguf"])}
        </CardGrid>
      </SettingsSection>
      <SettingsSection title="Hearing other songs" body="How covers, Extend and Audio Influence hear a source song.">
        <ToggleRow
          title="Language model tokenizer"
          body="Covers, Audio Influence and Extend hear the source song through the language model tokenizer, with the song's style and lyrics in front of it. Off uses the separate Flash audio tokenizer."
          label="Flash hears songs through its language model"
          checked={f.audiotok}
          disabled={!installed?.audiotok}
          onChange={(audiotok) => set({ audiotok })}
        />
        <ToggleRow
          title="Voice and sound from a song"
          body="Adds a Voice and sound from a song button to the Create page on Flash. Flash listens to about half a minute of the picked song and writes the new song on from it, so the singer and the sound carry over, then that part is cut off. Off hides the button for everyone. Needs the song encoder."
          label="Flash can borrow a voice and sound from a song"
          checked={f.voicePick}
          disabled={!installed?.translator && !installed?.encoder}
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
          <SettingsRow title="Reference length" body="How much of the source Audio Influence plays to Flash in total, split across the clips when Reference part is Clips across the song. Short clips give the sound without a whole performance to copy, the full song follows the original closest and takes the longest to prepare and compose.">
            <Select
              ariaLabel="Flash reference length"
              value={String(f.referenceSeconds)}
              onChange={(v) => set({ referenceSeconds: Number(v) as FlashReferenceSeconds })}
              options={flashReferenceLengths.map((d) => ({ value: String(d), label: d === 0 ? "Full song" : d === 40 ? "40 seconds, default" : `${d} seconds` }))}
            />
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
          <SettingsRow title="Reference part" body="Where the reference is cut from. Clips across the song takes two to four whole phrases from sections at the front, middle and back, each starting on a section and ending on a bar line, so Flash hears the whole song's sound without one long stretch to copy. Each clip is listened to on its own with just its own lyrics. The sections come from the song's transcription, and songs without one get clips spaced evenly instead.">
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
        {f.audioInfluence && (
          <ToggleRow
            title="Reference LoRA on covers"
            body={
              referenceLora
                ? `Off by default. On adds the ${referenceLora} LoRA to every cover with Audio Influence above 0. It was trained to follow the clip it hears, so the singer and sound land closer to the original, but Audio Influence gets touchier and the original's words can come back over new lyrics. Covers with Use Score off skip it, and picking another LoRA for a cover uses that one instead.${referenceLora === "Reference Slot v2" ? "" : " There is a newer one, Reference Slot v2, in the Recommended tab under Library, LoRAs. Once it's installed it takes over."}`
                : "Needs the Reference Slot v2 LoRA. Download it from the Recommended tab under Library, LoRAs, it's on the Flash shelf."
            }
            label="Flash covers use the reference LoRA"
            checked={f.coverLora && !!referenceLora}
            disabled={!referenceLora}
            onChange={(coverLora) => set({ coverLora })}
          />
        )}
      </SettingsSection>
    </>
  );

  const items: SplitItem[] = [
    { id: "model", label: "Language model", blurb: "Model, precision, drafter", icon: Zap, panel: model },
    { id: "writing", label: "Rendering", blurb: "Renderer, decoder, hiss filter", icon: AudioWaveform, panel: writing },
    { id: "hearing", label: "Hearing other songs", blurb: "Tokenizers, encoder, transcriber", icon: Ear, panel: hearing },
  ];

  const resetButton = <ResetButton inline title="Reset Flash settings?" description="This puts every Flash setting on this page back to its default except the fine-tune and precision you picked." onReset={reset} disabled={pending} />;

  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1">
      <DownloadsSection />
      <SectionSplit label="ACE Music Flash" items={items} footer={resetButton} />
    </div>
  );
}
