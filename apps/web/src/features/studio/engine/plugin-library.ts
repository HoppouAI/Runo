import type { StudioPluginLibrary, StudioPluginUpload } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import { usePlugins } from "./plugin-host";

type Packed = { path: string; file: File };
export type PluginDrop = { name: string; read: () => Promise<Packed[]> };

const isPlugin = (name: string) => /\.vst3$/i.test(name);

const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((done, fail) => entry.file(done, fail));

async function inside(folder: FileSystemDirectoryEntry) {
  const reader = folder.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));
    if (some.length === 0) return all;
    all.push(...some);
  }
}

async function walk(entry: FileSystemEntry, path: string): Promise<Packed[]> {
  if (entry.isFile) return [{ path, file: await fileOf(entry as FileSystemFileEntry) }];
  const found: Packed[] = [];
  for (const child of await inside(entry as FileSystemDirectoryEntry)) found.push(...(await walk(child, `${path}/${child.name}`)));
  return found;
}

export const pluginDrops = (data: DataTransfer): PluginDrop[] =>
  Array.from(data.items).flatMap((item) => {
    const entry = item.kind === "file" ? item.webkitGetAsEntry() : null;
    return entry && isPlugin(entry.name) ? [{ name: entry.name, read: () => walk(entry, entry.name) }] : [];
  });

export const pluginFile = (file: File): PluginDrop => ({ name: file.name, read: () => Promise.resolve([{ path: file.name, file }]) });

export async function addPlugins(drops: PluginDrop[], progress: (text: string) => void) {
  if (!usePlugins.getState().windows) throw new Error("Plugins can only be added on the computer that runs Runo");
  try {
    for (const { name, read } of drops) {
      progress(`Adding ${name}`);
      const packed = await read();
      const chunkId = await uploadChunked(new Blob(packed.map((p) => p.file)), name, (t) => progress(`Adding ${name}, ${Math.round(t.ratio * 100)}%`));
      const body: StudioPluginUpload = { chunkId, files: packed.map(({ path, file }) => ({ path, size: file.size })) };
      usePlugins.setState(await api.post<StudioPluginLibrary>("/studio/plugins/files", body));
    }
  } finally {
    progress("");
  }
}

export async function addPluginFolder(path: string) {
  usePlugins.setState(await api.post<StudioPluginLibrary>("/studio/plugins/folders", { path }));
}

export async function dropPluginFolder(path: string) {
  usePlugins.setState(await api.del<StudioPluginLibrary>("/studio/plugins/folders", { path }));
}

export const pickPluginFolder = () => api.post<{ path: string }>("/studio/plugins/folders/pick").then((r) => r.path);
