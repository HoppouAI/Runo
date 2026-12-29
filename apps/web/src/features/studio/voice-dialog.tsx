import { useState } from "react";
import { ChevronDown, Loader2, WandSparkles } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultVoiceSettings, fitVoice, voiceTuned, type StudioTrack, type StudioVoiceRequest, type VoiceSettings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useStemModels } from "@/features/stems/split-picker";
import { useVoiceModel, useVoiceModels } from "@/features/voice-models/use-voice-models";
import { keptSettings } from "@/features/voice-models/voice-store";
import { useRvcLacks, VoiceField, VoiceSetupNotice } from "@/features/voice-models/voice-field";
import { PitchCard, SwitchKnob, VoiceKnobs } from "@/features/voice-models/voice-knobs";
import { cn } from "@/lib/cn";
import { quietStorage } from "@/lib/quiet-storage";
import { say } from "./actions";
import { MuteOriginal } from "./mute-original";
import { noClips, pickClips, remake, useClips, type Clips } from "./remake";

const useVoiceDialog = create<Clips>(() => noClips);

const close = () => useVoiceDialog.setState(noClips);

export const openVoiceDialog = (track: StudioTrack, regionId?: string) => useVoiceDialog.setState(pickClips(track, regionId));

type Look = { voiceId: string | null; settings: VoiceSettings; dry: boolean; more: boolean };

const useLook = create<Look>()(persist((): Look => ({ voiceId: null, settings: defaultVoiceSettings, dry: false, more: false }), { name: "runo-studio-voice", version: 1, storage: quietStorage(), merge: keptSettings }));

function VoiceForm({ clips }: { clips: Clips }) {
  const { voiceId, settings, dry, more } = useLook();
  const { alone, title } = useClips(clips);
  const list = useVoiceModels();
  const voice = useVoiceModel(voiceId);
  const lacks = useRvcLacks(voice);
  const { dereverb } = useStemModels();
  const [mute, setMute] = useState(alone);
  const [busy, setBusy] = useState(false);
  const change = (patch: Partial<VoiceSettings>) => useLook.setState({ settings: { ...settings, ...patch } });
  const changed = dry || voiceTuned(settings);

  const start = async () => {
    if (!voice) return;
    setBusy(true);
    try {
      await remake<StudioVoiceRequest>(clips, { kind: "voice", path: "/studio/voice", names: [voice.name], pitch: settings.pitch, mute }, { voiceId: voice.id, dry: dry && dereverb, settings: fitVoice(settings, voice) });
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
      description={title}
      className="max-h-[90dvh] max-w-lg"
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            Cancel
          </Button>
          <Button variant="aura" onClick={() => void start()} disabled={!voice || busy || lacks || list.data?.setup !== "ready"}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <WandSparkles size={16} strokeWidth={2} />}
            {voice || list.isPending ? "Convert" : "Pick a voice"}
          </Button>
        </>
      }
    >
      <div className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1">
        <VoiceSetupNotice voice={voice} />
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
        <MuteOriginal alone={alone} hint="Once the new voice is in, only that one plays." checked={mute} onChange={setMute} />
        <p className="px-1 text-xs text-foreground-tertiary">The new track lands above this one with the same effects, pitch correction, volume and automation. Runo converts the plain recording, so your effects stay editable.</p>
      </div>
    </Dialog>
  );
}

export function StudioVoiceDialog() {
  const clips = useVoiceDialog();
  return clips.ids.length > 0 ? <VoiceForm key={clips.ids.join()} clips={clips} /> : null;
}
