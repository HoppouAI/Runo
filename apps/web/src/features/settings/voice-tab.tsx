import { voiceSetupProblem } from "@runo/shared";
import { useVoiceModels } from "@/features/voice-models/use-voice-models";
import { converterFile } from "@/features/voice-models/voice-field";
import { CardGrid, ModelCard } from "./model-card";
import { SettingsNote, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { fileGb, useFileDownload } from "./use-file-download";
import { VoiceTrainerSection } from "./voice-trainer-section";

export function VoiceTab({ settings, update }: TabProps) {
  const setup = useVoiceModels().data?.setup;
  const { card } = useFileDownload();
  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
      <SettingsSection plain title="Voice converter" body="What Voice Conversion and Convert Voice in Studio run on. People bring their own voices, trained with HSVC, and only see the ones they uploaded.">
        <CardGrid>
          <ModelCard title={converterFile.label} blurb="Reads the melody and the words out of a vocal. Every voice uses it, so it only downloads once. Takes about 1.2 GB of video memory while it works." meta={fileGb([converterFile.path])} installed={setup === "ready"} selected={false} {...card("the voice converter", [converterFile])} />
        </CardGrid>
        {setup && setup !== "ready" && setup !== "model" && <SettingsNote tone="warning">{voiceSetupProblem[setup]}.</SettingsNote>}
        <SettingsNote>The pitch model in it is by IAHispano and is for non commercial use.</SettingsNote>
      </SettingsSection>
      <VoiceTrainerSection settings={settings} update={update} />
    </div>
  );
}
