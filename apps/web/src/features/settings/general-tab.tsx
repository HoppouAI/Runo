import { Settings, type AssistProvider } from "@opensuno/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { NumberSetting, TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";
import { ResetButton } from "./reset-button";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

const providerOptions = (hasKey: boolean) => [
  { value: "engine" as AssistProvider, label: "Built in composer", description: "Runs on your GPU with the ACE-Step composer, no account needed." },
  { value: "gemini" as AssistProvider, label: "Gemini", description: hasKey ? "Follows your request much more closely." : "Needs a Gemini API key on the Integrations tab.", disabled: !hasKey },
];

export function GeneralTab({ settings, update, pending }: Props) {
  const hasKey = settings.geminiApiKey.trim().length > 0;
  const reset = () => {
    const d = Settings.parse({});
    update({
      clipsPerCreate: d.clipsPerCreate,
      vocalLanguage: d.vocalLanguage,
      extendSeconds: d.extendSeconds,
      mp3Bitrate: d.mp3Bitrate,
      enhanceProvider: d.enhanceProvider,
      lyricsProvider: d.lyricsProvider,
    });
    toast.success("Reset general settings");
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="Creating" body="Defaults for the Create page.">
        <SettingsRow title="Songs per Create" body="How many variations each Create click makes.">
          <Select
            ariaLabel="Songs per create"
            value={String(settings.clipsPerCreate) as "1" | "2" | "3" | "4"}
            onChange={(v) => update({ clipsPerCreate: Number(v) })}
            options={["1", "2", "3", "4"].map((n) => ({ value: n as "1" | "2" | "3" | "4", label: n }))}
          />
        </SettingsRow>
        <SettingsRow
          title="Lyrics language"
          body="Used when the composer writes the lyrics for you. Two letter code like en, es, ja. Leave empty to let the composer pick."
        >
          <TextSetting
            ariaLabel="Lyrics language"
            maxLength={8}
            placeholder="auto"
            value={settings.vocalLanguage}
            normalize={(v) => v.trim().toLowerCase()}
            onCommit={(vocalLanguage) => update({ vocalLanguage })}
          />
        </SettingsRow>
        <SettingsRow title="Extend length" body="Seconds added when you extend a song, 5 to 300.">
          <NumberSetting
            ariaLabel="Extend length in seconds"
            min={5}
            max={300}
            value={settings.extendSeconds}
            onCommit={(extendSeconds) => update({ extendSeconds })}
          />
        </SettingsRow>
        <SettingsRow title="MP3 quality" body="Bitrate for the playback files. Downloads can also be WAV.">
          <Select
            ariaLabel="MP3 bitrate"
            value={String(settings.mp3Bitrate) as "128" | "192" | "256" | "320"}
            onChange={(v) => update({ mp3Bitrate: Number(v) })}
            options={["128", "192", "256", "320"].map((n) => ({ value: n as "128" | "192" | "256" | "320", label: `${n} kbps` }))}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Writing helpers" body="Who writes for you when you press Enhance on the Styles box or Write lyrics on the Lyrics box. The built in composer runs locally and takes a few seconds. Gemini is faster, sticks to what you asked for, and needs a key on the Integrations tab.">
        <SettingsRow title="Enhance style prompt" body="Turns a few words of style into a full description of the sound.">
          <Select ariaLabel="Enhance style prompt provider" value={settings.enhanceProvider} onChange={(enhanceProvider) => update({ enhanceProvider })} options={providerOptions(hasKey)} />
        </SettingsRow>
        <SettingsRow title="Write lyrics" body="Writes full lyrics from a short request.">
          <Select ariaLabel="Write lyrics provider" value={settings.lyricsProvider} onChange={(lyricsProvider) => update({ lyricsProvider })} options={providerOptions(hasKey)} />
        </SettingsRow>
      </SettingsSection>

      <ResetButton
        title="Reset general settings?"
        description="This resets songs per create, lyrics language, extend length, MP3 quality and the writing helpers back to default values."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
