import { fontKey, fontSound, kitBank, museFont, type StudioDoc, type StudioTrack } from "@runo/shared";
import { hitOf, zonesFor } from "./font-voice";
import { loadFont, openSample, useFonts } from "./fonts";
import { pluginVoice } from "./plugins";

const standIns = ["grand", "bells", "drawbar", "steel", "finger", "violin", "synthstrings", "brass", "squarelead", "flute", "sawlead", "warmpad", "airpad", "kalimba", "marimba", "airpad"];

const opened = new WeakMap<StudioTrack, Promise<void>>();
const done = new WeakSet<StudioTrack>();

function museOf(track: StudioTrack) {
  if (track.type !== "instrument" || pluginVoice(track)) return null;
  const sound = fontSound(track.instrument);
  return sound?.id === museFont ? sound : null;
}

export function soundNow(instrument: string) {
  const sound = fontSound(instrument);
  if (sound?.id !== museFont || !useFonts.getState().failed[fontKey(sound)]) return instrument;
  return sound.bank === kitBank ? "kit-band" : (standIns[sound.program >> 3] ?? "grand");
}

async function openTrack(track: StudioTrack, { bank, program, id }: { bank: number; program: number; id: string }) {
  const loaded = await loadFont(fontKey({ id, bank, program }));
  const played = new Set(track.regions.flatMap((r) => r.notes.map((n) => n.pitch * 128 + hitOf(n.velocity))));
  const samples = new Set([...played].flatMap((note) => zonesFor(loaded, bank, program, note >> 7, note & 127).map((z) => z.sample)));
  await Promise.all([...samples].map((sample) => openSample(loaded, sample)));
}

export function loadMuse(track: StudioTrack) {
  const hit = opened.get(track);
  if (hit) return hit;
  const sound = museOf(track);
  const work = sound ? openTrack(track, sound).catch(() => undefined) : Promise.resolve();
  opened.set(track, work);
  void work.then(() => done.add(track));
  return work;
}

export const museReady = (doc: StudioDoc) => doc.tracks.every((t) => !museOf(t) || done.has(t));
export const loadMuses = (doc: StudioDoc) => Promise.all(doc.tracks.map(loadMuse));
