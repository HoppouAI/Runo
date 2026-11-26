import { ditQualities, resolveQuality, yue2Bytes, yue2Files, yue2LmFile, type Settings } from "@runo/shared";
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
          title="YuE2 audio tokenizer"
          blurb="Turns a source song into YuE2's own audio tokens so covers can borrow its sound. Only Audio Influence on a YuE2 cover needs it."
          meta={gb(yue2Bytes[yue2Files.tokenizer] ?? 0)}
          selected={false}
          installed={!!installed?.tokenizer}
          onClick={() => update({ modelTier: "yue2" })}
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
      </SettingsCard>

      {!complete && (
        <SettingsNote>
          To install: build or download the YuE2-3B.cpp server and copy yue2-server with its ggml libraries into the yue2 folder inside the bin folder, then run the project's setup script and put yue2-3b-q8_0.gguf, yue2-vae-f16.gguf and sheetsage2-f16.gguf into the yue2 folder inside the models folder. Add yue2-audiotok-f16.gguf too if you want Audio Influence on YuE2 covers. The Storage tab shows both folder paths. YuE2 shows up in the model picker on Create as soon as the engine, the 3B model and the codec are in place.
        </SettingsNote>
      )}
    </SettingsSection>
  );
}
