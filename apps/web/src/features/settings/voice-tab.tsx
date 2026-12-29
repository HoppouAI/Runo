import { voiceContentFile, voiceFiles, voicePitchFile, voiceSetupProblem } from "@runo/shared";
import { useConverterFiles, useVoiceModels } from "@/features/voice-models/use-voice-models";
import { CardGrid, ModelCard } from "./model-card";
import { SettingsNote, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { fileGb, useFileDownload } from "./use-file-download";
import { VoiceTrainerSection } from "./voice-trainer-section";

export function VoiceTab({ settings, update }: TabProps) {
  const setup = useVoiceModels().data?.setup;
  const missing = useConverterFiles();
  const { card } = useFileDownload();
  const rvc = missing.some((f) => f.path === voiceContentFile);
  const files = missing.length ? missing : voiceFiles;
  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
      <SettingsSection plain title="Voice converter" body="What Voice Conversion and Convert Voice in Studio run on. People bring their own HSVC or RVC voices and only see the ones they uploaded.">
        <CardGrid>
          <ModelCard title="Voice converter" blurb="Reads the melody and the words out of a vocal. Every voice uses it, so it only downloads once. Takes about 1.2 GB of video memory while it works." meta={fileGb(files.map((f) => f.path))} installed={setup === "ready" && !missing.length} otherInstalled={setup === "ready" && missing.length ? [missing.some((f) => f.path === voicePitchFile) ? "the old pitch model" : "everything for HSVC voices"] : []} selected={false} {...card("the voice converter", files)} />
        </CardGrid>
        {setup && setup !== "ready" && setup !== "model" && <SettingsNote tone="warning">{voiceSetupProblem[setup]}.</SettingsNote>}
        {setup === "ready" && rvc && <SettingsNote>The download adds what RVC voices need. HSVC voices already work without it.</SettingsNote>}
        <SettingsNote>It finds the melody with RMVPE. The smaller HSPE pitch model by IAHispano is in there too, for when RMVPE is missing, and that one is for non commercial use.</SettingsNote>
      </SettingsSection>
      <VoiceTrainerSection settings={settings} update={update} />
    </div>
  );
}
