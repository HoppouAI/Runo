import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import { defaultSettings, type Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";
import { useRemoteModels } from "./use-assist";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function OpenAiSection({ settings, update }: Props) {
  const [showKey, setShowKey] = useState(false);
  const models = useRemoteModels("openai");
  const official = settings.openaiMode === "official";
  const list = official ? [] : (models.data?.models ?? []);
  const updateRef = useRef(update);
  useEffect(() => {
    updateRef.current = update;
  });

  useEffect(() => {
    if (official || list.length === 0) return;
    const patch: Partial<Settings> = {};
    if (!list.includes(settings.openaiModel)) patch.openaiModel = list[0];
    if (!list.includes(settings.openaiTranscribeModel)) patch.openaiTranscribeModel = list[0];
    if (Object.keys(patch).length > 0) updateRef.current(patch);
  }, [official, list, settings.openaiModel, settings.openaiTranscribeModel]);

  return (
    <SettingsSection title="OpenAI" body="Runs the writing helpers and, if you pick it for Lyrics under Imported songs, the upload transcription too. Official OpenAI or your own OpenAI compatible server like LM Studio, Ollama or llama.cpp.">
      <SettingsRow title="Mode" body={official ? "api.openai.com with your own API key." : "Any server that speaks the OpenAI API."}>
        <Select
          ariaLabel="OpenAI mode"
          value={settings.openaiMode}
          onChange={(openaiMode) =>
            update(
              openaiMode === "official"
                ? { openaiMode, openaiModel: defaultSettings.openaiModel, openaiTranscribeModel: defaultSettings.openaiTranscribeModel }
                : { openaiMode },
            )
          }
          options={[
            { value: "official" as const, label: "Official OpenAI", description: "Your own key from platform.openai.com." },
            { value: "custom" as const, label: "Custom server", description: "An OpenAI compatible server you run yourself." },
          ]}
        />
      </SettingsRow>
      {!official && (
        <SettingsRow title="Server address" body="Like http://127.0.0.1:1234/v1 for LM Studio. Save it, then load the model list.">
          <TextSetting
            ariaLabel="OpenAI server address"
            maxLength={300}
            placeholder="http://127.0.0.1:1234/v1"
            className="w-72 font-mono text-xs"
            value={settings.openaiEndpoint}
            onCommit={(openaiEndpoint) => update({ openaiEndpoint })}
          />
        </SettingsRow>
      )}
      <SettingsRow title="API key" body={official ? "The key stays on this computer." : "Only if your server asks for one. Stays on this computer."}>
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <TextSetting
              ariaLabel="OpenAI API key"
              type={showKey ? "text" : "password"}
              maxLength={200}
              placeholder="Paste your key"
              className="w-72 pr-9 text-left font-mono text-xs"
              value={settings.openaiApiKey}
              onCommit={(openaiApiKey) => update({ openaiApiKey })}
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
          {settings.openaiApiKey && (
            <Button variant="tertiary" size="sm" onClick={() => update({ openaiApiKey: "" })}>
              Clear
            </Button>
          )}
        </div>
      </SettingsRow>
      <SettingsRow title="Writing helper model" body={official ? "Like gpt-4o-mini, the default." : "The name your server knows the model by."}>
        <ModelPicker ariaLabel="OpenAI writing helper model" placeholder="gpt-4o-mini" value={settings.openaiModel} models={list} onCommit={(openaiModel) => update({ openaiModel })} />
      </SettingsRow>
      <SettingsRow title="Transcription model" body="Used when Lyrics under Imported songs is set to OpenAI. Official OpenAI works with whisper-1.">
        <ModelPicker
          ariaLabel="OpenAI transcription model"
          placeholder="whisper-1"
          value={settings.openaiTranscribeModel}
          models={list}
          onCommit={(openaiTranscribeModel) => update({ openaiTranscribeModel })}
        />
      </SettingsRow>
      {!official && (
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
      )}
    </SettingsSection>
  );
}

type PickerProps = {
  ariaLabel: string;
  placeholder: string;
  value: string;
  models: string[];
  onCommit: (value: string) => void;
};

function ModelPicker({ ariaLabel, placeholder, value, models, onCommit }: PickerProps) {
  if (models.length > 0) {
    return <Select ariaLabel={ariaLabel} value={value} onChange={onCommit} options={models.map((model) => ({ value: model, label: model }))} />;
  }
  return (
    <TextSetting
      ariaLabel={ariaLabel}
      maxLength={200}
      placeholder={placeholder}
      className="w-72"
      value={value}
      onCommit={onCommit}
    />
  );
}