import { qwenAsrModels, runoFileBytes, type DownloadItem, type QwenAsrModel, type Settings } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { ModelCard } from "./model-card";
import { SettingsSection } from "./settings-section";
import { useDownloadQwenAsr } from "./use-assist";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; installed: string[]; downloads: DownloadItem[] };

const going = (item?: DownloadItem) => item?.state === "downloading" || item?.state === "pending";

export function QwenAsrSection({ settings, update, installed, downloads }: Props) {
  const download = useDownloadQwenAsr();
  const start = (model: QwenAsrModel) => download.mutate({ model }, { onSuccess: () => toast.success("Started downloading Qwen3-ASR"), onError: (e) => toast.error(e.message) });
  return (
    <SettingsSection title="Qwen3-ASR" body="Writes down what is sung, for imported songs and for Transcribe in Studio. Runs on your GPU in a few seconds, nothing leaves your computer.">
      <div className="grid grid-cols-1 gap-3 py-4 lg:grid-cols-2">
        {qwenAsrModels.map((model) => {
          const items = [model.words, model.audio].map((path) => downloads.find((d) => d.id === `model:${path}`));
          return (
            <ModelCard
              key={model.id}
              title={model.label}
              blurb={model.blurb}
              meta={`${((runoFileBytes(model.words) + runoFileBytes(model.audio)) / 1e9).toFixed(1)} GB`}
              selected={settings.qwenAsrModel === model.id}
              installed={installed.includes(model.id)}
              onClick={() => update({ qwenAsrModel: model.id })}
              onDownload={() => start(model.id)}
              download={items.find(going)}
            />
          );
        })}
      </div>
      <p className="py-3.5 text-xs text-foreground-tertiary">Made by Alibaba's Qwen team. It hears 30 languages and works best on a vocal without music. With Lyric sync installed the lines break where the singer breathes.</p>
    </SettingsSection>
  );
}
