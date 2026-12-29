import type { StudioAsset, StudioProject } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import { navigate } from "@/lib/navigate";
import { toast } from "@/components/ui/toaster";
import { readMidi } from "../midi-file";
import { keepPresets } from "../presets";
import { refreshProjects } from "../use-project";
import { convertProject, type MidiSample } from "./convert";
import { readSource, sampleIds } from "./source";
import { openZip } from "./zip";

const settingsLimit = 50 * 1024 * 1024;
const midiLimit = 10 * 1024 * 1024;
const atOnce = 3;

let running = false;

export async function openProjectFile(file: File, progress: (text: string) => void) {
  if (running) throw new Error("A project is already being opened, wait for it to finish");
  running = true;
  try {
    progress("Reading the project");
    const zip = await openZip(file);
    const source = readSource(await (await zip.read("project.json", settingsLimit)).text());
    const audio = new Map<string, string>();
    const midi = new Map<string, MidiSample>();
    for (const id of sampleIds(source)) {
      if (zip.has(`samples/${id}.mid`)) {
        const { parts, bpm } = readMidi(await (await zip.read(`samples/${id}.mid`, midiLimit)).arrayBuffer());
        midi.set(id, { notes: parts.flatMap((p) => p.notes).slice(0, 20_000), bpm });
      } else if (zip.has(`samples/${id}.wav`)) audio.set(id, crypto.randomUUID());
    }
    const { title, doc, notes, presets } = convertProject(source, { audio, midi });
    const names = new Map(source.settings.tracks.flatMap((t) => t.regions.flatMap((r) => [...r.takeList.map((take, i) => [take.sampleId, take.name || `${r.name || t.name} take ${i + 1}`] as const), [r.sampleId, r.name || t.name] as const])));
    const waiting = [...audio];
    let done = 0;
    const count = () => progress(`Adding audio, ${done} of ${audio.size}`);
    count();
    const worker = async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [from, id] = next;
        const name = (names.get(from) || "Audio").slice(0, 190);
        try {
          const chunkId = await uploadChunked(await zip.read(`samples/${from}.wav`), `${from}.wav`);
          await api.post<StudioAsset>("/studio/assets", { chunkId, name, id });
        } catch (err) {
          waiting.length = 0;
          throw err;
        }
        done++;
        count();
      }
    };
    await Promise.all(Array.from({ length: atOnce }, worker));
    const project = await api.post<StudioProject>("/studio/projects", { title, doc });
    refreshProjects();
    const kept = await keepPresets(presets).catch(() => 0);
    await navigate(`/studio/${project.id}`);
    const added = kept > 0 ? `${kept} effect ${kept === 1 ? "preset was" : "presets were"} added to My Presets.` : "";
    if (notes.length > 0) toast.info(`A few things are different from the original, they are listed in Lyrics and Notes. ${added}`.trim(), { title: `Opened ${title}` });
    else toast.success(added || `Opened ${title}`);
  } finally {
    running = false;
    progress("");
  }
}
