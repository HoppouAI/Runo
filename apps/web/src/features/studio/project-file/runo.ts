import { StudioFile, studioAssetIds, studioFileVersion, swapStudioAssets, type StudioFileAsset } from "@runo/shared";
import type { Incoming, IncomingSound } from "./incoming";
import type { ZipFile } from "./zip";

const extOf = (file: string) => /\.[a-z0-9]{1,5}$/i.exec(file)?.[0].toLowerCase() ?? ".wav";

export function readRuno(data: unknown, zip: ZipFile): Incoming {
  const { version } = data as { version?: unknown };
  if (typeof version === "number" && version > studioFileVersion) throw new Error("That project file was made by a newer version of Runo, update this one to open it");
  const read = StudioFile.safeParse(data);
  if (!read.success) throw new Error("That project file is damaged");
  const { title, doc, assets } = read.data;
  const used = new Set(studioAssetIds(doc));
  const here = assets.filter((a) => used.has(a.id) && zip.has(a.file));
  const ids = new Map<string, string>();
  const sounds: IncomingSound[] = [];
  const fonts: StudioFileAsset[] = [];
  for (const asset of here) {
    if (asset.kind === "soundfont") {
      fonts.push(asset);
      continue;
    }
    const id = crypto.randomUUID();
    ids.set(asset.id, id);
    sounds.push({ id, name: asset.name || "Audio", file: asset.file, ext: extOf(asset.file) });
  }
  const gone = used.size - here.length;
  return {
    title: title.trim().slice(0, 120) || "New Project",
    doc: (made) => swapStudioAssets(doc, new Map([...ids, ...made])),
    sounds,
    fonts,
    notes: gone > 0 ? [`${gone} ${gone === 1 ? "sound was" : "sounds were"} not in the file, so ${gone === 1 ? "that part stays" : "those parts stay"} silent.`] : [],
    presets: [],
  };
}
