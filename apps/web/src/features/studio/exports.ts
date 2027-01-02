import type { NoteGrid, Song, StudioDoc, StudioExportFormat, StudioExportPart, StudioExportState } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api, ApiError } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import { splitOf } from "./engine/assets";
import { renderParts, saveBlob, saveUrl, wavBlob } from "./engine/render";
import { allSaved } from "./engine/uploads";
import { useExportFormat } from "./export-format";
import type { NoteFacts } from "./make/note-facts";
import { docLength, findRegion, regionEnd } from "./model";
import { useStudio } from "./studio-store";

type Made = { id: string | null; wavs: Blob[] };
class Stopped extends Error {}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const drop = (id: string) => void api.del(`/studio/exports/${id}`).catch(() => undefined);

async function onServer(doc: StudioDoc, parts: StudioExportPart[], format: StudioExportFormat, onProgress: (ratio: number) => void, stopped: () => boolean) {
  await allSaved();
  let state = await api.post<StudioExportState>("/studio/exports", { doc: { ...doc, notes: "" }, parts, projectId: useStudio.getState().projectId, format });
  const { id } = state;
  let misses = 0;
  while (state.stage === "waiting" || state.stage === "running") {
    await wait(400);
    if (stopped()) {
      drop(id);
      throw new Stopped();
    }
    try {
      state = await api.get<StudioExportState>(`/studio/exports/${id}`);
      misses = 0;
    } catch (err) {
      if (++misses > 10) throw err;
    }
    onProgress(state.progress);
  }
  if (state.stage === "failed") throw new Error(state.error);
  return id;
}

async function make(doc: StudioDoc, parts: StudioExportPart[], format: StudioExportFormat, onProgress: (ratio: number) => void, stopped: () => boolean): Promise<Made> {
  try {
    return { id: await onServer(doc, parts, format, onProgress, stopped), wavs: [] };
  } catch (err) {
    if (err instanceof Stopped || (err instanceof ApiError && err.status === 403)) throw err;
    onProgress(0);
  }
  const wavs: Blob[] = [];
  await renderParts(doc, parts, (index, wav) => void (wavs[index] = wavBlob(wav)), { onProgress, stopped });
  if (stopped()) throw new Stopped();
  return { id: null, wavs };
}

async function exporting(label: string, plan: () => { doc: StudioDoc; parts: StudioExportPart[] }, use: (made: Made, parts: StudioExportPart[], format: StudioExportFormat) => Promise<void>, format = useExportFormat.getState().format) {
  const { set, exporting: going, rights } = useStudio.getState();
  if (!rights.export) return void toast.error("The owner of this project turned off exporting for you");
  if (going) return void toast.error("Let the export that is running finish first");
  let halted = false;
  const show = (ratio: number, text = label) => !halted && set({ exporting: { label: text, ratio, stop } });
  const stop = () => {
    halted = true;
    set({ exporting: null });
  };
  try {
    const { doc, parts } = plan();
    if (parts.every((p) => p.to <= p.from)) throw new Error("There is nothing to export yet");
    show(0);
    const made = await make(doc, parts, format, show, () => halted);
    await use(made, parts, format);
  } catch (err) {
    if (!halted) toast.error(err instanceof Error ? err.message : "The export did not work");
  } finally {
    if (!halted) set({ exporting: null });
  }
}

async function converted(wav: Blob, name: string, format: StudioExportFormat) {
  if (format === "wav") return wav;
  const chunkId = await uploadChunked(wav, `${name}.wav`);
  const res = await fetch("/api/studio/convert", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chunkId, format }) });
  if (!res.ok) throw new Error(`The ${format.toUpperCase()} could not be made, try WAV`);
  return res.blob();
}

async function download({ id, wavs }: Made, parts: StudioExportPart[], format: StudioExportFormat) {
  for (const [i, part] of parts.entries()) {
    const wav = wavs[i];
    const file = `${part.name}.${format}`;
    if (wav) saveBlob(await converted(wav, part.name, format), file);
    else saveUrl(`/api/studio/exports/${id}/files/${i}`, file);
    if (i < parts.length - 1) await wait(350);
  }
}

