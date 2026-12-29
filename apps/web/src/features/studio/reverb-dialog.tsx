import { useState } from "react";
import { Loader2, Waves } from "lucide-react";
import { create } from "zustand";
import type { StudioDryRequest, StudioTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useStemModels } from "@/features/stems/split-picker";
import { say } from "./actions";
import { MuteOriginal } from "./mute-original";
import { noClips, pickClips, remake, useClips, type Clips } from "./remake";

const useReverbDialog = create<Clips>(() => noClips);

const close = () => useReverbDialog.setState(noClips);

export const openReverbDialog = (track: StudioTrack, regionId?: string) => useReverbDialog.setState(pickClips(track, regionId));

function ReverbForm({ clips }: { clips: Clips }) {
  const { alone, title } = useClips(clips);
  const { dereverb, loading } = useStemModels();
  const [keep, setKeep] = useState(false);
  const [mute, setMute] = useState(alone);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      await remake<StudioDryRequest>(clips, { kind: "dry", path: "/studio/dereverb", names: keep ? ["Dry", "Reverb"] : ["Dry"], mute }, { reverb: keep });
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
      title="Remove Reverb"
      description={title}
      className="max-w-lg"
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            Cancel
          </Button>
          <Button variant="aura" onClick={() => void start()} disabled={busy || !dereverb}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Waves size={16} strokeWidth={2} />}
            Remove Reverb
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {!dereverb && !loading && <p className="px-1 text-sm text-accent-warning">The reverb remover is not installed. Staff can download it in Settings, under Stem splitting.</p>}
        <label className="flex items-center justify-between gap-4 px-1">
          <span className="flex flex-col">
            <span className="text-sm font-medium">Keep the reverb on its own track</span>
            <span className="text-xs text-foreground-tertiary">Lets you turn the room back up a little later.</span>
          </span>
          <Switch checked={keep} onChange={setKeep} label="Keep the reverb on its own track" />
        </label>
        <MuteOriginal alone={alone} hint="Once the dry copy is in, only that one plays." checked={mute} onChange={setMute} />
        <p className="px-1 text-xs text-foreground-tertiary">Made for vocals. It takes the room and echo out of the recording itself, and the dry copy lands above this track with the same effects. Reverb you added in Effects stays, turn that off there.</p>
      </div>
    </Dialog>
  );
}

export function StudioReverbDialog() {
  const clips = useReverbDialog();
  return clips.ids.length > 0 ? <ReverbForm key={clips.ids.join()} clips={clips} /> : null;
}
