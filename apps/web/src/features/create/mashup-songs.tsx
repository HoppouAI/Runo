import { useState } from "react";
import { Pause, Play, Plus, X } from "lucide-react";
import { mashupCuts, mashupLimits, mashupLyrics } from "@opensuno/shared";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { usePlayer } from "@/features/player/player-store";
import { useSong } from "@/features/songs/use-songs";
import { mashupSong, useCreateStore, type MashupSong } from "./create-store";
import { LibraryPicker } from "./library-picker";

const norm = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");

export function mashupText(songs: MashupSong[]) {
  if (songs.length < 2) return songs[0]?.instrumental ? "" : (songs[0]?.lyrics ?? "");
  const text = mashupLyrics(mashupCuts(songs).map((c) => ({ ...c.song, start: c.start, end: c.end })));
  return text === "[Instrumental]" ? "" : text;
}

function SongRow({ item, onRemove }: { item: MashupSong; onRemove: () => void }) {
  const song = useSong(item.songId).data?.song;
  const current = usePlayer((s) => s.queue[s.index]?.id === item.songId);
  const playing = usePlayer((s) => s.playing);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const onPlay = () => {
    if (!song) return;
    if (current) toggle();
    else play(song);
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-background-glass-thin py-2 pr-2 pl-2">
      <button type="button" onClick={onPlay} disabled={!song} aria-label={current && playing ? `Pause ${item.title}` : `Play ${item.title}`} className="group relative size-10 shrink-0 overflow-hidden rounded-xl">
        <img src={songArtUrl(item.artSeed)} alt="" className="size-full object-cover" />
        <span className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity", current && playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
          {current && playing ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
        </span>
      </button>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.title}</span>
      <Button variant="tertiary" size="icon" aria-label={`Remove ${item.title}`} onClick={onRemove}>
        <X size={16} strokeWidth={1.75} />
      </Button>
    </div>
  );
}

export function MashupSongs() {
  const audio = useCreateStore((s) => s.audio);
  const lyrics = useCreateStore((s) => s.lyrics);
  const set = useCreateStore((s) => s.set);
  const [browse, setBrowse] = useState(false);
  const fallback = useSong(audio?.mashup?.length ? null : (audio?.songId ?? null)).data?.song;
  if (!audio) return null;
  const songs = audio.mashup?.length ? audio.mashup : fallback ? [mashupSong(fallback)] : [];

  const commit = (next: MashupSong[]) => {
    const first = next[0];
    if (!first) return set({ audio: null });
    const own = !lyrics.trim() || norm(lyrics) === norm(mashupText(songs));
    const text = mashupText(next);
    set({ audio: { ...audio, mashup: next, songId: first.songId, title: first.title, duration: first.duration }, ...(own ? { lyrics: text, instrumental: !text } : {}) });
  };

  return (
    <div className="flex flex-col gap-2 px-2">
      {songs.map((item, i) => (
        <SongRow key={item.songId} item={item} onRemove={() => commit(songs.filter((_, j) => j !== i))} />
      ))}
      {songs.length < mashupLimits.songs && (
        <button type="button" onClick={() => setBrowse(true)} className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-white/15 text-sm text-foreground-primary transition-colors hover:border-white/30 hover:bg-background-glass-thin">
          <Plus size={16} strokeWidth={1.75} />
          Add another song to Mashup
        </button>
      )}
      <p className="px-1 text-xs text-foreground-tertiary">
        {songs.length < mashupLimits.songs ? "Add one more song to create a mashup." : "The two songs trade sections every few bars and get sung again as one song in your styles. The lyrics follow the same sections unless you write your own."}
      </p>
      <LibraryPicker
        open={browse}
        onOpenChange={setBrowse}
        title="Add a song to the mashup"
        description="Pick the song to mash up with."
        onPick={(song) => {
          if (songs.some((s) => s.songId === song.id)) return;
          commit([...songs, mashupSong(song)]);
        }}
      />
    </div>
  );
}
