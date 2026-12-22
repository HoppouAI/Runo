import { useEffect, useState } from "react";
import { Pause, Play, Plus, X } from "lucide-react";
import { mashupLimits } from "@runo/shared";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { usePlayer } from "@/features/player/player-store";
import { useSong } from "@/features/songs/use-songs";
import { mashupSong, useCreateStore, type MashupSong } from "./create-store";
import { LibraryPicker } from "./library-picker";
import { addMashupSong, loadSections } from "./mashup-lyrics";
import { MashupScore } from "@/features/score/cover-score";

const parts = ["Verses", "Choruses"];

function SongRow({ item, number, part, onRemove }: { item: MashupSong; number: number; part?: string; onRemove: () => void }) {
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
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={item.title}>{item.title}</p>
        <p className="truncate text-xs text-foreground-tertiary">
          <span className="font-medium text-foreground-primary">Song {number}</span>
          {part && <span className="ml-2">{part}</span>}
        </p>
      </div>
      <Button variant="tertiary" size="icon" aria-label={`Remove ${item.title}`} onClick={onRemove}>
        <X size={16} strokeWidth={1.75} />
      </Button>
    </div>
  );
}

export function MashupSongs({ yue2 = false, flash = false }: { yue2?: boolean; flash?: boolean }) {
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const [browse, setBrowse] = useState(false);
  const fallback = useSong(audio?.mashup?.length ? null : (audio?.songId ?? null)).data?.song;
  const unscanned = !yue2 && (audio?.mashup?.some((s) => !s.sections) ?? false);
  useEffect(() => {
    if (unscanned) void loadSections();
  }, [unscanned]);
  if (!audio) return null;
  const songs = audio.mashup?.length ? audio.mashup : fallback ? [mashupSong(fallback)] : [];

  const remove = (id: string) => {
    const next = songs.filter((s) => s.songId !== id);
    const first = next[0];
    set({ audio: first ? { ...audio, mashup: next, songId: first.songId, title: first.title, duration: first.duration } : null });
  };

  return (
    <div className="flex flex-col gap-2 px-2">
      {songs.map((item, i) => (
        <SongRow key={item.songId} item={item} number={i + 1} part={yue2 ? parts[i] : undefined} onRemove={() => remove(item.songId)} />
      ))}
      {songs.length < mashupLimits.songs && (
        <button type="button" onClick={() => setBrowse(true)} className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-white/15 text-sm text-foreground-primary transition-colors hover:border-white/30 hover:bg-background-glass-thin">
          <Plus size={16} strokeWidth={1.75} />
          Add another song to Mashup
        </button>
      )}
      {yue2 && songs.length >= mashupLimits.songs ? (
        <MashupScore flash={flash} />
      ) : (
        <p className="px-1 text-xs text-foreground-tertiary">
          {songs.length < mashupLimits.songs ? "Add one more song to create a mashup." : "The two songs trade whole sections, verse for chorus, and get sung again as one song in your styles. Edit the lyrics freely."}
        </p>
      )}
      <LibraryPicker
        open={browse}
        onOpenChange={setBrowse}
        title="Add a song to the mashup"
        description="Pick the song to mash up with."
        audioOnly={yue2}
        onPick={(song) => {
          if (!audio.mashup?.length) set({ audio: { ...audio, mashup: songs } });
          void addMashupSong(song, yue2);
        }}
      />
    </div>
  );
}
