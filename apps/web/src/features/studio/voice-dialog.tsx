import { useState } from "react";
import { ChevronDown, Loader2, WandSparkles } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultVoiceSettings, voiceClipMinutes, type StudioSplitStart, type StudioTrack, type StudioVoiceRequest, type VoiceModel, type VoiceSettings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useStemModels } from "@/features/stems/split-picker";
import { useVoiceModel, useVoiceModels } from "@/features/voice-models/use-voice-models";
import { VoiceField, VoiceSetupNotice } from "@/features/voice-models/voice-field";
import { PitchCard, SwitchKnob, VoiceKnobs } from "@/features/voice-models/voice-knobs";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { quietStorage } from "@/lib/quiet-storage";
import { say } from "./actions";
import { withVoice } from "./copy-track";
import { assetBuffer, holdStems, useAssets } from "./engine/assets";
import { assetSaved } from "./engine/uploads";
import { maxTracks } from "./split-doc";
import { cancelSplit } from "./splits";
import { useStudio } from "./studio-store";

const maxFiles = 20;

type Target = { trackId: string; ids: string[] };

export const useVoiceDialog = create<Target>(() => ({ trackId: "", ids: [] }));

const close = () => useVoiceDialog.setState({ trackId: "", ids: [] });

type Look = { voiceId: string | null; settings: VoiceSettings; dry: boolean; more: boolean };

const useLook = create<Look>()(persist((): Look => ({ voiceId: null, settings: defaultVoiceSettings, dry: false, more: false }), { name: "runo-studio-voice", version: 1, storage: quietStorage() }));

export function convertible(track: StudioTrack) {
  const { splitting } = useAssets.getState();
  return track.regions.filter((r) => r.kind === "audio" && r.assetId && !splitting[r.assetId]);
}

export function openVoiceDialog(track: StudioTrack, regionId?: string) {
  const { regionIds } = useStudio.getState();
  const all = convertible(track).map((r) => r.id);
  const picked = regionId && regionIds.includes(regionId) ? regionIds : regionId ? [regionId] : all;
  useVoiceDialog.setState({ trackId: track.id, ids: all.filter((id) => picked.includes(id)) });
}

async function convertTrack({ trackId, ids }: Target, voice: VoiceModel, settings: VoiceSettings, dry: boolean, mute: boolean) {
  const { doc, projectId } = useStudio.getState();
  const track = doc.tracks.find((t) => t.id === trackId);
  const assetIds = [...new Set(track?.regions.flatMap((r) => (r.assetId && ids.includes(r.id) ? [r.assetId] : [])) ?? [])];
  if (!track || assetIds.length === 0) throw new Error("Those clips are gone");
  if (doc.tracks.length >= maxTracks) throw new Error(`A project can have ${maxTracks} tracks, remove some first`);
  if (assetIds.length > maxFiles) throw new Error(`That is ${assetIds.length} different recordings, select up to ${maxFiles} clips and convert those`);
  const lengths = assetIds.map((id) => assetBuffer(id)?.duration ?? 0);
  if (lengths.some((s) => s > voiceClipMinutes * 60)) throw new Error(`One of these recordings is longer than ${voiceClipMinutes} minutes. Export the part you need and import it again`);
  await Promise.all(assetIds.map(assetSaved));
  const body: StudioVoiceRequest = { voiceId: voice.id, projectId, name: track.name.slice(0, 160), assetIds, seconds: lengths.reduce((a, b) => a + b, 0), dry, settings };
  const { jobId, stems } = await api.post<StudioSplitStart>("/studio/voice", body);
  if (useStudio.getState().projectId !== projectId) return void cancelSplit(jobId);
  const assets = new Map(assetIds.flatMap((id, i) => (stems[i] ? [[id, stems[i].assetId] as const] : [])));
  holdStems(jobId, [...assets.values()]);
  useStudio.getState().edit((now) => withVoice(now, { jobId, trackId, regionIds: ids, assets, name: `${track.name} (${voice.name})`, pitch: settings.pitch, mute }));
}

