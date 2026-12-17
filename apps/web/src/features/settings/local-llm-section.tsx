import { assistFileName, assistModelInfo, assistModels, assistQuality, assistSizeGb, type AssistState, type Settings } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { QualityChips } from "@/features/setup/choices";
import { ModelCard } from "./model-card";
import { SettingsCard, SettingsFooter, SettingsRow, SettingsSection } from "./settings-section";
import { useDownloadAssistModel } from "./use-assist";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; assist: AssistState | undefined };

export function LocalLlmSection({ settings, update, assist }: Props) {
  const downloadModel = useDownloadAssistModel();
  const info = assistModelInfo(settings.assistModel);
  const quality = info ? assistQuality(info, settings.assistQuality) : "";
  const installed = assist?.installed ?? {};
  const downloads = assist?.downloads ?? [];

  const download = (id: string, modelQuality: string) =>
    downloadModel.mutate(
      { model: id, quality: modelQuality },
      { onSuccess: () => toast.success(`Started downloading ${assistModelInfo(id)?.label ?? "the model"} at ${modelQuality}`), onError: (e) => toast.error(e.message) },
    );

  return (
    <SettingsSection plain title="Local LLM" body="A language model that runs right here for the writing helpers. Nothing leaves your computer.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {assistModels.map((model) => {
          const modelQuality = assistQuality(model, settings.assistQuality);
          const have = installed[model.id] ?? [];
          return (
            <ModelCard
              key={model.id}
              title={model.label}
              blurb={model.blurb}
              meta={`${assistSizeGb(model, modelQuality)} GB at ${modelQuality}`}
              selected={settings.assistModel === model.id}
              installed={have.includes(modelQuality)}
              otherInstalled={have.filter((q) => q !== modelQuality)}
              onClick={() => update({ assistModel: model.id, assistQuality: modelQuality })}
              onDownload={() => download(model.id, modelQuality)}
              download={downloads.find((d) => d.id === `assist:${assistFileName(model.id, modelQuality)}`)}
            />
          );
        })}
      </div>
      <SettingsCard>
        {info && (
          <SettingsRow title="Quality" body="Smaller files are faster and use less video memory.">
            <QualityChips value={quality} onChange={(assistQuality) => update({ assistQuality })} options={info.qualities} />
          </SettingsRow>
        )}
        <SettingsFooter>{assist?.loaded ? "Loaded, frees its memory after five minutes without use." : "Loads onto your GPU the first time a writing helper needs it."}</SettingsFooter>
      </SettingsCard>
    </SettingsSection>
  );
}
