import { readMidi } from "../midi-file";
import { convertProject, type MidiSample } from "./convert";
import type { Incoming, IncomingSound } from "./incoming";
import { readSource, sampleIds } from "./source";
import type { ZipFile } from "./zip";

const midiLimit = 10 * 1024 * 1024;

export async function readBandlab(data: unknown, zip: ZipFile): Promise<Incoming> {
  const source = readSource(data);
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
  const sounds = [...audio].map(([from, id]): IncomingSound => ({ id, name: names.get(from) || "Audio", file: `samples/${from}.wav`, ext: ".wav" }));
  return { title, doc: () => doc, sounds, fonts: [], notes, presets };
}
