import { create } from "zustand";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Loader2 } from "lucide-react";
import { mashupCuts, mashupLimits, mashupLyrics, type Song, type SongSections } from "@runo/shared";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { mashupSong, useCreateStore, type MashupSong } from "./create-store";
import { useWriteLyrics } from "./use-assist";

const budget = 4600;

const mashupAsk = "These are the pieces of a mashup in the order they play, each cut from Song A or Song B. Write the final lyrics with exactly one section per piece, in the same order. Keep each piece's own lines and line count so they still fit the melody under them, only change a few words so the two songs flow into each other and the story holds together. Use a plain section tag for each piece like [Verse], [Chorus] or [Bridge], no singer names or notes inside the tags. A piece marked instrumental becomes just an [Instrumental Break] tag.";

const singerNote = /^\[([^\]]*?)\s*-\s*(?:singer|both|duet|song [ab])[^\]]*\]$/i;

function plainTags(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim().replace(singerNote, "[$1]"))
    .join("\n");
}

function piecesText(songs: MashupSong[]) {
  const cuts = mashupCuts(songs, useCreateStore.getState().duration);
  const each = Math.floor(budget / Math.max(1, cuts.length)) - 60;
  return cuts
    .map((c, i) => {
      const words = mashupLyrics([{ ...c.song, start: c.start, end: c.end }]);
      const who = c.song.songId === songs[0]?.songId ? "Song A" : "Song B";
      const lines = words === "[Instrumental]" ? "(instrumental)" : words.slice(0, each);
      return `Piece ${i + 1}, ${who}, ${Math.round(c.end - c.start)} seconds:\n${lines}`;
    })
    .join("\n\n");
}

export function mashupText(songs: MashupSong[]) {
  if (songs.length < 2) return songs[0]?.instrumental ? "" : (songs[0]?.lyrics ?? "");
  const text = mashupLyrics(mashupCuts(songs, useCreateStore.getState().duration).map((c) => ({ ...c.song, start: c.start, end: c.end })));
  return text === "[Instrumental]" ? "" : text;
}

const usePendingMashup = create<{ song: Song | null; set: (song: Song | null) => void }>()((set) => ({ song: null, set: (song) => set({ song }) }));

const loading = new Map<string, Promise<void>>();

function storeSections(id: string, found: SongSections) {
  const audio = useCreateStore.getState().audio;
  if (!audio?.mashup) return;
  useCreateStore.getState().set({ audio: { ...audio, mashup: audio.mashup.map((s) => (s.songId === id ? { ...s, sections: found.sections, timed: found.lines } : s)) } });
}

export async function loadSections() {
  const missing = (useCreateStore.getState().audio?.mashup ?? []).filter((s) => !s.sections);
  await Promise.all(
    missing.map((s) => {
      const pending =
        loading.get(s.songId) ??
        api
          .get<SongSections>(`/songs/${s.songId}/sections`)
          .then((found) => storeSections(s.songId, found))
          .catch(() => undefined)
          .finally(() => loading.delete(s.songId));
      loading.set(s.songId, pending);
      return pending;
    }),
  );
}

export async function addMashupSong(song: Song, yue2 = false) {
  const store = useCreateStore.getState();
  const audio = store.audio;
  if (!audio || audio.mode !== "mashup") return;
  const songs = (audio.mashup ?? []).filter((s) => s.songId !== song.id);
  const next = [...songs.slice(0, mashupLimits.songs - 1), mashupSong(song)];
  const first = next[0] as MashupSong;
  store.set({ audio: { ...audio, mashup: next, songId: first.songId, title: first.title, duration: first.duration } });
  if (yue2) {
    const own = next.map((s) => s.lyrics.trim());
    if (own.includes(store.lyrics.trim()) || (!store.lyrics.trim() && next.some((s) => s.instrumental))) store.set({ lyrics: "", instrumental: next.length > 1 && next.every((s) => s.instrumental) });
    return;
  }
  await loadSections();
  const lyrics = useCreateStore.getState().lyrics;
  const incoming = song.instrumental ? "" : song.lyrics.trim();
  if (!lyrics.trim()) {
    const text = mashupText(useCreateStore.getState().audio?.mashup ?? next);
    useCreateStore.getState().set({ lyrics: text, instrumental: !text });
  } else if (incoming && incoming !== lyrics.trim()) usePendingMashup.getState().set(song);
}

export function MashupLyricsDialog() {
  const song = usePendingMashup((s) => s.song);
  const clear = () => usePendingMashup.getState().set(null);
  const write = useWriteLyrics();
  if (!song) return null;

  const close = (open: boolean) => {
    if (open || write.isPending) return;
    clear();
  };
  const useNew = () => {
    useCreateStore.getState().set({ lyrics: song.lyrics, instrumental: false });
    clear();
  };
  const mashup = () => {
    const { audio, styles } = useCreateStore.getState();
    write.mutate(
      { prompt: mashupAsk, current: piecesText(audio?.mashup ?? []), styles: styles.slice(0, 1000) },
      {
        onSuccess: (res) => {
          useCreateStore.getState().set({ lyrics: plainTags(res.lyrics), instrumental: false });
          clear();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <DialogShell open onOpenChange={close} label="Replace lyrics" className="max-w-md rounded-[2rem] border border-border-primary p-6">
      <DialogClose className="absolute top-4 right-4" />
      <div className="flex flex-col items-center gap-3 px-6 pt-6 pb-6 text-center">
        <BaseDialog.Title className="text-2xl">Replace Lyrics?</BaseDialog.Title>
        <BaseDialog.Description className="text-sm text-foreground-secondary">
          You've already got lyrics.
          <br />
          Do you want to swap, keep, or combine them?
        </BaseDialog.Description>
      </div>
      <div className="flex flex-col gap-2 px-2 pb-2">
        <Button variant="secondary" size="md" className="w-full" disabled={write.isPending} onClick={useNew}>
          <span className="truncate">Use Lyrics from "{song.title}"</span>
        </Button>
        <Button variant="secondary" size="md" className="w-full" disabled={write.isPending} onClick={clear}>
          Keep Current Lyrics
        </Button>
        <Button variant="primary" size="md" className="w-full" disabled={write.isPending} onClick={mashup}>
          {write.isPending && <Loader2 size={16} className="animate-spin" />}
          {write.isPending ? "Mashing up the lyrics..." : "Mashup Lyrics"}
        </Button>
      </div>
    </DialogShell>
  );
}
