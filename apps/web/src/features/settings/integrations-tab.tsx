import { useState } from "react";
import { ExternalLink, Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import { assistFileName, assistModelInfo, assistModels, assistQuality, assistSizeGb, Settings, whisperModelInfo, whisperModels, type AssistProvider } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { QualityChips } from "@/features/setup/choices";
import { TextSetting } from "./setting-input";
import { ModelCard } from "./model-card";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection } from "./settings-section";
import { useAssistState, useDownloadAssistModel, useDownloadWhisperModel, useRemoteModels } from "./use-assist";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

const providerOptions = (hasKey: boolean, localReady: boolean) => [
  { value: "engine" as AssistProvider, label: "Built in composer", description: "Runs on your GPU with the ACE-Step composer, no account needed." },
  { value: "gemini" as AssistProvider, label: "Gemini", description: hasKey ? "Follows your request much more closely." : "Needs a Gemini API key below.", disabled: !hasKey },
  { value: "local" as AssistProvider, label: "Local model", description: localReady ? "Runs right here on your machine, nothing leaves it." : "Needs the local model below.", disabled: !localReady },
];

const transcribeOptions = (hasKey: boolean, localReady: boolean) => [
  { value: "auto" as const, label: "Automatic", description: "Gemini when a key is set, otherwise the built in analysis." },
  { value: "engine" as const, label: "Built in analysis", description: "The engine's own guess, usually rough." },
  { value: "gemini" as const, label: "Gemini", description: hasKey ? "Far better, and recognized songs get their real title." : "Needs a Gemini API key below.", disabled: !hasKey },
  { value: "local" as const, label: "Local models", description: localReady ? "Whisper listens, nothing leaves your computer." : "Needs the local model below.", disabled: !localReady },
];

