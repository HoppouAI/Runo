import { useState, type FormEvent } from "react";
import { studioPresetGroups, type StudioPreset, type StudioPresetSave, type StudioTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { say } from "../actions";
import { changePreset, linkPreset, presetGroupFor, presetOf, savePreset } from "../presets";
import { useStudio } from "../studio-store";

type Props = { track: StudioTrack; mine: StudioPreset[]; edit?: StudioPreset; close: () => void; onShare: (preset: StudioPreset) => void };

export function PresetDialog({ track, mine, edit, close, onShare }: Props) {
  const [name, setName] = useState(edit?.name ?? track.presetName);
  const [typed, setTyped] = useState<Partial<Pick<StudioPresetSave, "blurb" | "group">>>({});
  const [share, setShare] = useState(false);
  const [saving, setSaving] = useState(false);
  const same = mine.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  const old = edit ?? same;
  const taken = !!edit && !!same && same.id !== edit.id;
  const about = { blurb: old?.blurb ?? "", group: old ? old.group : presetGroupFor(track), ...typed };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving || taken) return;
    setSaving(true);
    try {
      if (edit) await changePreset(edit.id, { name: name.trim(), ...about });
      else {
        const preset = presetOf(name, track.effects, about);
        const saved = await savePreset(preset);
        useStudio.getState().editTrack(track.id, { presetName: preset.name });
        if (share) return onShare(await linkPreset(saved.id));
      }
      toast.success(`Saved ${name.trim()}`);
      close();
    } catch (err) {
      say(err);
      setSaving(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title={edit ? "Edit preset" : "Save preset"} description={edit ? "To change the effects in it, save a track under the same name." : "Keeps these effects and their settings, so you can use them on any track in any project."}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
        <Field label="Name">
          <Input autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} />
        </Field>
        <Field label="Description" hint="Optional">
          <Input maxLength={80} value={about.blurb} onChange={(e) => setTyped({ ...typed, blurb: e.target.value })} placeholder="What it sounds like" />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Made for</span>
          <Select ariaLabel="Made for" value={about.group || "Anything"} options={["Anything" as const, ...studioPresetGroups].map((g) => ({ value: g, label: g }))} onChange={(g) => setTyped({ ...typed, group: g === "Anything" ? "" : g })} />
        </div>
        {!edit && <SwitchRow label="Share this preset" title="Share it" body="Gives you a link to send. Only people who open it can add the preset." checked={share} onChange={setShare} />}
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs text-foreground-tertiary">{taken ? "You already have a preset with that name." : old && !edit ? `Replaces your ${old.name} preset.` : ""}</span>
          <Button type="submit" variant="primary" disabled={!name.trim() || saving || taken}>
            {old && !edit ? "Replace" : "Save"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
