import { Link2, Pencil, Plus, Trash2, Unlink } from "lucide-react";
import { studioPresetGroups, type StudioPreset, type StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { applyPreset, say } from "../actions";
import { effectNames, linkPreset, myPresets, removePreset, unlinkPreset, type PresetChoice } from "../presets";
import { Browser } from "./browser";
import type { BrowserItem } from "./browser-card";

type Props = { track: StudioTrack; presets: PresetChoice[]; open: boolean; start: string; current?: string; onClose: () => void; onSave: () => void; onEdit: (preset: StudioPreset) => void; onShare: (preset: StudioPreset) => void };

const empty = { [myPresets]: "Presets you save show up here, and ones you add from a link. Add some effects to a track, then save them as a preset." };

export function PresetBrowser({ track, presets, open, start, current, onClose, onSave, onEdit, onShare }: Props) {
  const tell = (work: Promise<unknown>, done: string) => void work.then(() => toast.success(done), say);
  const own = (saved: StudioPreset): BrowserItem["menu"] => [
    { label: "Edit", icon: <Pencil />, onClick: () => onEdit(saved) },
    { label: "Share", icon: <Link2 />, onClick: () => void linkPreset(saved.id).then(onShare, say) },
    ...(saved.link ? [{ label: "Turn the link off", icon: <Unlink />, onClick: () => tell(unlinkPreset(saved.id), `The link to ${saved.name} is off`) }] : []),
    { type: "separator" },
    { label: "Delete", icon: <Trash2 />, danger: true, onClick: () => tell(removePreset(saved.id), `${saved.name} is deleted`) },
  ];
  const items = presets.map((p): BrowserItem => ({ key: p.key, name: p.name, blurb: p.saved ? p.saved.blurb : p.blurb, group: p.group, pick: () => applyPreset(track.id, p), ...(p.saved && { also: p.saved.group, tags: effectNames(p.saved.effects), badge: p.saved.link ? "Shared" : undefined, menu: own(p.saved) }) }));
  const any = track.effects.length > 0;
  return (
    <Browser
      open={open}
      onClose={onClose}
      title="Effect presets"
      current={current}
      start={start}
      pinned={[myPresets]}
      groups={[...studioPresetGroups]}
      empty={empty}
      items={items}
      action={
        <button type="button" disabled={!any} title={any ? "Save the effects on this track as a preset" : "Add some effects to the track first"} onClick={onSave} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-foreground-primary px-3.5 text-sm font-semibold text-ink-50 hover:bg-ink-800 disabled:opacity-40">
          <Plus size={15} strokeWidth={2.5} /> New preset
        </button>
      }
    />
  );
}
