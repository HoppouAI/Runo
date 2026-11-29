import { useEffect } from "react";
import { create } from "zustand";
import { useSong } from "@/features/songs/use-songs";
import { FileText, Layers, Palette, Undo2 } from "lucide-react";
import type { AudioMode, Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useCreateStore } from "./create-store";
import { addMashupSong } from "./mashup-lyrics";

export type OverwriteChoice = "lyrics" | "styles" | "both" | "keep";

type Pending = { song: Song; mode: AudioMode | null; lyrics: boolean; styles: boolean; textOnly?: boolean } | null;

type GuardState = {
  pending: Pending;
  waiting: string | null;
  ask: (p: NonNullable<Pending>) => void;
  clear: () => void;
  wait: (songId: string | null) => void;
};

export const useOverwriteGuard = create<GuardState>()((set) => ({
  pending: null,
  waiting: null,
  ask: (p) => set({ pending: p }),
  clear: () => set({ pending: null }),
  wait: (songId) => set({ waiting: songId }),
}));

const importing = (song: Song) => song.status !== "done" && song.status !== "failed" && song.status !== "cancelled";

function fillText(song: Song, lyrics: boolean, styles: boolean) {
  const patch: { lyrics?: string; instrumental?: boolean; styles?: string } = {};
  if (lyrics) Object.assign(patch, { lyrics: song.instrumental ? "" : song.lyrics, instrumental: song.instrumental });
  if (styles) patch.styles = song.caption;
  if (Object.keys(patch).length > 0) useCreateStore.getState().set(patch);
}

function imported(song: Song) {
  if (useCreateStore.getState().audio?.songId !== song.id) return;
  const { lyrics, styles } = conflicts(song);
  if (!lyrics && !styles) return fillText(song, true, true);
  useOverwriteGuard.getState().ask({ song, mode: null, lyrics, styles, textOnly: true });
}

function conflicts(song: Song) {
  const s = useCreateStore.getState();
  const incomingLyrics = song.instrumental ? "" : song.lyrics;
  return {
    lyrics: s.lyrics.trim().length > 0 && s.lyrics.trim() !== incomingLyrics.trim(),
    styles: s.styles.trim().length > 0 && s.styles.trim() !== song.caption.trim(),
  };
}

export function guardedAttach(song: Song, mode: AudioMode) {
  const current = useCreateStore.getState().audio;
  if (mode === "mashup" && current?.mode === "mashup" && current.mashup?.length && current.songId !== song.id) return void addMashupSong(song);
  if (mode !== "sample" && importing(song)) {
    useCreateStore.getState().attachAudio(song, mode, true);
    return useOverwriteGuard.getState().wait(song.id);
  }
  const { lyrics, styles } = conflicts(song);
  if (mode === "sample" || (!lyrics && !styles)) return useCreateStore.getState().attachAudio(song, mode);
  useOverwriteGuard.getState().ask({ song, mode, lyrics, styles });
}

export function guardedPrefill(song: Song) {
  const { lyrics, styles } = conflicts(song);
  if (!lyrics && !styles) return useCreateStore.getState().prefill(song);
  useOverwriteGuard.getState().ask({ song, mode: null, lyrics, styles });
}

function apply(pending: NonNullable<Pending>, choice: OverwriteChoice) {
  const store = useCreateStore.getState();
  const { song, mode } = pending;
  if (pending.textOnly) return fillText(song, choice === "lyrics" || choice === "both", choice === "styles" || choice === "both");
  const keptLyrics = store.lyrics;
  const keptStyles = store.styles;
  if (mode) store.attachAudio(song, mode);
  else store.prefill(song);
  const patch: { lyrics?: string; styles?: string } = {};
  if (choice === "styles" || choice === "keep") patch.lyrics = keptLyrics;
  if (choice === "lyrics" || choice === "keep") patch.styles = keptStyles;
  if (Object.keys(patch).length > 0) store.set(patch);
}

function useImportWatch() {
  const waiting = useOverwriteGuard((s) => s.waiting);
  const wait = useOverwriteGuard((s) => s.wait);
  const song = useSong(waiting).data?.song;
  useEffect(() => {
    if (!song || song.id !== waiting || importing(song)) return;
    wait(null);
    if (song.status === "done") imported(song);
  }, [song, waiting, wait]);
}

export function OverwriteDialog() {
  useImportWatch();
  const pending = useOverwriteGuard((s) => s.pending);
  const clear = useOverwriteGuard((s) => s.clear);
  if (!pending) return null;
  const loads = pending.textOnly ? "" : "Loads the song, ";

  const both = pending.lyrics && pending.styles;
  const title = both ? "Overwrite lyrics and styles?" : pending.lyrics ? "Overwrite your lyrics?" : "Overwrite your styles?";
  const description = both
    ? `"${pending.song.title}" brings its own lyrics and styles. Choose what to replace, anything you leave out stays as you wrote it.`
    : pending.lyrics
      ? `"${pending.song.title}" brings its own lyrics and you have words written already.`
      : `"${pending.song.title}" brings its own styles and you have a style written already.`;

  const choose = (choice: OverwriteChoice) => {
    apply(pending, choice);
    clear();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && clear()} title={title} description={description} className="max-w-lg">
      <div className="flex flex-col gap-2">
        {pending.lyrics && (
          <OverwriteOption
            icon={<FileText size={16} strokeWidth={1.75} />}
            label="Overwrite lyrics"
            detail={both ? "Takes the new words, keeps your styles" : "Takes the new words"}
            onClick={() => choose("lyrics")}
          />
        )}
        {pending.styles && (
          <OverwriteOption
            icon={<Palette size={16} strokeWidth={1.75} />}
            label="Overwrite styles"
            detail={both ? "Takes the new styles, keeps your words" : "Takes the new styles"}
            onClick={() => choose("styles")}
          />
        )}
        {both && <OverwriteOption icon={<Layers size={16} strokeWidth={1.75} />} label="Overwrite both" detail="Replaces everything with the new song's" onClick={() => choose("both")} />}
        <OverwriteOption icon={<Undo2 size={16} strokeWidth={1.75} />} label="Keep current" detail={`${loads}${both ? "keeps your words and styles" : pending.lyrics ? "keeps your words" : "keeps your styles"}`.replace(/^k/, "K")} onClick={() => choose("keep")} />
      </div>
      <div className="flex justify-end">
        <Button variant="tertiary" size="md" onClick={clear}>
          Cancel
        </Button>
      </div>
    </Dialog>
  );
}

function OverwriteOption({ icon, label, detail, onClick }: { icon: React.ReactNode; label: string; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-xl border border-border-primary bg-background-glass-thin px-3 py-2.5 text-left transition-colors outline-none hover:border-border-secondary hover:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/60"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background-tertiary text-accent-brand">{icon}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-foreground-primary">{label}</span>
        <span className="truncate text-xs text-foreground-tertiary">{detail}</span>
      </span>
    </button>
  );
}