function VoiceForm({ target }: { target: Target }) {
  const { voiceId, settings, dry, more } = useLook();
  const track = useStudio((s) => s.doc.tracks.find((t) => t.id === target.trackId));
  const list = useVoiceModels();
  const voice = useVoiceModel(voiceId);
  const { dereverb } = useStemModels();
  const alone = !!track && track.regions.every((r) => target.ids.includes(r.id));
  const [mute, setMute] = useState(alone);
  const [busy, setBusy] = useState(false);
  const change = (patch: Partial<VoiceSettings>) => useLook.setState({ settings: { ...settings, ...patch } });
  const changed = dry || settings.index !== defaultVoiceSettings.index || settings.breath !== defaultVoiceSettings.breath || settings.seed >= 0 || settings.speaker > 0;
  const count = target.ids.length;

  const start = async () => {
    if (!voice) return;
    setBusy(true);
    try {
      const own = { ...settings, index: voice.indexed ? settings.index : 0, speaker: Math.min(settings.speaker, Math.max(0, voice.speakers.length - 1)) };
      await convertTrack(target, voice, own, dry && dereverb, mute);
      close();
    } catch (err) {
      say(err);
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && close()}
      title="Convert Voice"
      description={`${track?.name ?? "This track"}${alone ? "" : `, ${count} ${count === 1 ? "clip" : "clips"}`}`}
      className="max-h-[90dvh] max-w-lg"
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            Cancel
          </Button>
          <Button variant="aura" onClick={() => void start()} disabled={!voice || busy || list.data?.setup !== "ready"}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <WandSparkles size={16} strokeWidth={2} />}
            {voice || list.isPending ? "Convert" : "Pick a voice"}
          </Button>
        </>
      }
    >
      <div className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1">
        <VoiceSetupNotice />
        <VoiceField voiceId={voice?.id ?? null} onChange={(id) => useLook.setState({ voiceId: id })} />
        <PitchCard pitch={settings.pitch} onChange={(pitch) => change({ pitch })} fine={more} />
        <section className="flex flex-col rounded-2xl bg-background-fog-thin text-sm">
          <button type="button" aria-expanded={more} onClick={() => useLook.setState({ more: !more })} className="flex h-12 items-center gap-2 px-4 text-left outline-none focus-visible:underline">
            <ChevronDown size={16} strokeWidth={2} className={cn("transition-transform duration-200", !more && "-rotate-90")} />
            More Options
            {changed && !more && <span className="size-1.5 rounded-full bg-accent-brand" aria-label="Changed" />}
          </button>
          {more && (
            <div className="flex flex-col gap-1 px-2 pb-2">
              <VoiceKnobs settings={settings} onChange={change} voice={voice} />
              <SwitchKnob label="Remove Reverb First" hint="Echo and room sound confuse the conversion. Turn this on when the result sounds blurry or doubled" checked={dry} onChange={(on) => useLook.setState({ dry: on })} missing={dereverb ? "" : "Needs the reverb remover"} />
            </div>
          )}
        </section>
        <label className="flex items-center justify-between gap-4 px-1">
          <span className="flex flex-col">
            <span className="text-sm font-medium">Mute the original track</span>
            <span className="text-xs text-foreground-tertiary">{alone ? "Once the new voice is in, only that one plays." : "This track has other clips on it, they would be muted too."}</span>
          </span>
          <Switch checked={mute} onChange={setMute} label="Mute the original track" />
        </label>
        <p className="px-1 text-xs text-foreground-tertiary">The new track lands above this one with the same effects, pitch correction, volume and automation. Runo converts the plain recording, so your effects stay editable.</p>
      </div>
    </Dialog>
  );
}

export function StudioVoiceDialog() {
  const target = useVoiceDialog();
  return target.ids.length > 0 ? <VoiceForm key={target.ids.join()} target={target} /> : null;
}
