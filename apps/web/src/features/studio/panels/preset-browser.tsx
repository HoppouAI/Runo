import { Bookmark, EyeOff, Pencil, Plus, Trash2, Users } from "lucide-react";
import { studioPresetGroups, type StudioPreset, type StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { useIsStaff } from "@/features/auth/use-auth";
import { applyPreset, say } from "../actions";
import { changePreset, copyPreset, effectNames, myPresets, openShared, removePreset, sharedPresets, takeDownPreset, useSharedPresets, type PresetChoice } from "../presets";
import { Browser } from "./browser";
import type { BrowserItem } from "./browser-card";

type Props = { track: StudioTrack; presets: PresetChoice[]; open: boolean; start: string; current?: string; onClose: () => void; onSave: () => void; onEdit: (preset: StudioPreset) => void };

const empty = {
  [myPresets]: "Presets you save show up here. Add some effects to a track, then save them as a preset.",
  [sharedPresets]: "Nobody else has shared a preset yet. Turn on Share it when you save one, and everyone on this Runo can use it.",
};

export function PresetBrowser({ track, presets, open, start, current, onClose, onSave, onEdit }: Props) {
  const staff = useIsStaff();
  const shared = useSharedPresets(open);
  const tell = (work: Promise<unknown>, done: string) => void work.then(() => toast.success(done), say);
  const own = (saved: StudioPreset): BrowserItem["menu"] => [
    { label: "Edit", icon: <Pencil />, onClick: () => onEdit(saved) },
    saved.shared
      ? { label: "Stop sharing", icon: <EyeOff />, onClick: () => tell(changePreset(saved.id, { shared: false }), `${saved.name} is only yours again`) }
      : { label: "Share", icon: <Users />, onClick: () => tell(changePreset(saved.id, { shared: true }), `Everyone on this Runo can use ${saved.name} now`) },
    { type: "separator" },
    { label: "Delete", icon: <Trash2 />, danger: true, onClick: () => tell(removePreset(saved.id), `${saved.name} is deleted`) },
  ];
  const items: BrowserItem[] = [
    ...presets.map((p): BrowserItem => ({ key: p.key, name: p.name, blurb: p.saved ? p.saved.blurb : p.blurb, group: p.group, pick: () => applyPreset(track.id, p), ...(p.saved && { also: p.saved.group, tags: effectNames(p.saved.effects), badge: p.saved.shared ? "Shared" : undefined, menu: own(p.saved) }) })),
    ...shared.map((p): BrowserItem => ({
      key: p.id,
      name: p.name,
      blurb: p.blurb,
      group: sharedPresets,
      also: p.group,
      tags: effectNames(p.effects),
      by: p.by,
      pick: () => void openShared(p.id).then((preset) => applyPreset(track.id, preset), say),
      menu: [
        { label: "Add to My Presets", icon: <Bookmark />, onClick: () => void copyPreset(p.id).then((name) => toast.success(`${name} is in My Presets`), say) },
        ...(staff ? [{ label: "Take down", icon: <EyeOff />, danger: true, onClick: () => tell(takeDownPreset(p.id), `${p.name} is not shared anymore`) }] : []),
      ],
    })),
  ];
  const any = track.effects.length > 0;
  return (
    <Browser
      open={open}
      onClose={onClose}
      title="Effect presets"
      current={current}
      start={start}
      pinned={[myPresets, sharedPresets]}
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
