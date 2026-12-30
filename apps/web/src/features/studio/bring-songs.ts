import type { Song } from "@runo/shared";
import { importSongs } from "./actions";
import { useStudio } from "./studio-store";

let waiting: { projectId: string; songs: Song[] } | null = null;

export const bringSongs = (projectId: string, songs: Song[]) => {
  waiting = { projectId, songs };
};

export function takeSongs(projectId: string) {
  const songs = waiting?.projectId === projectId ? waiting.songs : [];
  waiting = null;
  if (songs.length === 0) return;
  useStudio.getState().selectTrack(null);
  void importSongs(songs, { beat: 0 });
}
