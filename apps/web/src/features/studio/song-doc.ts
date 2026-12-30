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

type SongPart = { song: Pick<Song, "title" | "bpm" | "keyscale" | "timesignature" | "lyrics" | "instrumental">; assetId: string; seconds: number };

export function songsDoc(parts: SongPart[]) {
  const songs = parts.map((p) => p.song);
  const timed = songs.find((s) => s.bpm > 0) ?? songs[0];
  const beats = parseInt(timed?.timesignature ?? "", 10);
  const doc = StudioDoc.parse({
    bpm: timed && timed.bpm > 0 ? clamp(timed.bpm, 20, 400) : 120,
    beatsPerBar: beats >= 2 && beats <= 12 ? beats : 4,
    ...readKey(timed?.keyscale ?? ""),
    notes: songs.find((s) => !s.instrumental && s.lyrics.trim())?.lyrics ?? "",
  });
  for (const { song, assetId, seconds } of parts) {
    const name = song.title.trim().slice(0, 120) || "Song";
    const region = newRegion({ kind: "audio", name, start: 0, length: seconds / secondsPerBeat(doc.bpm), assetId });
    doc.tracks = [...doc.tracks, newTrack(doc, "audio", { name, regions: [region] })];
  }
  const first = songs[0]?.title.trim() || "New Project";
  return { title: songs.length > 1 ? `${first.slice(0, 100)} and ${songs.length - 1} more` : first.slice(0, 120), doc };
}

export const songDoc = (song: SongPart["song"], assetId: string, seconds: number) => songsDoc([{ song, assetId, seconds }]);
