import type { Song, StudioProject } from "@runo/shared";
import { api } from "@/lib/api";
import { navigate } from "@/lib/navigate";
import { bringSongs } from "./bring-songs";
import { songAsset, songSeconds } from "./engine/uploads";
import { refreshProjects } from "./project-list";
import { songsDoc } from "./song-doc";

export async function openSongsInStudio(songs: Song[], projectId?: string) {
  if (projectId) {
    bringSongs(projectId, songs);
    return navigate(`/studio/${projectId}`);
  }
  const parts = await Promise.all(
    songs.map(async (song) => {
      const { id } = await songAsset(song.id);
      return { song, assetId: id, seconds: await songSeconds(song, id) };
    }),
  );
  const project = await api.post<StudioProject>("/studio/projects", songsDoc(parts));
  refreshProjects();
  await navigate(`/studio/${project.id}`);
}
