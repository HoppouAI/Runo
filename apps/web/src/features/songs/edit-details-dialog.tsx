import { useEffect, useState } from "react";
import { Loader2, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import type { Song, SongPatch, SongSummary } from "@runo/shared";
import { canReencode, captionWriter, transcriptionProvider } from "@runo/shared";
import { vaeTitle } from "@/features/settings/vae-section";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { useSettings } from "@/features/setup/use-setup";
import { useDescribeSong, useFullSong, usePatchSong, useReencodeSong, useTranscribeSong } from "./use-songs";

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

export function EditDetailsDialog({ song, open, onOpenChange }: { song: SongSummary | Song; open: boolean; onOpenChange: (open: boolean) => void }) {
  const full = useFullSong(song, open);
  return full ? <EditDetailsForm song={full} open={open} onOpenChange={onOpenChange} /> : null;
}

function EditDetailsForm({ song, open, onOpenChange }: { song: Song; open: boolean; onOpenChange: (open: boolean) => void }) {
  const save = usePatchSong();
  const transcribe = useTranscribeSong();
  const describe = useDescribeSong();
  const settings = useSettings();
  const provider = settings.data ? transcriptionProvider(settings.data) : "engine";
  const writer = settings.data ? captionWriter(settings.data) : "engine";
  const listener = writer === "flash" ? "ACE Music Flash" : "Gemini";
  const canTranscribe = song.status === "done" && !transcribe.isPending;
  const canDescribe = song.status === "done" && !describe.isPending;
  const reencode = useReencodeSong();
  const encoding = reencode.isPending || (song.status !== "done" && song.status !== "failed" && song.status !== "cancelled");
  const canEncode = song.status === "done" && !reencode.isPending;
  const decoder = vaeTitle(settings.data?.vaeModel ?? "");
  const [form, setForm] = useState<Form>(() => fromSong(song));
  useEffect(() => {
    if (open) setForm(fromSong(song));
  }, [open, song]);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const patch = toPatch(form, song);
  const dirty = Object.keys(patch).length > 0;

  const retranscribe = () => {
    if (provider === "engine") {
      toast.error(settings.data?.transcribeProvider === "engine" ? "Set Lyrics to Gemini or Whisper in Settings under AI first" : "Add a Gemini key or set up Whisper in Settings under AI first");
      return;
    }
    transcribe.mutate(song.id, {
      onSuccess: (t) => {
        setForm((f) => ({
          ...f,
          lyrics: t.instrumental ? "" : t.lyrics,
          instrumental: t.instrumental,
          vocalLanguage: t.language || f.vocalLanguage,
          title: t.title && song.kind === "upload" ? t.title : f.title,
        }));
        const checked = t.source ? `, checked against ${t.source}` : "";
        toast.success(t.confidence === "low" ? `Lyrics transcribed${checked}, some lines may need a look` : `Lyrics transcribed${checked}, hit Save to keep them`);
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not transcribe the lyrics"),
    });
  };
  const rerunEncode = () =>
    reencode.mutate(song.id, {
      onSuccess: () => toast.success(`Re-encoding with ${decoder}`),
      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not re-encode the audio"),
    });
  const redescribe = () => {
    if (writer === "engine") {
      toast.error("Set Style description to ACE Music Flash or Gemini in Settings under AI first");
      return;
    }
    describe.mutate(song.id, {
      onSuccess: (result) => {
        set({
          caption: result.caption,
          ...(result.bpm ? { bpm: String(result.bpm) } : {}),
          ...(result.keyscale ? { keyscale: result.keyscale } : {}),
          ...(result.timesignature ? { timesignature: result.timesignature } : {}),
        });
        toast.success(result.bpm ? "Styles, tempo, key and time signature rewritten, hit Save to keep them" : "Styles rewritten, hit Save to keep them");
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not describe the sound"),
    });
  };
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
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="edit-styles" className="text-sm font-medium text-foreground-primary">
              Styles
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs text-foreground-tertiary">{form.caption.length}/2000</span>
              <Button
                variant="standard"
                size="xs"
                onClick={redescribe}
                disabled={!canDescribe}
                title={writer !== "engine" ? `Listen to the song again with ${listener} and rewrite the style description` : "Needs Style description set to ACE Music Flash or Gemini in Settings"}
                className="gap-1.5 px-2.5"
              >
                {describe.isPending ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} strokeWidth={2} />}
                {describe.isPending ? "Listening" : "Redescribe"}
              </Button>
            </div>
          </div>
          <Textarea
            id="edit-styles"
            value={form.caption}
            maxLength={2000}
            disabled={describe.isPending}
            onChange={(e) => set({ caption: e.target.value })}
            placeholder="Genre, instruments, mood, vocal style"
            className="min-h-20"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="edit-lyrics" className="text-sm font-medium text-foreground-primary">
              Lyrics
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs text-foreground-tertiary">{form.instrumental ? "Instrumental" : `${form.lyrics.length}/7500`}</span>
              <Button variant="standard" size="xs" onClick={retranscribe} disabled={!canTranscribe} title={provider === "whisper" ? "Listen to the song again with Whisper and rewrite the lyrics" : provider === "openai" ? "Listen to the song again with OpenAI and rewrite the lyrics" : provider === "gemini" ? "Listen to the song again with Gemini and rewrite the lyrics" : "Needs Gemini or Whisper in Settings"} className="gap-1.5 px-2.5">
                {transcribe.isPending ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} strokeWidth={2} />}
                {transcribe.isPending ? "Listening" : "Retranscribe"}
              </Button>
            </div>
          </div>
          <Textarea id="edit-lyrics" value={form.lyrics} maxLength={7500} disabled={form.instrumental || transcribe.isPending} onChange={(e) => set({ lyrics: e.target.value })} placeholder={form.instrumental ? instrumentalTag : "[Verse 1]\nAdd lyrics"} className="min-h-40 font-mono text-xs leading-5" />
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-6 rounded-xl bg-background-glass-thin px-3 py-2.5">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Instrumental</span>
            <span className="text-xs text-foreground-tertiary">No vocals, the lyrics above are ignored.</span>
          </span>
          <Switch checked={form.instrumental} onChange={(instrumental) => set({ instrumental })} label="Instrumental" />
        </label>
        {canReencode(song) && (
          <div className="flex items-center justify-between gap-6 rounded-xl bg-background-glass-thin px-3 py-2.5">
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Encoding</span>
              <span className="text-xs text-foreground-tertiary">Encodes the audio again with your current decoder ({decoder}), so covers and edits start from the same one that turns them back into audio.</span>
            </span>
            <Button variant="standard" size="xs" onClick={rerunEncode} disabled={!canEncode} className="shrink-0 gap-1.5 px-2.5">
              {encoding ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} strokeWidth={2} />}
              {encoding ? "Encoding" : "Re-encode"}
            </Button>
          </div>
        )}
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
