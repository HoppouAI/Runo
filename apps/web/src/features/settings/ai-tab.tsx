import { useState, type ReactNode } from "react";
import { Bot, Captions, Cpu, Globe, KeyRound, Mic, ScrollText, Sparkle, type LucideIcon } from "lucide-react";
import { Settings, assistModelInfo, assistQuality, lyricsSearchReady, type AssistProvider, type CaptionProvider, type TranscribeProvider } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useSetupState } from "@/features/setup/use-setup";
import { AgentSection } from "./agent-section";
import { ClaudeSection } from "./claude-section";
import { GeminiSection } from "./gemini-section";
import { LocalLlmSection } from "./local-llm-section";
import { LyricsAlignerSection } from "./lyrics-aligner-section";
import { OpenAiSection } from "./openai-section";
import { ResearchSection } from "./research-section";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { useAssistState, useDownloadWhisperModel } from "./use-assist";
import { WhisperSection } from "./whisper-section";

type Readiness = { gemini: boolean; local: boolean; openai: boolean; whisper: boolean; claude: boolean };

const needs = (what: string) => `Set up ${what} under Services below first.`;

const providerOptions = (r: Readiness, builtIn = "Runs on your GPU with the ACE-Step composer, no account needed.") => [
  { value: "engine" as AssistProvider, label: "Built in composer", description: builtIn },
  { value: "gemini" as AssistProvider, label: "Gemini", description: r.gemini ? "Follows your request much more closely." : needs("Gemini"), disabled: !r.gemini },
  { value: "openai" as AssistProvider, label: "OpenAI", description: r.openai ? "OpenAI in the cloud, or your own server." : needs("OpenAI"), disabled: !r.openai },
  { value: "anthropic" as AssistProvider, label: "Claude", description: r.claude ? "Anthropic's Claude in the cloud, with your own API key." : needs("Claude"), disabled: !r.claude },
  { value: "local" as AssistProvider, label: "Local LLM", description: r.local ? "Runs right here on your machine, nothing leaves it." : needs("a local model"), disabled: !r.local },
];

const captionOptions = (r: Readiness) => [
  { value: "engine" as CaptionProvider, label: "Built in analysis", description: "The engine's own listen, quick but often vague." },
  { value: "gemini" as CaptionProvider, label: "Gemini", description: r.gemini ? "Listens to the import and writes a proper style prompt." : needs("Gemini"), disabled: !r.gemini },
];

const transcribeOptions = (r: Readiness) => [
  { value: "auto" as TranscribeProvider, label: "Automatic", description: "Gemini when a key is set, otherwise the built in analysis." },
  { value: "engine" as TranscribeProvider, label: "Built in analysis", description: "The engine's own guess, usually rough." },
  { value: "gemini" as TranscribeProvider, label: "Gemini", description: r.gemini ? "Far better, and recognized songs get their real title." : needs("Gemini"), disabled: !r.gemini },
  { value: "whisper" as TranscribeProvider, label: "Whisper", description: r.whisper ? "Whisper listens, nothing leaves your computer." : needs("Whisper"), disabled: !r.whisper },
  { value: "openai" as TranscribeProvider, label: "OpenAI", description: r.openai ? "OpenAI's transcription in the cloud, or your own server." : needs("OpenAI"), disabled: !r.openai },
];

type ServiceId = "gemini" | "openai" | "claude" | "local" | "whisper" | "sync" | "agent" | "lookup";
type Service = { id: ServiceId; label: string; blurb: string; icon: LucideIcon; ready: boolean; status: string; panel: ReactNode };

function ServiceList({ services, open, onOpen }: { services: Service[]; open: ServiceId; onOpen: (id: ServiceId) => void }) {
  return (
    <div role="tablist" aria-label="Services" aria-orientation="vertical" className="grid grid-cols-1 gap-1 self-start rounded-2xl border border-border-primary bg-background-glass-thin p-1.5 sm:grid-cols-2 lg:sticky lg:top-36 lg:grid-cols-1">
      {services.map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={open === s.id}
          onClick={() => onOpen(s.id)}
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
            open === s.id ? "bg-background-fog-thick ring-1 ring-border-secondary" : "hover:bg-background-glass-thick",
          )}
        >
          <s.icon size={16} strokeWidth={1.85} className={cn("shrink-0", open === s.id ? "text-foreground-primary" : "text-foreground-tertiary")} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium text-foreground-primary">{s.label}</span>
            <span className="truncate text-[11px] text-foreground-tertiary">{s.blurb}</span>
          </span>
          <span className={cn("flex shrink-0 items-center gap-1.5 text-[11px]", s.ready ? "text-foreground-secondary" : "text-foreground-inactive")}>
            <span className={cn("size-1.5 rounded-full", s.ready ? "bg-accent-success" : "bg-foreground-inactive")} />
            {s.status}
          </span>
        </button>
      ))}
    </div>
  );
}

