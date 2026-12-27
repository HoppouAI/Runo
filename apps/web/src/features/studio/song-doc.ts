import { StudioDoc, type Song } from "@runo/shared";
import { clamp, newRegion, newTrack, secondsPerBeat } from "./model";

const letters: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function readKey(keyscale: string): Pick<StudioDoc, "key" | "scale"> {
  const m = /^\s*([A-G])\s*([#♯b♭]?)\s*(major|minor)\s*$/i.exec(keyscale);
  const letter = letters[m?.[1]?.toUpperCase() ?? ""];
  if (!m || letter === undefined) return { key: null, scale: "major" };
  const bend = !m[2] ? 0 : "#♯".includes(m[2]) ? 1 : -1;
  return { key: (letter + bend + 12) % 12, scale: m[3]?.toLowerCase() === "minor" ? "minor" : "major" };
}

export function songDoc(song: Pick<Song, "title" | "bpm" | "keyscale" | "timesignature" | "lyrics" | "instrumental">, assetId: string, seconds: number) {
  const beats = parseInt(song.timesignature, 10);
  const doc = StudioDoc.parse({
    bpm: song.bpm > 0 ? clamp(song.bpm, 20, 400) : 120,
    beatsPerBar: beats >= 2 && beats <= 12 ? beats : 4,
    ...readKey(song.keyscale),
    notes: song.instrumental ? "" : song.lyrics,
  });
  const title = song.title.trim().slice(0, 120) || "New Project";
  const region = newRegion({ kind: "audio", name: title, start: 0, length: seconds / secondsPerBeat(doc.bpm), assetId });
  doc.tracks = [newTrack(doc, "audio", { name: title, regions: [region] })];
  return { title, doc };
}
