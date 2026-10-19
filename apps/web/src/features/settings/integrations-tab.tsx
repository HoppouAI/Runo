import { useState } from "react";
import { ExternalLink, Eye, EyeOff } from "lucide-react";
import { assistFileName, assistModelInfo, assistModels, assistQuality, assistSizeGb, Settings, type AssistProvider, type CaptionProvider, type TranscribeProvider } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { QualityChips } from "@/features/setup/choices";
import { TextSetting } from "./setting-input";
import { ModelCard } from "./model-card";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection } from "./settings-section";
import { useAssistState, useDownloadAssistModel, useDownloadWhisperModel } from "./use-assist";
import { OpenAiSection } from "./openai-section";
import { AgentSection } from "./agent-section";
import { WhisperSection } from "./whisper-section";
import { ResearchSection } from "./research-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

type Readiness = { hasKey: boolean; localReady: boolean; openaiReady: boolean };

const providerOptions = ({ hasKey, localReady, openaiReady }: Readiness) => [
  { value: "engine" as AssistProvider, label: "Built in composer", description: "Runs on your GPU with the ACE-Step composer, no account needed." },
  { value: "gemini" as AssistProvider, label: "Gemini", description: hasKey ? "Follows your request much more closely." : "Needs a Gemini API key below.", disabled: !hasKey },
  { value: "openai" as AssistProvider, label: "OpenAI", description: openaiReady ? "OpenAI in the cloud, or your own server below." : "Needs the OpenAI setup below.", disabled: !openaiReady },
  { value: "local" as AssistProvider, label: "Local LLM", description: localReady ? "Runs right here on your machine, nothing leaves it." : "Needs the local model below.", disabled: !localReady },
];

const captionOptions = ({ hasKey }: Readiness) => [
  { value: "engine" as CaptionProvider, label: "Built in analysis", description: "The engine's own listen, quick but often vague." },
  { value: "gemini" as CaptionProvider, label: "Gemini", description: hasKey ? "Listens to the import and writes a proper style prompt." : "Needs a Gemini API key below.", disabled: !hasKey },
];

const transcribeOptions = ({ hasKey, openaiReady, whisperReady }: Readiness & { whisperReady: boolean }) => [
  { value: "auto" as TranscribeProvider, label: "Automatic", description: "Gemini when a key is set, otherwise the built in analysis." },
  { value: "engine" as TranscribeProvider, label: "Built in analysis", description: "The engine's own guess, usually rough." },
  { value: "gemini" as TranscribeProvider, label: "Gemini", description: hasKey ? "Far better, and recognized songs get their real title." : "Needs a Gemini API key below.", disabled: !hasKey },
  { value: "whisper" as TranscribeProvider, label: "Whisper", description: whisperReady ? "Whisper listens, nothing leaves your computer." : "Needs the Whisper setup below.", disabled: !whisperReady },
  { value: "openai" as TranscribeProvider, label: "OpenAI", description: openaiReady ? "OpenAI's transcription in the cloud, or your own server." : "Needs the OpenAI setup below.", disabled: !openaiReady },
];

