import { ditQualities, resolveQuality, yue2Bytes, yue2Files, yue2LmFile, type Settings, type Yue2Backbone, type Yue2Tokenizer, type Yue2Transcriber, type Yue2Vae } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { useYue2Status } from "@/features/engine/use-engine";
import { QualityChips } from "@/features/setup/choices";
import { useSetupState } from "@/features/setup/use-setup";
import { ModelCard } from "./model-card";
import { SettingsCard, SettingsNote, SettingsRow, SettingsSection } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

const gb = (bytes: number) => `${(Math.round((bytes / 1e9) * 10) / 10).toFixed(1)} GB`;

export function Yue2Models({ settings, update }: Props) {
  const status = useYue2Status();
  const setup = useSetupState();
  const installed = status.data?.installed;
  const quality = resolveQuality(ditQualities.yue2, settings.modelQuality);
  const have = setup.data?.installedQualities.yue2 ?? installed?.lm ?? [];
  const selected = settings.modelTier === "yue2";
  const complete = !!installed && installed.engine && installed.lm.length > 0 && installed.vae;

  return (
    <SettingsSection plain title="YuE2 parts" body="What the YuE2 card above needs. A second song engine with its own planner: it writes a lead sheet before singing, and covers re-sing the transcribed melody instead of reusing the recording. No LoRAs, voices or edits, and no downloads yet, the files come from the YuE2-3B.cpp project.">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <ModelCard
          title="YuE2 3B"
          blurb="The song model, planner and performance in one file. Q8_0 is the one for 12 GB cards."
          meta={`${gb(yue2Bytes[yue2LmFile(quality)] ?? 0)} at ${quality}`}
          selected={selected}
          installed={have.includes(quality)}
          otherInstalled={have.filter((q) => q !== quality)}
          onClick={() => update({ modelTier: "yue2" })}
        />
        <ModelCard
          title="YuE2 audio codec"
          blurb="Turns the model's latents into 48 kHz stereo audio. Needed for every render."
          meta={gb(yue2Bytes[yue2Files.vae] ?? 0)}
          selected={false}
          installed={!!installed?.vae}
          onClick={() => update({ modelTier: "yue2" })}
        />
        <ModelCard
          title="SheetSage2 transcriber"
          blurb="Listens to a source song and writes down its melody as a score. Only covers need it."
          meta={gb(yue2Bytes[yue2Files.transcriber] ?? 0)}
          selected={false}
          installed={!!installed?.transcriber}
          onClick={() => update({ modelTier: "yue2" })}
        />
        <ModelCard
          title="SheetSage2 Refined transcriber"
          blurb="A fine tune of SheetSage2 that hears chords, keys and odd meters better and writes richer chords. Covers use it when it is installed. Non-commercial only."
          meta={gb(yue2Bytes[yue2Files.transcriberRefined] ?? 0)}
          selected={false}
          installed={!!installed?.transcriberRefined}
          onClick={() => update({ modelTier: "yue2" })}
        />
        <ModelCard
          title="YuE2 audio tokenizer"
          blurb="Turns a source song into YuE2's own audio tokens so covers can borrow its sound. Only Audio Influence on a YuE2 cover needs one."
          meta={gb(yue2Bytes[yue2Files.tokenizerWannabe] ?? 0)}
          selected={false}
          installed={!!(installed?.tokenizerWannabe || installed?.tokenizer)}
          onClick={() => update({ modelTier: "yue2" })}
        />
        <ModelCard
          title="Flash audio tokenizer"
          blurb="Wannabe V3 retrained on Flash's own songs, so Audio Influence on Flash covers hears the source the way Flash writes it. Flash covers use it whenever it is installed, YuE2 covers keep the tokenizer picked below."
          meta={gb(yue2Bytes[yue2Files.tokenizerFlash] ?? 0)}
          selected={false}
          installed={!!installed?.tokenizerFlash}
          onClick={() => update({ modelTier: "flash" })}
        />
        <ModelCard
          title="YuE2 engine"
          blurb="The yue2-server build with its ggml libraries. Vulkan runs on any recent GPU."
          meta={status.data?.device ? `Running on ${status.data.device}` : status.data?.state === "missing" ? "Not found" : "Starts on the first YuE2 song"}
          selected={false}
          installed={!!installed?.engine}
          onClick={() => update({ modelTier: "yue2" })}
        />
      </div>

      <SettingsCard>
        <SettingsRow title="Quality" body="Shares the quality pick with the sound models above. BF16 is the released weights and needs SheetSage2 to be unloaded on 12 GB cards, Q8_0 sounds the same in casual listening.">
          <QualityChips value={quality} onChange={(v) => update({ modelQuality: v })} options={ditQualities.yue2} />
        </SettingsRow>
        <SettingsRow title="Model" body="Stock is m-a-p's YuE2-3B. RS-TW is Ruach Studio's fine-tune of it, retrained on about 1,800 hours of music. FTW 4.6B is Ruach Studio's deeper YuE2 with ten trained layers added, about a third slower. Both Ruach models are non-commercial only. Switching loads the other model on the next song.">
          <Select
            ariaLabel="YuE2 model"
            value={settings.yue2.backbone}
            onChange={(backbone) => update({ yue2: { ...settings.yue2, backbone } })}
            options={[
              { value: "stock" as Yue2Backbone, label: "Stock", description: "YuE2-3B as released" },
              { value: "rs-tw" as Yue2Backbone, label: "RS-TW 2.0", description: installed?.rsTw ? "Ruach Studio's Tsunami Wave fine-tune, Q8_0" : "Not installed on this server", disabled: !installed?.rsTw },
              { value: "ftw" as Yue2Backbone, label: "FTW 4.6B", description: installed?.ftw ? "Ruach Studio's 38 layer YuE2, Q8_0" : "Not installed on this server", disabled: !installed?.ftw },
            ]}
          />
        </SettingsRow>
        <SettingsRow title="Decoder" body="Which VAE turns YuE2's output into audio. Same model either way, the two releases just sound a little different. Switching takes a second on the next song.">
          <Select
            ariaLabel="YuE2 decoder"
            value={settings.yue2.vae}
            onChange={(vae) => update({ yue2: { ...settings.yue2, vae } })}
            options={[
              { value: "standard" as Yue2Vae, label: "Standard", description: "The current YuE2-Vae release" },
              { value: "legacy" as Yue2Vae, label: "Legacy", description: installed?.vaeLegacy ? "The older release the YuE2 benchmarks were scored with" : "Not installed on this server", disabled: !installed?.vaeLegacy },
            ]}
          />
        </SettingsRow>
        <SettingsRow title="Transcriber" body="Which model writes down a source song's melody and chords for covers. Refined is a fine tune of SheetSage2 that gets chords, keys and odd meters right more often. Switching transcribes each source again the next time it is used.">
          <Select
            ariaLabel="YuE2 transcriber"
            value={settings.yue2.transcriber}
            onChange={(transcriber) => update({ yue2: { ...settings.yue2, transcriber } })}
            options={[
              { value: "refined" as Yue2Transcriber, label: "SheetSage2 Refined", description: installed?.transcriberRefined ? "anime-song's fine tune with helper heads" : "Not installed on this server", disabled: !installed?.transcriberRefined },
              { value: "stock" as Yue2Transcriber, label: "SheetSage2", description: installed?.transcriber ? "The original release" : "Not installed on this server", disabled: !installed?.transcriber },
            ]}
          />
        </SettingsRow>
        <SettingsRow title="Audio tokenizer" body="Which tokenizer turns a source song into YuE2's audio tokens for Audio Influence on covers. Wannabe V3 stays closer to the original's sound. Both are non-commercial only. Switching reads each source again the next time it is used.">
          <Select
            ariaLabel="YuE2 audio tokenizer"
            value={settings.yue2.tokenizer}
            onChange={(tokenizer) => update({ yue2: { ...settings.yue2, tokenizer } })}
            options={[
              { value: "wannabe" as Yue2Tokenizer, label: "Wannabe V3", description: installed?.tokenizerWannabe ? "ManyOtherFunctions' tokenizer, fine tuned on real songs" : "Not installed on this server", disabled: !installed?.tokenizerWannabe },
              { value: "v9" as Yue2Tokenizer, label: "v9", description: installed?.tokenizer ? "Mothersuperior's joint v9 head, the original one" : "Not installed on this server", disabled: !installed?.tokenizer },
            ]}
          />
        </SettingsRow>
      </SettingsCard>

      {!complete && (
        <SettingsNote>
          To install: build or download the YuE2-3B.cpp server and copy yue2-server with its ggml libraries into the yue2 folder inside the bin folder, then run the project's setup script and put yue2-3b-q8_0.gguf, yue2-vae-f16.gguf and sheetsage2-f16.gguf into the yue2 folder inside the models folder. Add yue2-audiotok-wannabe-v3-f16.gguf (or the older yue2-audiotok-f16.gguf) too if you want Audio Influence on YuE2 covers, and flash-audiotok-v1-f16.gguf for Flash covers. The Storage tab shows both folder paths. YuE2 shows up in the model picker on Create as soon as the engine, the 3B model and the codec are in place.
        </SettingsNote>
      )}
    </SettingsSection>
  );
}
