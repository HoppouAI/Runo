import { AudioLines, Disc3, Sparkles, Upload } from "lucide-react";
import { Settings, maxClips, type UploadAnalysis } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { Select } from "@/components/ui/select";
import { NumberSetting, TextSetting } from "./setting-input";
import { OverrideRow } from "./override-row";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { ResetButton } from "./reset-button";
import { CoverSections } from "./cover-sections";
import { SectionSplit, type SplitItem } from "./section-split";

export function GeneralTab({ settings, update, pending }: TabProps) {
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...settings.advanced, ...patch } });

  const reset = () => {
    const d = Settings.parse({});
    update({
      clipsPerCreate: d.clipsPerCreate,
      vocalLanguage: d.vocalLanguage,
      extendSeconds: d.extendSeconds,
      mp3Bitrate: d.mp3Bitrate,
      uploadAnalysis: d.uploadAnalysis,
      normalizeUploads: d.normalizeUploads,
      playerVisualizer: d.playerVisualizer,
      advanced: { ...settings.advanced, seed: d.advanced.seed, useCotCaption: d.advanced.useCotCaption, coverKey: d.advanced.coverKey, coverTempo: d.advanced.coverTempo },
      yue2: { ...settings.yue2, cot: d.yue2.cot },
    });
    toast.success("Reset personal settings");
  };

  const creating = (
    <SettingsSection title="Creating" body="What a click on Create does by default.">
      <SettingsRow title="Songs per Create" body="How many variations each Create click makes.">
        <Select ariaLabel="Songs per create" value={String(settings.clipsPerCreate)} onChange={(v) => update({ clipsPerCreate: Number(v) })} options={Array.from({ length: maxClips }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
      </SettingsRow>
      <SettingsRow title="Lyrics language" body="Used when the composer writes the lyrics for you. Two letter code like en, es, ja. Leave empty to let the composer pick.">
        <TextSetting ariaLabel="Lyrics language" maxLength={8} placeholder="auto" value={settings.vocalLanguage} normalize={(v) => v.trim().toLowerCase()} onCommit={(vocalLanguage) => update({ vocalLanguage })} />
      </SettingsRow>
      <SettingsRow title="Extend length" body="Seconds added when you extend a song, 5 to 300.">
        <NumberSetting ariaLabel="Extend length in seconds" min={5} max={300} value={settings.extendSeconds} onCommit={(extendSeconds) => update({ extendSeconds })} />
      </SettingsRow>
      <SettingsRow title="MP3 quality" body="Bitrate for the playback files. Downloads can also be WAV.">
        <Select ariaLabel="MP3 bitrate" value={String(settings.mp3Bitrate) as "128" | "192" | "256" | "320"} onChange={(v) => update({ mp3Bitrate: Number(v) })} options={["128", "192", "256", "320"].map((n) => ({ value: n as "128" | "192" | "256" | "320", label: `${n} kbps` }))} />
      </SettingsRow>
      <OverrideRow
        title="Seed"
        body="A specific number reproduces the exact generation with the same prompt and model. A seed typed on the Create page wins over it."
        value={settings.advanced.seed}
        autoVal={-1}
        defaultVal={42}
        min={0}
        max={2147483647}
        className="w-32"
        onChange={(seed) => setAdv({ seed: Math.round(seed) })}
      />
      <ToggleRow title="Let the composer rewrite the style prompt" body="Expands short prompts into a richer description before generating." label="Rewrite style prompt" checked={settings.advanced.useCotCaption} onChange={(useCotCaption) => setAdv({ useCotCaption })} />
    </SettingsSection>
  );

  const uploads = (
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
      <ToggleRow
        title="Normalize audio"
        body="Turns uploads and YouTube imports that are mastered too loud down to a normal level so they do not clip, and brings quiet ones up a little. The upload choice and the YouTube window have the same switch."
        label="Normalize audio"
        checked={settings.normalizeUploads}
        onChange={(normalizeUploads) => update({ normalizeUploads })}
      />
    </SettingsSection>
  );

  const player = (
    <SettingsSection title="Player" body="How the player at the bottom of the page looks for you.">
      <ToggleRow
        title="Visualizer"
        body="A soft wave in the song's colors moves with the music behind the player bar. It only runs while something plays and stays off if your system asks for less motion."
        label="Show the visualizer behind the player"
        checked={settings.playerVisualizer}
        onChange={(playerVisualizer) => update({ playerVisualizer })}
      />
    </SettingsSection>
  );

  const items: SplitItem[] = [
    { id: "creating", label: "Creating", blurb: "What Create does", icon: Sparkles, panel: creating },
    { id: "uploads", label: "Uploads", blurb: "Audio and YouTube imports", icon: Upload, panel: uploads },
    { id: "covers", label: "Covers", blurb: "Tempo, key and planning", icon: Disc3, panel: <CoverSections settings={settings} update={update} /> },
    { id: "player", label: "Player", blurb: "The bar at the bottom", icon: AudioLines, panel: player },
  ];

  return (
    <div className="flex flex-col gap-8">
      <SectionSplit label="Personal" items={items} />
      <ResetButton
        title="Reset personal settings?"
        description="This puts everything on this page back to its default: songs per create, lyrics language, extend length, MP3 quality, the seed, the style prompt rewrite, the upload choice, Normalize audio, both cover switches, the planning and the visualizer."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
