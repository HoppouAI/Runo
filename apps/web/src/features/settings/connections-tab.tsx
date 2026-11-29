import { useState } from "react";
import { ExternalLink, Eye, EyeOff } from "lucide-react";
import { assistFileName, assistModelInfo, assistModels, assistQuality, assistSizeGb, Settings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { QualityChips } from "@/features/setup/choices";
import { AgentSection } from "./agent-section";
import { ClaudeSection } from "./claude-section";
import { GeminiModels } from "./gemini-models";
import { ModelCard } from "./model-card";
import { OpenAiSection } from "./openai-section";
import { ResetButton } from "./reset-button";
import { TextSetting } from "./setting-input";
import { SettingsCard, SettingsFooter, SettingsRow, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { useAssistState, useDownloadAssistModel, useDownloadWhisperModel } from "./use-assist";
import { WhisperSection } from "./whisper-section";

export function ConnectionsTab({ settings, update, pending }: TabProps) {
  const [showKey, setShowKey] = useState(false);
  const assist = useAssistState();
  const downloadModel = useDownloadAssistModel();
  const downloadWhisper = useDownloadWhisperModel();

  const hasKey = settings.geminiApiKey.trim().length > 0;
  const info = assistModelInfo(settings.assistModel);
  const quality = info ? assistQuality(info, settings.assistQuality) : "";
  const installed = assist.data?.installed ?? {};
  const downloads = assist.data?.downloads ?? [];
  const failed = (err: unknown) => toast.error(err instanceof Error ? err.message : String(err));

  const download = (id: string, modelQuality: string) =>
    downloadModel.mutate({ model: id, quality: modelQuality }, { onSuccess: () => toast.success(`Started downloading ${assistModelInfo(id)?.label ?? "the model"} at ${modelQuality}`), onError: failed });

  const downloadWhisperModel = (id: string) => downloadWhisper.mutate({ model: id }, { onSuccess: () => toast.success("Started downloading the Whisper model"), onError: failed });

  const reset = () => {
    const d = Settings.parse({});
    update({
      whisperModel: d.whisperModel,
      whisperMode: d.whisperMode,
      whisperEndpoint: d.whisperEndpoint,
      whisperApiKey: d.whisperApiKey,
      whisperServerModel: d.whisperServerModel,
      openaiMode: d.openaiMode,
      openaiApiKey: d.openaiApiKey,
      openaiEndpoint: d.openaiEndpoint,
      openaiModel: d.openaiModel,
      openaiTranscribeModel: d.openaiTranscribeModel,
      assistModel: d.assistModel,
      assistQuality: d.assistQuality,
    });
    toast.success("Reset connections");
  };

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title="Gemini" body="Transcribes imported songs far better than the built in engine and can run the writing helpers too. Needs a free key from Google AI Studio.">
        <SettingsRow title="API key" body="The key stays on this computer.">
          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <TextSetting
                ariaLabel="Gemini API key"
                type={showKey ? "text" : "password"}
                maxLength={200}
                placeholder="Paste your key"
                className="w-72 pr-9 text-left font-mono text-xs"
                value={settings.geminiApiKey}
                onCommit={(geminiApiKey) => update({ geminiApiKey })}
              />
              <button type="button" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? "Hide key" : "Show key"} className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary">
                {showKey ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
              </button>
            </div>
            {hasKey && (
              <Button variant="tertiary" size="sm" onClick={() => update({ geminiApiKey: "" })}>
                Clear
              </Button>
            )}
          </div>
        </SettingsRow>
        <GeminiModels settings={settings} update={update} />
        <SettingsFooter>
          <span className="min-w-0 flex-1">Recognized songs get their real title when Gemini transcribes them.</span>
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-brand hover:underline">
            Get a key
            <ExternalLink size={12} strokeWidth={2} />
          </a>
        </SettingsFooter>
      </SettingsSection>

      <OpenAiSection settings={settings} update={update} />

      <ClaudeSection settings={settings} update={update} />

      <SettingsSection plain title="Local LLM" body="A language model that runs right here for the writing helpers. Nothing leaves your computer.">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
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
          <SettingsFooter>{assist.data?.loaded ? "Loaded, frees its memory after five minutes without use." : "Loads onto your GPU the first time a writing helper needs it."}</SettingsFooter>
        </SettingsCard>
      </SettingsSection>

      <WhisperSection settings={settings} update={update} whisperInstalled={assist.data?.whisperInstalled ?? []} vadInstalled={assist.data?.vadInstalled ?? false} downloads={downloads} onDownload={downloadWhisperModel} />

      <AgentSection settings={settings} update={update} />

      <ResetButton title="Reset connections?" description="This resets the OpenAI, Whisper and local model setup. The Gemini key and the score agent stay." onReset={reset} disabled={pending} />
    </div>
  );
}