export function IntegrationsTab({ settings, update, pending }: Props) {
  const [showKey, setShowKey] = useState(false);
  const assist = useAssistState();
  const downloadModel = useDownloadAssistModel();
  const downloadWhisper = useDownloadWhisperModel();

  const hasKey = settings.geminiApiKey.trim().length > 0;
  const info = assistModelInfo(settings.assistModel);
  const quality = info ? assistQuality(info, settings.assistQuality) : "";
  const installed = assist.data?.installed ?? {};
  const downloads = assist.data?.downloads ?? [];
  const openaiReady =
    settings.openaiMode === "official" ? settings.openaiApiKey.trim().length > 0 : settings.openaiEndpoint.trim().length > 0 && settings.openaiModel.trim().length > 0;
  const whisperReady =
    settings.whisperMode === "server"
      ? settings.whisperEndpoint.trim().length > 0 && settings.whisperServerModel.trim().length > 0
      : (assist.data?.whisperInstalled ?? []).includes(settings.whisperModel);
  const readiness = { hasKey, localReady: Boolean(info), openaiReady, whisperReady };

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
        onSuccess: () => toast.success("Started downloading the Whisper model"),
        onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
      },
    );
  };

  const reset = () => {
    const d = Settings.parse({});
    update({
      geminiOnlyImports: d.geminiOnlyImports,
      transcribeProvider: d.transcribeProvider,
      captionProvider: d.captionProvider,
      lyricsSearch: d.lyricsSearch,
      searxngUrl: d.searxngUrl,
      lyricsSearchSources: d.lyricsSearchSources,
      whisperModel: d.whisperModel,
      whisperMode: d.whisperMode,
      whisperEndpoint: d.whisperEndpoint,
      whisperApiKey: d.whisperApiKey,
      whisperServerModel: d.whisperServerModel,
      enhanceProvider: d.enhanceProvider,
      lyricsProvider: d.lyricsProvider,
      openaiMode: d.openaiMode,
      openaiApiKey: d.openaiApiKey,
      openaiEndpoint: d.openaiEndpoint,
      openaiModel: d.openaiModel,
      openaiTranscribeModel: d.openaiTranscribeModel,
      assistModel: d.assistModel,
      assistQuality: d.assistQuality,
    });
    toast.success("Reset integrations");
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="Imported songs" body="Who listens to songs you upload or pull in from YouTube. The same choices drive Retranscribe and Redescribe in Song Details.">
        <SwitchRow
          title="Gemini only"
          body={settings.geminiApiKey.trim() ? "Skips the engine's own listening step, which is what makes imports slow, and lets Gemini write the lyrics and the style description instead. Tempo, key and time signature stay blank. Overrides the two choices below." : "Add a Gemini API key under Gemini below first, without one the engine has to do the listening."}
          label="Gemini only imports"
          checked={settings.geminiOnlyImports}
          disabled={!settings.geminiApiKey.trim()}
          onChange={(geminiOnlyImports) => update({ geminiOnlyImports })}
        />
        <SettingsRow title="Lyrics" body="Automatic keeps the usual behavior: Gemini with a key, the built in analysis without one.">
          <Select
            ariaLabel="Transcription provider"
            value={settings.transcribeProvider}
            onChange={(transcribeProvider) => update({ transcribeProvider })}
            options={transcribeOptions(readiness)}
          />
        </SettingsRow>
        <SettingsRow title="Style description" body="Who writes the Styles text that covers, remasters and extends of the import start from.">
          <Select
            ariaLabel="Style description provider"
            value={settings.captionProvider}
            onChange={(captionProvider) => update({ captionProvider })}
            options={captionOptions(readiness)}
          />
        </SettingsRow>
      </SettingsSection>

      <ResearchSection settings={settings} update={update} />

      <SettingsSection title="Writing helpers" body="Who writes for you when you press Enhance on the Styles box or Write lyrics on the Lyrics box.">
        <SettingsRow title="Enhance style prompt" body="Turns a few words of style into a full description of the sound.">
          <Select
            ariaLabel="Enhance style prompt provider"
            value={settings.enhanceProvider}
            onChange={(enhanceProvider) => update({ enhanceProvider })}
            options={providerOptions(readiness)}
          />
        </SettingsRow>
        <SettingsRow title="Write lyrics" body="Writes full lyrics from a short request.">
          <Select
            ariaLabel="Write lyrics provider"
            value={settings.lyricsProvider}
            onChange={(lyricsProvider) => update({ lyricsProvider })}
            options={providerOptions(readiness)}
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

      <OpenAiSection settings={settings} update={update} />

      <AgentSection settings={settings} update={update} />

      <SettingsSection title="Local LLM" body="A language model that runs right here for the writing helpers. Nothing leaves your computer.">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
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
      </SettingsSection>

      <WhisperSection
        settings={settings}
        update={update}
        whisperInstalled={assist.data?.whisperInstalled ?? []}
        vadInstalled={assist.data?.vadInstalled ?? false}
        downloads={downloads}
        onDownload={handleWhisperDownload}
      />

      <ResetButton
        title="Reset integrations?"
        description="This resets the provider choices and the OpenAI, Whisper and local writing helper setup. The Gemini key stays."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}