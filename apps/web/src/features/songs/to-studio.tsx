import type { Song, SongSummary, StudioProjectSummary } from "@runo/shared";
import { AudioLines, FilePlus2 } from "lucide-react";
import type { MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { useSelection } from "./selection-store";
import { loadSong, type SongDetail } from "./use-songs";

const most = 24;
const shownProjects = 12;
let opening = false;

async function open(load: () => Promise<Song[]>, project?: StudioProjectSummary) {
  if (opening) return;
  opening = true;
  try {
    const [studio, found] = await Promise.all([import("@/features/studio/open-song"), load()]);
    const songs = found.filter((s) => s.status === "done");
    if (songs.length === 0) throw new Error("Those songs are not finished yet");
    if (songs.length < found.length) toast.info(found.length - songs.length === 1 ? "One song is not finished yet, it was left out" : `${found.length - songs.length} songs are not finished yet, they were left out`);
    await studio.openSongsInStudio(songs, project?.id);
    useSelection.getState().clear();
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Studio could not be opened");
  } finally {
    opening = false;
  }
}

export const songToStudio = (song: SongSummary | Song) => void open(async () => [await loadSong(song)]);

function songsToStudio(ids: string[], project?: StudioProjectSummary) {
  if (ids.length > most) return void toast.error(`Pick up to ${most} songs at a time for Studio`);
  void open(() => Promise.all(ids.map(async (id) => (await api.get<SongDetail>(`/songs/${id}`)).song)), project);
}

export function studioItems(ids: string[], projects: StudioProjectSummary[]): MenuItemSpec[] {
  const mine = projects.filter((p) => p.rights.edit && !p.deletedAt).slice(0, shownProjects);
  return [
    { label: "New project", icon: <FilePlus2 />, onClick: () => songsToStudio(ids) },
    ...(mine.length > 0 ? [{ type: "separator" } as const] : []),
    ...mine.map((p) => ({ label: p.title, icon: <AudioLines />, onClick: () => songsToStudio(ids, p) })),
  ];
}
