import type { StudioDoc, StudioPattern, StudioRegion, StudioTrackType } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { songAsset, splitOf, uploadAsset, type LoadedAsset } from "./engine/assets";
import { presetEffects, startingEffects, type FxPreset } from "./engine/effects";
import type { BeatStarter } from "./engine/drums";
import { player } from "./engine/player";
import { startRecording, stopRecording } from "./engine/recorder";
import { bufferToWav, renderDoc, saveBlob, trimTail } from "./engine/render";
import { findRegion, gridBeats, newRegion, newTrack, regionEnd, secondsPerBeat, snapTo } from "./model";
import { useStudio } from "./studio-store";

export const say = (err: unknown) => {
  toast.error(err instanceof Error ? err.message : "Something went wrong");
};

export const currentGrid = () => {
  const { grid, doc, pxPerBeat } = useStudio.getState();
  return gridBeats(grid, doc.beatsPerBar, pxPerBeat);
};

export const snapBeat = (beat: number, free = false) => (useStudio.getState().snap && !free ? snapTo(beat, currentGrid()) : beat);

export function addTrack(kind: StudioTrackType | "guitar" | "bass", patch: Parameters<typeof newTrack>[2] = {}) {
  const { doc, addTrack: add, set } = useStudio.getState();
  const names = { guitar: "Guitar", bass: "Bass" } as const;
  const type = kind === "guitar" || kind === "bass" ? "audio" : kind;
  const extra = kind === "guitar" || kind === "bass" ? { name: names[kind], effects: startingEffects(kind), presetName: kind === "guitar" ? "Sparkling Clean" : "Solid Bass" } : {};
  const track = newTrack(doc, type, { ...extra, ...patch });
  add(track);
  set({ bottom: type === "audio" ? (kind === "audio" ? "tune" : "effects") : type === "instrument" ? "instrument" : type });
  return track.id;
}

export function applyPreset(trackId: string, preset: FxPreset | null) {
  useStudio.getState().editTrack(trackId, { effects: presetEffects(preset ?? undefined), presetName: preset?.name ?? "", effectsOn: true });
}

type Placement = { trackId?: string | null; beat?: number };

function place(loaded: LoadedAsset, name: string, where: Placement) {
  const { doc, addRegion, bottom } = useStudio.getState();
  const target = doc.tracks.find((t) => t.id === where.trackId && t.type === "audio");
  const start = where.beat ?? player.position();
  const length = loaded.buffer.duration / secondsPerBeat(doc.bpm);
  const region = newRegion({ kind: "audio", name, start, length, assetId: loaded.asset.id });
  if (target) return addRegion(target.id, region);
  addTrack("audio", { name, regions: [region] });
  useStudio.getState().set({ regionIds: [region.id], bottom: bottom ? "editor" : null });
}

export const audioFile = (file: File) => file.type.startsWith("audio/") || /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|webm|mp4)$/i.test(file.name);
export const midiFile = (file: File) => /\.midi?$/i.test(file.name);

export async function importFiles(files: File[], where: Placement = {}) {
  const { set } = useStudio.getState();
  const wanted = files.filter((f) => audioFile(f) || midiFile(f));
  if (wanted.length < files.length) toast.error(wanted.length === 0 ? "That file type is not supported here" : "Some files were skipped, only audio and MIDI work here");
  await player.prepare().catch(() => undefined);
  const beat = where.beat ?? player.position();
  for (const [index, file] of wanted.entries()) {
    const name = file.name.replace(/\.[^.]+$/, "");
    try {
      if (midiFile(file)) {
        const { addMidiFile } = await import("./midi-file");
        addMidiFile(await file.arrayBuffer(), name, beat);
        continue;
      }
      set({ busy: `Adding ${name}` });
      const loaded = await uploadAsset(file, file.name, (ratio) => set({ busy: `Adding ${name}, ${Math.round(ratio * 100)}%` }));
      place(loaded, name, { beat, trackId: index === 0 ? where.trackId : null });
    } catch (err) {
      say(err);
    }
  }
  set({ busy: "" });
}

export async function importSongs(songs: { id: string; title: string }[], where: Placement = {}) {
  const { set } = useStudio.getState();
  const beat = where.beat ?? player.position();
  for (const [index, song] of songs.entries()) {
    set({ busy: `Adding ${song.title}` });
    try {
      place(await songAsset(song.id), song.title, { beat, trackId: index === 0 ? where.trackId : null });
    } catch (err) {
      say(err);
    }
  }
  set({ busy: "" });
}

export function pickFiles(accept: string, multiple: boolean, use: (files: File[]) => void) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = multiple;
  input.onchange = () => {
    const files = Array.from(input.files ?? []);
    if (files.length > 0) use(files);
  };
  input.click();
}

