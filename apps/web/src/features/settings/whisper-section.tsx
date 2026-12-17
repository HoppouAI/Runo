import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import { whisperModels, type DownloadItem, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { TextSetting } from "./setting-input";
import { ModelCard } from "./model-card";
import { SettingsRow, SettingsSection } from "./settings-section";
import { useRemoteModels } from "./use-assist";

type Props = {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  whisperInstalled: string[];
  vadInstalled: boolean;
  downloads: DownloadItem[];
  onDownload: (id: string) => void;
};

export function WhisperSection({ settings, update, whisperInstalled, vadInstalled, downloads, onDownload }: Props) {
  const [showKey, setShowKey] = useState(false);
  const models = useRemoteModels("whisper");
  const server = settings.whisperMode === "server";
  const list = models.data?.models ?? [];
  const updateRef = useRef(update);
  useEffect(() => {
    updateRef.current = update;
  });

  useEffect(() => {
    if (!server || list.length === 0) return;
    if (list.includes(settings.whisperServerModel)) return;
    updateRef.current({ whisperServerModel: list[0] });
  }, [server, list, settings.whisperServerModel]);

  return (
    <SettingsSection title="Whisper" body="Used when Lyrics under Imported songs is set to Whisper. The voice detector comes along automatically, and the Local LLM turns the heard lines into sections.">
      <SettingsRow title="Source" body={server ? "A server that speaks the OpenAI transcription API, like speaches, faster-whisper-server or Groq." : "Whisper runs right here on your GPU, nothing leaves your computer."}>
        <Select
          ariaLabel="Whisper source"
          value={settings.whisperMode}
          onChange={(whisperMode) => update({ whisperMode })}
          options={[
            { value: "managed" as const, label: "Built in model", description: "Downloaded and managed by Runo." },
            { value: "server" as const, label: "Custom server", description: "A Whisper server you run yourself or a cloud API." },
          ]}
        />
      </SettingsRow>

      {server ? (
        <>
          <SettingsRow title="Server address" body="Like http://127.0.0.1:8000/v1. Save it, then load the model list.">
            <TextSetting
              ariaLabel="Whisper server address"
              maxLength={300}
              placeholder="http://127.0.0.1:8000/v1"
              className="w-72 font-mono text-xs"
              value={settings.whisperEndpoint}
              onCommit={(whisperEndpoint) => update({ whisperEndpoint })}
            />
          </SettingsRow>
          <SettingsRow title="API key" body="Only if your server asks for one. Stays on this computer.">
            <div className="relative flex items-center">
              <TextSetting
                ariaLabel="Whisper server API key"
                type={showKey ? "text" : "password"}
                maxLength={200}
                placeholder="Paste your key"
                className="w-72 pr-9 text-left font-mono text-xs"
                value={settings.whisperApiKey}
                onCommit={(whisperApiKey) => update({ whisperApiKey })}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Hide key" : "Show key"}
                className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary"
              >
                {showKey ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
              </button>
            </div>
          </SettingsRow>
          <SettingsRow title="Model" body="The name your server knows the model by.">
            {list.length > 0 ? (
              <Select
                ariaLabel="Whisper server model"
                value={settings.whisperServerModel}
                onChange={(whisperServerModel) => update({ whisperServerModel })}
                options={list.map((model) => ({ value: model, label: model }))}
              />
            ) : (
              <TextSetting
                ariaLabel="Whisper server model"
                maxLength={200}
                placeholder="model name"
                className="w-72"
                value={settings.whisperServerModel}
                onCommit={(whisperServerModel) => update({ whisperServerModel })}
              />
            )}
          </SettingsRow>
          <div className="flex flex-wrap items-center gap-2 py-3.5">
            <Button variant="tertiary" size="sm" disabled={models.isFetching} onClick={() => void models.refetch()} className="gap-1.5">
              {models.isFetching ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} strokeWidth={1.75} />}
              Load model list
            </Button>
            {models.error ? (
              <span className="text-xs text-accent-error">{models.error.message}</span>
            ) : models.data && models.data.models.length === 0 ? (
              <span className="text-xs text-foreground-tertiary">The server listed no models, type the name instead.</span>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 py-4 lg:grid-cols-3">
            {whisperModels.map((model) => (
              <ModelCard
                key={model.id}
                title={model.label}
                blurb={model.blurb}
                meta={`${Math.round((model.sizeBytes / 1e9) * 10) / 10} GB`}
                selected={settings.whisperModel === model.id}
                installed={whisperInstalled.includes(model.id)}
                onClick={() => update({ whisperModel: model.id })}
                onDownload={() => onDownload(model.id)}
                download={downloads.find((d) => d.id === `whisper:${model.file}`)}
              />
            ))}
          </div>
          <p className="py-3.5 text-xs text-foreground-tertiary">
            {vadInstalled ? "Voice detector ready, it keeps the transcription from inventing lines in instrumental parts." : "The voice detector downloads automatically with the model."}
          </p>
        </>
      )}
    </SettingsSection>
  );
}