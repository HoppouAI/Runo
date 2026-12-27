import type { Song, StudioProject } from "@runo/shared";
import { api } from "@/lib/api";
import { navigate } from "@/lib/navigate";
import { songAsset } from "./engine/uploads";
import { songDoc } from "./song-doc";
import { refreshProjects } from "./use-project";

export async function openSongInStudio(song: Song) {
  const { asset, buffer } = await songAsset(song.id);
  const { title, doc } = songDoc(song, asset.id, buffer.duration);
  const project = await api.post<StudioProject>("/studio/projects", { title, doc });
  refreshProjects();
  await navigate(`/studio/${project.id}`);
}
