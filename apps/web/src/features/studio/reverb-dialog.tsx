import { useState } from "react";
import { Loader2, Waves } from "lucide-react";
import { create } from "zustand";
import { removeInfo, removeKinds, type RemoveKind, type StudioDryRequest, type StudioTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { useStemModels } from "@/features/stems/split-picker";
import { say } from "./actions";
import { MuteOriginal } from "./mute-original";
import { noClips, pickClips, remake, useClips, type Clips } from "./remake";

const useReverbDialog = create<Clips>(() => noClips);

const close = () => useReverbDialog.setState(noClips);

export const openReverbDialog = (track: StudioTrack, regionId?: string) => useReverbDialog.setState(pickClips(track, regionId));

function KindRow({ kind, picked, ready, onPick }: { kind: RemoveKind; picked: boolean; ready: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={picked}
      disabled={!ready}
      onClick={onPick}
      className={cn("flex items-start gap-3 rounded-xl px-3.5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60 disabled:opacity-40", picked ? "bg-background-fog-thick" : "enabled:hover:bg-background-glass-thin")}
    >
      <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border", picked ? "border-accent-brand" : "border-foreground-inactive")}>{picked && <span className="size-2 rounded-full bg-accent-brand" />}</span>
      <span className="flex flex-col">
        <span className="text-sm font-medium">{removeInfo[kind].label}</span>
        <span className="text-xs text-foreground-tertiary">{ready ? removeInfo[kind].hint : "Not installed. Staff can download it in Settings, under Stem splitting"}</span>
      </span>
    </button>
  );
}

function ReverbForm({ clips }: { clips: Clips }) {
  const { alone, title } = useClips(clips);
  const { removes, loading } = useStemModels();
  const [wanted, setWanted] = useState<RemoveKind>("reverb");
  const [keep, setKeep] = useState(false);
  const [mute, setMute] = useState(alone);
  const [busy, setBusy] = useState(false);
  const kind = removes[wanted] ? wanted : removeKinds.find((k) => removes[k]);
  const { label, kept, gone } = removeInfo[kind ?? "reverb"];
  const taken = `Keep the ${gone.toLowerCase()} on its own track`;

  const start = async () => {
    if (!kind) return;
    setBusy(true);
    try {
      await remake<StudioDryRequest>(clips, { kind: "dry", path: "/studio/dereverb", names: keep ? [kept, gone] : [kept], mute }, { reverb: keep, remove: kind });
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
      title="Remove Reverb and Echo"
      description={title}
      className="max-w-lg"
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            Cancel
          </Button>
          <Button variant="aura" onClick={() => void start()} disabled={busy || !kind}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Waves size={16} strokeWidth={2} />}
            {label}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div role="radiogroup" aria-label="What to remove" className="flex flex-col gap-1">
          {removeKinds.map((k) => (
            <KindRow key={k} kind={k} picked={k === kind} ready={loading || removes[k]} onPick={() => setWanted(k)} />
          ))}
        </div>
        <label className="flex items-center justify-between gap-4 px-1">
          <span className="flex flex-col">
            <span className="text-sm font-medium">{taken}</span>
            <span className="text-xs text-foreground-tertiary">Lets you turn it back up a little later.</span>
          </span>
          <Switch checked={keep} onChange={setKeep} label={taken} />
        </label>
        <MuteOriginal alone={alone} hint="Once the clean copy is in, only that one plays." checked={mute} onChange={setMute} />
        <p className="px-1 text-xs text-foreground-tertiary">Made for vocals. It works on the recording itself, and the clean copy lands above this track with the same effects. What you added in Effects stays, turn that off there.</p>
      </div>
    </Dialog>
  );
}

export function StudioReverbDialog() {
  const clips = useReverbDialog();
  return clips.ids.length > 0 ? <ReverbForm key={clips.ids.join()} clips={clips} /> : null;
}