export function AiTab({ settings, update, pending }: TabProps) {
  const assist = useAssistState();
  const aligner = !!useSetupState().data?.lyricsAligner;
  const downloadWhisper = useDownloadWhisperModel();
  const [open, setOpen] = useState<ServiceId>("gemini");

  const info = assistModelInfo(settings.assistModel);
  const localInstalled = info ? (assist.data?.installed[info.id] ?? []).includes(assistQuality(info, settings.assistQuality)) : false;
  const r: Readiness = {
    gemini: settings.geminiApiKey.trim().length > 0,
    openai: settings.openaiMode === "official" ? settings.openaiApiKey.trim().length > 0 : settings.openaiEndpoint.trim().length > 0 && settings.openaiModel.trim().length > 0,
    claude: settings.anthropicApiKey.trim().length > 0 && settings.anthropicModel.trim().length > 0,
    whisper: settings.whisperMode === "server" ? settings.whisperEndpoint.trim().length > 0 && settings.whisperServerModel.trim().length > 0 : (assist.data?.whisperInstalled ?? []).includes(settings.whisperModel),
    local: Boolean(info),
  };
  const agentReady = settings.agentEndpoint.trim().length > 0 && settings.agentModel.trim().length > 0;
  const lookupReady = lyricsSearchReady(settings);
  const keyStatus = (ready: boolean) => (ready ? "Ready" : "Not set up");

  const downloadWhisperModel = (id: string) => downloadWhisper.mutate({ model: id }, { onSuccess: () => toast.success("Started downloading the Whisper model"), onError: (e) => toast.error(e.message) });

  const services: Service[] = [
    { id: "gemini", label: "Gemini", blurb: "Imports and writing", icon: Sparkle, ready: r.gemini, status: keyStatus(r.gemini), panel: <GeminiSection settings={settings} update={update} /> },
    { id: "openai", label: "OpenAI", blurb: "Cloud or your server", icon: Bot, ready: r.openai, status: keyStatus(r.openai), panel: <OpenAiSection settings={settings} update={update} /> },
    { id: "claude", label: "Claude", blurb: "Writing helpers", icon: KeyRound, ready: r.claude, status: keyStatus(r.claude), panel: <ClaudeSection settings={settings} update={update} /> },
    { id: "local", label: "Local LLM", blurb: "Writes on this PC", icon: Cpu, ready: localInstalled, status: keyStatus(localInstalled), panel: <LocalLlmSection settings={settings} update={update} assist={assist.data} /> },
    {
      id: "whisper",
      label: "Whisper",
      blurb: "Hears import lyrics",
      icon: Mic,
      ready: r.whisper,
      status: keyStatus(r.whisper),
      panel: <WhisperSection settings={settings} update={update} whisperInstalled={assist.data?.whisperInstalled ?? []} vadInstalled={assist.data?.vadInstalled ?? false} downloads={assist.data?.downloads ?? []} onDownload={downloadWhisperModel} />,
    },
    { id: "sync", label: "Lyric sync", blurb: "Times synced lyrics", icon: Captions, ready: aligner, status: aligner ? "Ready" : "Not installed", panel: <LyricsAlignerSection /> },
    { id: "agent", label: "Score agent", blurb: "Revise for YuE2", icon: ScrollText, ready: agentReady, status: keyStatus(agentReady), panel: <AgentSection settings={settings} update={update} /> },
    { id: "lookup", label: "Lyric lookup", blurb: "SearXNG search", icon: Globe, ready: lookupReady, status: lookupReady ? "On" : "Off", panel: <ResearchSection settings={settings} update={update} /> },
  ];
  const current = services.find((s) => s.id === open) ?? services[0]!;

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
    toast.success("Reset AI settings");
  };

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title="Imported songs" body="Who listens to songs people upload or pull in from YouTube. The same choices drive Retranscribe and Redescribe in Song Details.">
        <ToggleRow
          title="Gemini only"
          body={r.gemini ? "Skips the engine's own listening step, which is what makes imports slow, and lets Gemini write the lyrics and the style description instead. Tempo, key and time signature stay blank. Overrides the two choices below." : "Add a Gemini key under Services first, without one the engine has to do the listening."}
          label="Gemini only imports"
          checked={settings.geminiOnlyImports}
          disabled={!r.gemini}
          onChange={(geminiOnlyImports) => update({ geminiOnlyImports })}
        />
        <SettingsRow title="Lyrics" body="Automatic keeps the usual behavior: Gemini with a key, the built in analysis without one.">
          <Select ariaLabel="Transcription provider" value={settings.transcribeProvider} onChange={(transcribeProvider) => update({ transcribeProvider })} options={transcribeOptions(r)} />
        </SettingsRow>
        <SettingsRow title="Style description" body="Who writes the Styles text that covers, remasters and extends of the import start from.">
          <Select ariaLabel="Style description provider" value={settings.captionProvider} onChange={(captionProvider) => update({ captionProvider })} options={captionOptions(r)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Writing helpers" body="Who writes when someone presses Enhance on the Styles box or Write lyrics on the Lyrics box.">
        <SettingsRow title="Enhance style prompt" body="Turns a few words of style into a full description of the sound.">
          <Select ariaLabel="Enhance style prompt provider" value={settings.enhanceProvider} onChange={(enhanceProvider) => update({ enhanceProvider })} options={providerOptions(r, "Runs on your GPU with v1 Flash when it is installed, or the ACE-Step composer, no account needed.")} />
        </SettingsRow>
        <SettingsRow title="Write lyrics" body="Writes full lyrics from a short request.">
          <Select ariaLabel="Write lyrics provider" value={settings.lyricsProvider} onChange={(lyricsProvider) => update({ lyricsProvider })} options={providerOptions(r)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection plain title="Services" body="Keys, servers and local models the jobs above can use. Keys stay on this computer. Pick one on the left to set it up.">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <ServiceList services={services} open={current.id} onOpen={setOpen} />
          <div role="tabpanel" aria-label={current.label} className="min-w-0">
            {current.panel}
          </div>
        </div>
      </SettingsSection>

      <ResetButton
        title="Reset AI settings?"
        description="This resets who does each job, lyric lookup, and the OpenAI, Whisper and local model setup back to defaults. The Gemini and Claude keys and the score agent stay."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