const mixPlan = () => {
  const { doc, title } = useStudio.getState();
  return { doc, parts: [{ name: title, trackIds: null, master: true, from: 0, to: docLength(doc), tail: 6, trim: true }] };
};

export const exportMixdown = () => exporting("Exporting the mix", mixPlan, download);

export function exportStems() {
  return exporting(
    "Exporting stems",
    () => {
      const { doc, title } = useStudio.getState();
      const tracks = doc.tracks.filter((t) => t.regions.length > 0);
      if (tracks.length === 0) throw new Error("There is nothing to export yet");
      if (tracks.some((t) => t.regions.some(splitOf))) throw new Error("Some tracks are not ready yet, export once they are in");
      const to = docLength(doc);
      return { doc, parts: tracks.map((t, i) => ({ name: `${title} ${String(i + 1).padStart(2, "0")} ${t.name}`, trackIds: [t.id], master: false, from: 0, to, tail: 2, trim: false })) };
    },
    download,
  );
}

function trackPlan(trackId: string) {
  const { doc, title } = useStudio.getState();
  const track = doc.tracks.find((t) => t.id === trackId);
  if (!track?.regions.length) throw new Error("That track is empty");
  if (track.regions.some(splitOf)) throw new Error("That track is not ready yet");
  return { doc, parts: [{ name: `${title} ${track.name}`, trackIds: [trackId], master: false, from: 0, to: Math.max(...track.regions.map(regionEnd)), tail: 2, trim: false }] };
}

function regionPlan(regionId: string) {
  const { doc } = useStudio.getState();
  const found = findRegion(doc, regionId);
  if (!found) throw new Error("That region is gone");
  const { track, region } = found;
  const plain = { ...track, regions: [region], effects: [], reverb: 0, automation: {}, volume: 0, pan: 0, tune: { ...track.tune, on: false } };
  return { doc: { ...doc, tracks: [plain] }, parts: [{ name: region.name || track.name, trackIds: [track.id], master: false, from: region.start, to: regionEnd(region), tail: region.kind === "audio" ? 0 : 1, trim: false }] };
}

export const exportTrack = (trackId: string, format?: StudioExportFormat) => exporting("Exporting the track", () => trackPlan(trackId), download, format);

export const exportRegion = (regionId: string, format?: StudioExportFormat) => exporting("Exporting the region", () => regionPlan(regionId), download, format);

async function toLibrary({ id, wavs }: Made, title: string, skipAnalysis: boolean, hidden = false, grid?: NoteGrid | null) {
  const wav = wavs[0];
  const chunkId = wav ? await uploadChunked(wav, `${title}.wav`) : (await api.post<{ chunkId: string }>(`/studio/exports/${id}/chunk`)).chunkId;
  const { song } = await (grid !== undefined ? api.post<{ song: Song }>("/uploads/notes", { chunkId, title, grid }) : api.post<{ song: Song }>("/uploads/chunked", { chunkId, title, skipAnalysis, normalize: false, hidden }));
  if (id) drop(id);
  return song;
}

export const sendToLibrary = () =>
  exporting("Exporting the mix", mixPlan, async (made, [part]) => {
    const title = part?.name ?? "Mix";
    await toLibrary(made, title, true);
    toast.success(`${title} is on its way to your library, look under Uploads`);
  }, "wav");

export type ProjectPart = { kind: "track" | "clip" | "mix"; id: string; title: string; start: number };

export async function partToSong({ kind, id, title, start }: ProjectPart, skipAnalysis: boolean, notes?: NoteFacts) {
  let song: Song | null = null;
  const plan = () => {
    const { doc, parts } = kind === "mix" ? mixPlan() : kind === "track" ? trackPlan(id) : regionPlan(id);
    return { doc: notes ? { ...doc, bpm: notes.plays } : doc, parts: parts.map((p) => ({ ...p, from: start })) };
  };
  const gridOf = ([part]: StudioExportPart[]) => notes && (notes.grid && part ? { ...notes.grid, seconds: ((part.to - part.from) * 60) / notes.plays } : null);
  await exporting("Getting it ready to cover", plan, async (made, parts) => void (song = await toLibrary(made, title.slice(0, 120), skipAnalysis, true, gridOf(parts))), "wav");
  return song as Song | null;
}
