import { useEffect, useState } from "react";
import type { Song, SongPatch } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { usePatchSong } from "./use-songs";

type Form = {
  title: string;
  caption: string;
  lyrics: string;
  instrumental: boolean;
  bpm: string;
  keyscale: string;
  timesignature: string;
  vocalLanguage: string;
};

const instrumentalTag = "[Instrumental]";

function fromSong(song: Song): Form {
  return {
    title: song.title,
    caption: song.caption,
    lyrics: song.lyrics === instrumentalTag ? "" : song.lyrics,
    instrumental: song.instrumental,
    bpm: song.bpm > 0 ? String(song.bpm) : "",
    keyscale: song.keyscale,
    timesignature: song.timesignature,
    vocalLanguage: song.vocalLanguage,
  };
}

function toPatch(form: Form, song: Song): SongPatch {
  const lyrics = form.instrumental ? instrumentalTag : form.lyrics.trim();
  const patch: SongPatch = {};
  const title = form.title.trim();
  if (title && title !== song.title) patch.title = title;
  if (form.caption.trim() !== song.caption) patch.caption = form.caption.trim();
  if (lyrics !== song.lyrics) patch.lyrics = lyrics;
  if (form.instrumental !== song.instrumental) patch.instrumental = form.instrumental;
  const bpm = Math.max(0, Math.min(400, Math.round(Number(form.bpm) || 0)));
  if (bpm !== song.bpm) patch.bpm = bpm;
  if (form.keyscale.trim() !== song.keyscale) patch.keyscale = form.keyscale.trim();
  if (form.timesignature.trim() !== song.timesignature) patch.timesignature = form.timesignature.trim();
  const lang = form.vocalLanguage.trim().toLowerCase();
  if (lang !== song.vocalLanguage) patch.vocalLanguage = lang;
  return patch;
}

export function EditDetailsDialog({ song, open, onOpenChange }: { song: Song; open: boolean; onOpenChange: (open: boolean) => void }) {
  const save = usePatchSong();
  const [form, setForm] = useState<Form>(() => fromSong(song));
  useEffect(() => {
    if (open) setForm(fromSong(song));
  }, [open, song]);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const patch = toPatch(form, song);
  const dirty = Object.keys(patch).length > 0;
  const submit = () => {
    if (!dirty) return onOpenChange(false);
    save.mutate(
      { id: song.id, patch },
      {
        onSuccess: () => {
          toast.success("Song details saved");
          onOpenChange(false);
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save the details"),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit details"
      description="These are what covers, remasters and extends of this song start from."
      className="max-w-xl"
      footer={
        <>
          <Button variant="secondary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={save.isPending || !form.title.trim()}>
            {save.isPending ? "Saving" : "Save"}
          </Button>
        </>
      }
    >
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto pr-1">
        <Field label="Title">
          <Input value={form.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="Song title" />
        </Field>
        <Field label="Styles" hint={`${form.caption.length}/2000`}>
          <Textarea value={form.caption} maxLength={2000} onChange={(e) => set({ caption: e.target.value })} placeholder="Genre, instruments, mood, vocal style" className="min-h-20" />
        </Field>
        <Field label="Lyrics" hint={form.instrumental ? "Instrumental" : `${form.lyrics.length}/7500`}>
          <Textarea value={form.lyrics} maxLength={7500} disabled={form.instrumental} onChange={(e) => set({ lyrics: e.target.value })} placeholder={form.instrumental ? instrumentalTag : "[Verse 1]\nAdd lyrics"} className="min-h-40 font-mono text-xs leading-5" />
        </Field>
        <label className="flex cursor-pointer items-center justify-between gap-6 rounded-xl bg-background-glass-thin px-3 py-2.5">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Instrumental</span>
            <span className="text-xs text-foreground-tertiary">No vocals, the lyrics above are ignored.</span>
          </span>
          <Switch checked={form.instrumental} onChange={(instrumental) => set({ instrumental })} label="Instrumental" />
        </label>
        <div className="grid grid-cols-4 gap-3">
          <Field label="Tempo">
            <Input inputMode="numeric" value={form.bpm} onChange={(e) => set({ bpm: e.target.value.replace(/[^\d]/g, "") })} placeholder="120" aria-label="Tempo in BPM" />
          </Field>
          <Field label="Key">
            <Input value={form.keyscale} maxLength={32} onChange={(e) => set({ keyscale: e.target.value })} placeholder="C major" />
          </Field>
          <Field label="Time sig">
            <Input value={form.timesignature} maxLength={8} onChange={(e) => set({ timesignature: e.target.value })} placeholder="4" aria-label="Time signature" />
          </Field>
          <Field label="Language">
            <Input value={form.vocalLanguage} maxLength={8} onChange={(e) => set({ vocalLanguage: e.target.value })} placeholder="en" aria-label="Lyrics language" />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
