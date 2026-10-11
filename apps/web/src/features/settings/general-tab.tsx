import { Settings, maxClips, type UploadAnalysis } from "@opensuno/shared";
import { toast } from "@/components/ui/toaster";
import { Select } from "@/components/ui/select";
import { SwitchRow } from "@/components/ui/switch";
import { NumberSetting, TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";
import { ResetButton } from "./reset-button";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

export function GeneralTab({ settings, update, pending }: Props) {
  const reset = () => {
    const d = Settings.parse({});
    update({
      clipsPerCreate: d.clipsPerCreate,
      vocalLanguage: d.vocalLanguage,
      extendSeconds: d.extendSeconds,
      mp3Bitrate: d.mp3Bitrate,
      uploadAnalysis: d.uploadAnalysis,
      normalizeUploads: d.normalizeUploads,
    });
    toast.success("Reset general settings");
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="Creating" body="Defaults for the Create page.">
        <SettingsRow title="Songs per Create" body="How many variations each Create click makes.">
          <Select
            ariaLabel="Songs per create"
            value={String(settings.clipsPerCreate)}
            onChange={(v) => update({ clipsPerCreate: Number(v) })}
            options={Array.from({ length: maxClips }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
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

      <SettingsSection title="Uploads" body="What happens when you upload audio or import from YouTube.">
        <SettingsRow title="When uploading audio" body="Processing listens to the song to fill in the lyrics, tempo, key and a description. Skipping it just converts the audio so it is ready right away.">
          <Select
            ariaLabel="When uploading audio"
            value={settings.uploadAnalysis}
            onChange={(uploadAnalysis: UploadAnalysis) => update({ uploadAnalysis })}
            options={[
              { value: "ask", label: "Ask every time" },
              { value: "full", label: "Always process" },
              { value: "skip", label: "Always skip" },
            ]}
          />
        </SettingsRow>
        <SwitchRow
          title="Normalize audio"
          body="Turns uploads and YouTube imports that are mastered too loud down to a normal level so they do not clip, and brings quiet ones up a little. The upload choice and the YouTube window have the same switch."
          label="Normalize audio"
          checked={settings.normalizeUploads}
          onChange={(normalizeUploads) => update({ normalizeUploads })}
        />
      </SettingsSection>

      <ResetButton
        title="Reset general settings?"
        description="This resets songs per create, lyrics language, extend length, MP3 quality, the upload choice and Normalize audio back to default values."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}