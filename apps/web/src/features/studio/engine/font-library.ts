import type { StudioSoundFont } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import { dropFont, useFonts } from "./fonts";

export async function listFonts() {
  const list = await api.get<StudioSoundFont[]>("/studio/soundfonts");
  useFonts.setState({ list });
  return list;
}

export async function uploadFont(file: File, onProgress?: (ratio: number) => void) {
  const chunkId = await uploadChunked(file, file.name, (t) => onProgress?.(t.ratio));
  const font = await api.post<StudioSoundFont>("/studio/soundfonts", { chunkId, name: file.name });
  useFonts.setState((s) => ({ list: [...s.list, font].sort((a, b) => a.name.localeCompare(b.name)) }));
  return font;
}

export async function removeFont(id: string) {
  await api.del(`/studio/soundfonts/${id}`);
  dropFont(id);
  useFonts.setState((s) => ({ list: s.list.filter((f) => f.id !== id) }));
}
