import { studioFileFormat, type StudioAsset, type StudioDoc, type StudioFileAsset, type StudioProject } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import { navigate } from "@/lib/navigate";
import { toast } from "@/components/ui/toaster";
import { loadDoc } from "../engine/assets";
import { listFonts, uploadFont } from "../engine/font-library";
import { keepPresets } from "../presets";
import { useStudio } from "../studio-store";
import { refreshProjects } from "../project-list";
import { readBandlab } from "./bandlab";
import type { IncomingSound } from "./incoming";
import { readRuno } from "./runo";
import { openZip, type ZipFile } from "./zip";

const settingsLimit = 200 * 1024 * 1024;
const atOnce = 3;

let running = false;

async function settingsOf(zip: ZipFile): Promise<unknown> {
  const text = await (await zip.read("project.json", settingsLimit)).text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("That project file is damaged");
  }
}

async function addSounds(zip: ZipFile, sounds: IncomingSound[], progress: (text: string) => void) {
  const waiting = [...sounds];
  let done = 0;
  const count = () => progress(`Adding audio, ${done} of ${sounds.length}`);
  if (sounds.length > 0) count();
  const worker = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const { id, name, file, ext } = next;
      try {
        const chunkId = await uploadChunked(await zip.read(file), `${id}${ext}`);
        await api.post<StudioAsset>("/studio/assets", { chunkId, name: `${name.slice(0, 190)}${ext}`, id });
      } catch (err) {
        waiting.length = 0;
        throw err;
      }
      done++;
      count();
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
}

async function addFonts(zip: ZipFile, fonts: StudioFileAsset[], progress: (text: string) => void) {
  const ids = new Map<string, string>();
  if (fonts.length === 0) return ids;
  const mine = await listFonts();
  for (const font of fonts) {
    const same = mine.find((f) => f.bytes === font.bytes && (f.id === font.id || f.name === font.name));
    if (same) {
      ids.set(font.id, same.id);
      continue;
    }
    const name = font.name || "SoundFont";
    const file = new File([await zip.read(font.file)], `${name}.sf2`);
    const made = await uploadFont(file, (ratio) => progress(`Adding ${name}, ${Math.round(ratio * 100)}%`));
    ids.set(font.id, made.id);
  }
  return ids;
}

function fillEmpty(title: string, doc: StudioDoc) {
  const { projectId, doc: now, rights, recording, edit, set } = useStudio.getState();
  if (!projectId || location.pathname !== `/studio/${projectId}` || !rights.edit || recording || now.tracks.length > 0 || now.notes.trim()) return false;
  edit(() => doc);
  set({ title, saveState: "dirty" });
  void loadDoc(doc);
  return true;
}

export async function openProjectFile(file: File, progress: (text: string) => void, folderId = "") {
  if (running) throw new Error("A project is already being opened, wait for it to finish");
  running = true;
  try {
    progress("Reading the project");
    const zip = await openZip(file);
    const data = await settingsOf(zip);
    const { title, doc: finish, sounds, fonts, notes, presets } = (data as { format?: unknown } | null)?.format === studioFileFormat ? readRuno(data, zip) : await readBandlab(data, zip);
    const fontIds = await addFonts(zip, fonts, progress);
    await addSounds(zip, sounds, progress);
    const doc = finish(fontIds);
    if (!fillEmpty(title, doc)) {
      const project = await api.post<StudioProject>("/studio/projects", { title, doc, folderId });
      refreshProjects();
      await navigate(`/studio/${project.id}`);
    }
    const kept = await keepPresets(presets).catch(() => 0);
    const added = kept > 0 ? `${kept} effect ${kept === 1 ? "preset was" : "presets were"} added to My Presets.` : "";
    const about = doc.notes.includes("About this import") ? "A few things are different from the original, they are listed in Lyrics and Notes." : notes.join(" ");
    if (notes.length > 0) toast.info(`${about} ${added}`.trim(), { title: `Opened ${title}` });
    else toast.success(added || `Opened ${title}`);
  } finally {
    running = false;
    progress("");
  }
}