export function IntegrationsTab({ settings, update, pending }: Props) {
  const [showKey, setShowKey] = useState(false);
  const [showLocalKey, setShowLocalKey] = useState(false);
  const assist = useAssistState();
  const downloadModel = useDownloadAssistModel();
  const downloadWhisper = useDownloadWhisperModel();
  const remoteModels = useRemoteModels();

  const hasKey = settings.geminiApiKey.trim().length > 0;
  const info = assistModelInfo(settings.assistModel);
  const quality = info ? assistQuality(info, settings.assistQuality) : "";
  const installed = assist.data?.installed ?? {};
  const downloads = assist.data?.downloads ?? [];
  const whisperInstalled = assist.data?.whisperInstalled ?? [];
  const vadInstalled = assist.data?.vadInstalled ?? false;
  const localReady =
    settings.localMode === "external" ? settings.localEndpoint.trim().length > 0 && settings.localModel.trim().length > 0 : Boolean(info);

  const handleDownload = (id: string, modelQuality: string) => {
    downloadModel.mutate(
      { model: id, quality: modelQuality },
      {
        onSuccess: () => toast.success(`Started downloading ${assistModelInfo(id)?.label ?? "the model"} at ${modelQuality}`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );
  };

  const handleWhisperDownload = (id: string) => {
    downloadWhisper.mutate(
      { model: id },
      {
        onSuccess: () => toast.success(`Started downloading ${whisperModelInfo(id)?.label ?? "the transcription model"}`),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );
  };

  const reset = () => {
    const d = Settings.parse({});
    update({
      transcribeProvider: d.transcribeProvider,
      whisperModel: d.whisperModel,
      enhanceProvider: d.enhanceProvider,
      lyricsProvider: d.lyricsProvider,
      localMode: d.localMode,
      assistModel: d.assistModel,
      assistQuality: d.assistQuality,
      localEndpoint: d.localEndpoint,
      localApiKey: d.localApiKey,
      localModel: d.localModel,
    });
    toast.success("Reset integrations");
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="Transcription" body="Who listens to imported songs and writes down their lyrics, also used by Retranscribe in Song Details.">
        <SettingsRow title="Provider" body="Automatic keeps the usual behavior: Gemini with a key, the built in analysis without one.">
          <Select
            ariaLabel="Transcription provider"
            value={settings.transcribeProvider}
            onChange={(transcribeProvider) => update({ transcribeProvider })}
            options={transcribeOptions(hasKey, localReady)}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Writing helpers" body="Who writes for you when you press Enhance on the Styles box or Write lyrics on the Lyrics box.">
        <SettingsRow title="Enhance style prompt" body="Turns a few words of style into a full description of the sound.">
          <Select
            ariaLabel="Enhance style prompt provider"
            value={settings.enhanceProvider}
            onChange={(enhanceProvider) => update({ enhanceProvider })}
            options={providerOptions(hasKey, localReady)}
          />
        </SettingsRow>
        <SettingsRow title="Write lyrics" body="Writes full lyrics from a short request.">
          <Select
            ariaLabel="Write lyrics provider"
            value={settings.lyricsProvider}
            onChange={(lyricsProvider) => update({ lyricsProvider })}
            options={providerOptions(hasKey, localReady)}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Gemini" body="Transcribes uploaded songs far better than the built in engine and can run the writing helpers too. Needs a free key from Google AI Studio.">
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
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Hide key" : "Show key"}
                className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary"
              >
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
        <div className="flex items-center justify-between text-xs text-foreground-tertiary pt-2">
          <span>Used for transcribing imported songs and, if you choose it, the writing helpers. Recognized songs get their real title.</span>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-accent-brand hover:underline"
          >
            <span>Get a key</span>
            <ExternalLink size={12} strokeWidth={2} />
          </a>
        </div>
      </SettingsSection>

      <SettingsSection title="Local model" body="A language model that runs right here for the writing helpers. Nothing leaves your computer.">
        <SettingsRow title="Model source" body="Downloaded and managed by OpenSuno, or your own server.">
          <Select
            ariaLabel="Local model source"
            value={settings.localMode}
            onChange={(localMode) => update({ localMode })}
            options={[
              { value: "managed" as const, label: "Downloaded here", description: "OpenSuno downloads and runs the model for you." },
              { value: "external" as const, label: "Your own server", description: "An OpenAI compatible server like LM Studio, Ollama or llama.cpp." },
            ]}
          />
        </SettingsRow>

        {settings.localMode === "managed" ? (
          <>
            <div className="grid grid-cols-1 gap-3 pt-3 md:grid-cols-3">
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
                    onDownload={() => handleDownload(model.id, modelQuality)}
                    download={downloads.find((d) => d.id === `assist:${assistFileName(model.id, modelQuality)}`)}
                  />
                );
              })}
            </div>
            {info && (
              <div className="flex flex-col gap-2 pt-3">
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-medium text-foreground-primary">Quality</h3>
                  <p className="text-xs text-foreground-tertiary">Smaller files are faster and use less video memory.</p>
                </div>
                <QualityChips value={quality} onChange={(assistQuality) => update({ assistQuality })} options={info.qualities} />
              </div>
            )}
            <p className="text-xs text-foreground-tertiary pt-3">
              {assist.data?.loaded ? "Loaded, frees its memory after five minutes without use." : "Loads onto your GPU the first time a writing helper needs it."}
            </p>
          </>
        ) : (
          <>
            <SettingsRow title="Server address" body="Like http://127.0.0.1:1234/v1 for LM Studio. Save it, then load the model list.">
              <TextSetting
                ariaLabel="Local server address"
                maxLength={300}
                placeholder="http://127.0.0.1:1234/v1"
                className="w-72 font-mono text-xs"
                value={settings.localEndpoint}
                onCommit={(localEndpoint) => update({ localEndpoint })}
              />
            </SettingsRow>
            <SettingsRow title="API key" body="Only if your server asks for one. Stays on this computer.">
              <div className="relative flex items-center">
                <TextSetting
                  ariaLabel="Local server API key"
                  type={showLocalKey ? "text" : "password"}
                  maxLength={200}
                  placeholder="Paste your key"
                  className="w-72 pr-9 text-left font-mono text-xs"
                  value={settings.localApiKey}
                  onCommit={(localApiKey) => update({ localApiKey })}
                />
                <button
                  type="button"
                  onClick={() => setShowLocalKey((v) => !v)}
                  aria-label={showLocalKey ? "Hide key" : "Show key"}
                  className="absolute right-2.5 text-foreground-tertiary transition-colors hover:text-foreground-primary"
                >
                  {showLocalKey ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
                </button>
              </div>
            </SettingsRow>
            <SettingsRow title="Model" body="The name your server knows the model by.">
              {remoteModels.data?.models.length ? (
                <Select
                  ariaLabel="Local server model"
                  value={settings.localModel}
                  onChange={(localModel) => update({ localModel })}
                  options={remoteModels.data.models.map((model) => ({ value: model, label: model }))}
                />
              ) : (
                <TextSetting
                  ariaLabel="Local server model"
                  maxLength={200}
                  placeholder="model name"
                  className="w-72"
                  value={settings.localModel}
                  onCommit={(localModel) => update({ localModel })}
                />
              )}
            </SettingsRow>
            <div className="flex items-center gap-2 pt-3">
              <Button variant="tertiary" size="sm" disabled={remoteModels.isFetching} onClick={() => void remoteModels.refetch()} className="gap-1.5">
                {remoteModels.isFetching ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} strokeWidth={1.75} />}
                Load model list
              </Button>
              {remoteModels.error ? (
                <span className="text-xs text-accent-error">{remoteModels.error.message}</span>
              ) : remoteModels.data && remoteModels.data.models.length === 0 ? (
                <span className="text-xs text-foreground-tertiary">The server listed no models, type the name instead.</span>
              ) : null}
            </div>
          </>
        )}
      </SettingsSection>

      <SettingsSection title="Transcription model" body="Used when Transcription is set to Local models. The voice detector comes along automatically, and the writing helper model above turns the heard lines into sections.">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {whisperModels.map((model) => {
            const download = downloads.find((d) => d.id === `whisper:${model.file}`);
            return (
              <ModelCard
                key={model.id}
                title={model.label}
                blurb={model.blurb}
                meta={`${Math.round((model.sizeBytes / 1e9) * 10) / 10} GB`}
                selected={settings.whisperModel === model.id}
                installed={whisperInstalled.includes(model.id)}
                onClick={() => update({ whisperModel: model.id })}
                onDownload={() => handleWhisperDownload(model.id)}
                download={download}
              />
            );
          })}
        </div>
        <p className="text-xs text-foreground-tertiary pt-3">
          {vadInstalled ? "Voice detector ready, it keeps the transcription from inventing lines in instrumental parts." : "The voice detector downloads automatically with the model."}
        </p>
      </SettingsSection>

      <ResetButton
        title="Reset integrations?"
        description="This resets the writing helper providers and the local model setup. The Gemini key stays."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}