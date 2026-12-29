import { useState } from "react";
import type { Separator } from "@runo/shared";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { SmallChoice } from "@/features/stems/small-choice";
import { MissingModels, separators, SplitPicker, useSeparator, type SplitChoice } from "@/features/stems/split-picker";
import { say } from "./actions";
import { useAssets } from "./engine/assets";
import { findRegion } from "./model";
import { splitRegions, useSplitDialog, useSplitWatch } from "./splits";
import { useStudio } from "./studio-store";

const close = () => useSplitDialog.setState({ ids: [] });

function SplitForm({ ids }: { ids: string[] }) {
  const found = findRegion(useStudio.getState().doc, ids[0] ?? "");
  const alone = !!found && found.track.regions.every((r) => ids.includes(r.id));
  const [mute, setMute] = useState(alone);
  const [busy, setBusy] = useState(false);
  const usual = useSeparator();
  const [picked, setSeparator] = useState<Separator | null>(null);
  const separator = picked ?? usual;
  const start = async (choice: SplitChoice) => {
    setBusy(true);
    try {
      await splitRegions(ids, choice, mute);
      close();
    } catch (err) {
      say(err);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title="Split Into Stems" description={`${ids.length > 1 ? `${ids.length} clips of ` : ""}${found?.region.name ?? "This clip"}`} className="max-w-xl">
      <div className="rounded-xl bg-background-glass-thin p-4">
        <SmallChoice label="Separate with" value={separator} options={separators} onChange={setSeparator} />
        <SplitPicker busy={busy} action="Split" separator={separator} onSplit={(choice) => void start(choice)} />
      </div>
      <label className="flex items-center justify-between gap-4 px-1">
        <span className="flex flex-col">
          <span className="text-sm font-medium">Mute the original track</span>
          <span className="text-xs text-foreground-tertiary">{alone ? "Keeps the song from playing twice once the stems start coming in." : "This track has other clips on it, they would be muted too."}</span>
        </span>
        <Switch checked={mute} onChange={setMute} label="Mute the original track" />
      </label>
      <MissingModels separator={separator} />
    </Dialog>
  );
}

function Watch() {
  useSplitWatch();
  return null;
}

export function StudioSplits() {
  const ids = useSplitDialog((s) => s.ids);
  const waiting = useAssets((s) => Object.keys(s.splitting).length > 0);
  return (
    <>
      {ids.length > 0 && <SplitForm key={ids.join()} ids={ids} />}
      {waiting && <Watch />}
    </>
  );
}
