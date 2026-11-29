import { Settings, assistModelInfo, type AssistProvider, type CaptionProvider, type TranscribeProvider } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { ResearchSection } from "./research-section";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { useAssistState } from "./use-assist";

type Readiness = { hasKey: boolean; localReady: boolean; openaiReady: boolean; whisperReady: boolean; claudeReady: boolean };

const needs = (what: string) => `Needs ${what} on the Connections tab.`;

const providerOptions = ({ hasKey, localReady, openaiReady, claudeReady }: Readiness) => [
  { value: "engine" as AssistProvider, label: "Built in composer", description: "Runs on your GPU with the ACE-Step composer, no account needed." },
  { value: "gemini" as AssistProvider, label: "Gemini", description: hasKey ? "Follows your request much more closely." : needs("a Gemini key"), disabled: !hasKey },
  { value: "openai" as AssistProvider, label: "OpenAI", description: openaiReady ? "OpenAI in the cloud, or your own server." : needs("the OpenAI setup"), disabled: !openaiReady },
  { value: "anthropic" as AssistProvider, label: "Claude", description: claudeReady ? "Anthropic's Claude in the cloud, with your own API key." : needs("a Claude API key"), disabled: !claudeReady },
  { value: "local" as AssistProvider, label: "Local LLM", description: localReady ? "Runs right here on your machine, nothing leaves it." : needs("a local model"), disabled: !localReady },
];

const captionOptions = ({ hasKey }: Readiness) => [
  { value: "engine" as CaptionProvider, label: "Built in analysis", description: "The engine's own listen, quick but often vague." },
  { value: "gemini" as CaptionProvider, label: "Gemini", description: hasKey ? "Listens to the import and writes a proper style prompt." : needs("a Gemini key"), disabled: !hasKey },
];

const transcribeOptions = ({ hasKey, openaiReady, whisperReady }: Readiness) => [
  { value: "auto" as TranscribeProvider, label: "Automatic", description: "Gemini when a key is set, otherwise the built in analysis." },
  { value: "engine" as TranscribeProvider, label: "Built in analysis", description: "The engine's own guess, usually rough." },
  { value: "gemini" as TranscribeProvider, label: "Gemini", description: hasKey ? "Far better, and recognized songs get their real title." : needs("a Gemini key"), disabled: !hasKey },
  { value: "whisper" as TranscribeProvider, label: "Whisper", description: whisperReady ? "Whisper listens, nothing leaves your computer." : needs("the Whisper setup"), disabled: !whisperReady },
  { value: "openai" as TranscribeProvider, label: "OpenAI", description: openaiReady ? "OpenAI's transcription in the cloud, or your own server." : needs("the OpenAI setup"), disabled: !openaiReady },
];

export function HelpersTab({ settings, update, pending }: TabProps) {
  const assist = useAssistState();
  const hasKey = settings.geminiApiKey.trim().length > 0;
  const openaiReady = settings.openaiMode === "official" ? settings.openaiApiKey.trim().length > 0 : settings.openaiEndpoint.trim().length > 0 && settings.openaiModel.trim().length > 0;
  const whisperReady =
    settings.whisperMode === "server" ? settings.whisperEndpoint.trim().length > 0 && settings.whisperServerModel.trim().length > 0 : (assist.data?.whisperInstalled ?? []).includes(settings.whisperModel);
  const claudeReady = settings.anthropicApiKey.trim().length > 0 && settings.anthropicModel.trim().length > 0;
  const readiness = { hasKey, localReady: Boolean(assistModelInfo(settings.assistModel)), openaiReady, whisperReady, claudeReady };

  const reset = () => {
    const d = Settings.parse({});
    update({
      geminiOnlyImports: d.geminiOnlyImports,
      transcribeProvider: d.transcribeProvider,
      captionProvider: d.captionProvider,
      enhanceProvider: d.enhanceProvider,
      lyricsProvider: d.lyricsProvider,
      lyricsSearch: d.lyricsSearch,
      searxngUrl: d.searxngUrl,
      lyricsSearchSources: d.lyricsSearchSources,
    });
    toast.success("Reset AI helpers");
  };

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title="Imported songs" body="Who listens to songs people upload or pull in from YouTube. The same choices drive Retranscribe and Redescribe in Song Details.">
        <ToggleRow
          title="Gemini only"
          body={hasKey ? "Skips the engine's own listening step, which is what makes imports slow, and lets Gemini write the lyrics and the style description instead. Tempo, key and time signature stay blank. Overrides the two choices below." : "Add a Gemini key on the Connections tab first, without one the engine has to do the listening."}
          label="Gemini only imports"
          checked={settings.geminiOnlyImports}
          disabled={!hasKey}
          onChange={(geminiOnlyImports) => update({ geminiOnlyImports })}
        />
        <SettingsRow title="Lyrics" body="Automatic keeps the usual behavior: Gemini with a key, the built in analysis without one.">
          <Select ariaLabel="Transcription provider" value={settings.transcribeProvider} onChange={(transcribeProvider) => update({ transcribeProvider })} options={transcribeOptions(readiness)} />
        </SettingsRow>
        <SettingsRow title="Style description" body="Who writes the Styles text that covers, remasters and extends of the import start from.">
          <Select ariaLabel="Style description provider" value={settings.captionProvider} onChange={(captionProvider) => update({ captionProvider })} options={captionOptions(readiness)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Writing helpers" body="Who writes when someone presses Enhance on the Styles box or Write lyrics on the Lyrics box.">
        <SettingsRow title="Enhance style prompt" body="Turns a few words of style into a full description of the sound.">
          <Select ariaLabel="Enhance style prompt provider" value={settings.enhanceProvider} onChange={(enhanceProvider) => update({ enhanceProvider })} options={providerOptions(readiness)} />
        </SettingsRow>
        <SettingsRow title="Write lyrics" body="Writes full lyrics from a short request.">
          <Select ariaLabel="Write lyrics provider" value={settings.lyricsProvider} onChange={(lyricsProvider) => update({ lyricsProvider })} options={providerOptions(readiness)} />
        </SettingsRow>
      </SettingsSection>

      <ResearchSection settings={settings} update={update} />

      <ResetButton title="Reset AI helpers?" description="This resets who handles imports, the writing helpers and the lyrics search back to defaults. Keys and models on the Connections tab stay." onReset={reset} disabled={pending} />
    </div>
  );
}
