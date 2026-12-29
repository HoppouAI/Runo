import type { StudioPattern, StudioRegion, StudioTrackType } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { startingEffects } from "./engine/effects";
import type { BeatStarter } from "./engine/drums";
import { player } from "./engine/player";
import { isVoiceEffect } from "./engine/plugins";
import { startRecording, stopRecording } from "./engine/recorder";
import { songAsset, uploadAsset, type LoadedAsset } from "./engine/uploads";
import { gridBeats, newRegion, newTrack, regionEnd, secondsPerBeat, snapTo } from "./model";
import type { PresetChoice } from "./presets";
import { mayEdit, useStudio } from "./studio-store";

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

export function applyPreset(trackId: string, preset: PresetChoice | null) {
  useStudio.getState().editTrack(trackId, (t) => ({
    ...t,
    effects: [...t.effects.filter(isVoiceEffect), ...(preset?.make() ?? [])],
    presetName: preset?.name ?? "",
    effectsOn: true,
    automation: Object.fromEntries(Object.entries(t.automation).filter(([key]) => !key.startsWith("fx:") || t.effects.some((e) => isVoiceEffect(e) && key.startsWith(`fx:${e.id}:`)))),
  }));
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

export const projectFile = (file: File) => /\.(runo|bandlab)$/i.test(file.name);

export async function openProject(file: File, progress: (text: string) => void, folderId = "") {
  try {
    if (!projectFile(file)) throw new Error("Pick a .runo or .bandlab project file");
    const { openProjectFile } = await import("./project-file/open");
    await openProjectFile(file, progress, folderId);
  } catch (err) {
    say(err);
  }
}

const byTouch = () => matchMedia("(pointer: coarse)").matches;
export const pickProject = (progress: (text: string) => void, folderId = "") => pickFiles(byTouch() ? "" : ".runo,.bandlab", false, ([file]) => file && void openProject(file, progress, folderId));
export const showBusy = (busy: string) => useStudio.getState().set({ busy });

export async function importFiles(files: File[], where: Placement = {}) {
  const { set } = useStudio.getState();
  const project = files.find(projectFile);
  if (project) return openProject(project, showBusy);
  if (!mayEdit()) return;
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
  if (!mayEdit()) return;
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
  if (player.playing) return player.pause();
  void player.play().catch(say);
}

export function toggleRecord() {
  if (!mayEdit()) return;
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