export const pickAudio = (where: Placement = {}) => pickFiles("audio/*,.mid,.midi,.flac,.wav,.mp3,.ogg,.m4a", true, (files) => void importFiles(files, where));

async function exporting<T>(label: string, work: () => Promise<T>) {
  const { set } = useStudio.getState();
  set({ busy: label });
  try {
    return await work();
  } catch (err) {
    say(err);
    return null;
  } finally {
    set({ busy: "" });
  }
}

export async function renderMixdown(doc: StudioDoc) {
  const spb = secondsPerBeat(doc.bpm);
  const end = Math.max(...doc.tracks.flatMap((t) => t.regions.map(regionEnd)), 0);
  return trimTail(await renderDoc(doc, { tail: 6 }), end * spb);
}

export function exportMixdown() {
  const { doc, title } = useStudio.getState();
  return exporting("Exporting the mix", async () => saveBlob(bufferToWav(await renderMixdown(doc)), `${title}.wav`));
}

export function exportStems() {
  const { doc, title, set } = useStudio.getState();
  return exporting("Exporting stems", async () => {
    const tracks = doc.tracks.filter((t) => t.regions.length > 0);
    if (tracks.length === 0) throw new Error("There is nothing to export yet");
    if (tracks.some((t) => t.regions.some(splitOf))) throw new Error("Some stems are still being split, export once they are in");
    const end = Math.max(...tracks.flatMap((t) => t.regions.map(regionEnd)));
    for (const [i, track] of tracks.entries()) {
      set({ busy: `Exporting ${track.name}, ${i + 1} of ${tracks.length}` });
      const audio = await renderDoc(doc, { trackIds: [track.id], master: false, from: 0, to: end });
      saveBlob(bufferToWav(audio), `${title} ${String(i + 1).padStart(2, "0")} ${track.name}.wav`);
      await new Promise((r) => setTimeout(r, 350));
    }
  });
}

export function exportTrack(trackId: string) {
  const { doc, title } = useStudio.getState();
  const track = doc.tracks.find((t) => t.id === trackId);
  return exporting("Exporting the track", async () => {
    if (!track?.regions.length) throw new Error("That track is empty");
    if (track.regions.some(splitOf)) throw new Error("That track is still being split");
    saveBlob(bufferToWav(await renderDoc(doc, { trackIds: [trackId], master: false, from: 0, to: Math.max(...track.regions.map(regionEnd)) })), `${title} ${track.name}.wav`);
  });
}

export function exportRegion(regionId: string) {
  const { doc } = useStudio.getState();
  const found = findRegion(doc, regionId);
  if (!found) return;
  const { track, region } = found;
  return exporting("Exporting the region", async () => {
    const plain = { ...track, regions: [region], effects: [], reverb: 0, automation: {}, volume: 0, pan: 0, tune: { ...track.tune, on: false } };
    const audio = await renderDoc({ ...doc, tracks: [plain] }, { trackIds: [track.id], master: false, from: region.start, to: regionEnd(region), tail: region.kind === "audio" ? 0 : 1 });
    saveBlob(bufferToWav(audio), `${region.name}.wav`);
  });
}

export function setCycleTo(region: StudioRegion) {
  useStudio.getState().edit((doc) => ({ ...doc, cycle: { on: true, start: region.start, end: regionEnd(region) } }));
}

export function toggleCycle() {
  useStudio.getState().edit((doc) => {
    const { cycle } = doc;
    const valid = cycle.end - cycle.start > 0.05;
    return { ...doc, cycle: valid ? { ...cycle, on: !cycle.on } : { on: true, start: 0, end: doc.beatsPerBar } };
  });
}

export function togglePlay() {
  const { recording } = useStudio.getState();
  if (recording) return void stopRecording().catch(say);
  if (player.playing) return player.stop();
  void player.play().catch(say);
}

export function toggleRecord() {
  const { recording, trackId } = useStudio.getState();
  if (recording) return void stopRecording().catch(say);
  if (!trackId) addTrack("audio");
  void startRecording().catch(say);
}

export function starterTrack(starter: BeatStarter | null) {
  const { doc, setTempo } = useStudio.getState();
  const bar = doc.beatsPerBar;
  const empty: StudioPattern = { bars: 1, steps: {} };
  const region = (pattern: "A" | "B", at: number) => newRegion({ kind: "pattern", name: pattern, start: at * bar, length: 4 * bar, pattern });
  if (starter && doc.tracks.every((t) => t.regions.length === 0)) setTempo(starter.bpm);
  addTrack("drums", starter ? { instrument: starter.kit, patterns: { A: starter.a, B: starter.b }, regions: [region("A", 0), region("B", 4)] } : { patterns: { A: empty } });
}
