import type { SongPlan, SongStream, StudioDoc, StudioSplit } from "@runo/shared";
import { clamp, newRegion, newTrack, retempo, secondsPerBeat } from "./model";
import { readKey } from "./song-doc";

export type NewSongs = { job: string; songs: { id: string; name: string }[]; start: number; seconds: number; original: string; muteOriginal: boolean; tempo: number };
export type MadeSong = SongPlan & { title: string };

const songSplit = (doc: StudioDoc, id: string) => doc.splits.find((s) => s.jobId === id && s.song);
const withSplit = (doc: StudioDoc, id: string, song: Partial<NonNullable<StudioSplit["song"]>>) => doc.splits.map((s) => (s.jobId === id && s.song ? { ...s, song: { ...s.song, ...song } } : s));

export function withSongs(doc: StudioDoc, { job, songs, start, seconds, original, muteOriginal, tempo }: NewSongs): StudioDoc {
  const at = doc.tracks.findIndex((t) => t.id === original);
  const source = doc.tracks[at];
  const tracks = [...doc.tracks];
  const splits = [...doc.splits];
  for (const [i, { id, name }] of songs.entries()) {
    const region = newRegion({ kind: "audio", name, start, length: seconds / secondsPerBeat(doc.bpm), assetId: id });
    const track = newTrack({ ...doc, tracks }, "audio", { name, mute: i > 0, groupId: source?.groupId ?? "", regions: [region] });
    tracks.splice(source ? at + 1 + i : tracks.length, 0, track);
    splits.push({ jobId: id, kind: "song", muteTrack: source && muteOriginal && i === 0 ? source.id : "", muted: false, assets: [id], song: { job, name, number: songs.length > 1 ? i + 1 : 0, seconds, tempo } });
  }
  return { ...doc, tracks, splits };
}

export function stretchSong(doc: StudioDoc, id: string, seconds: number): StudioDoc {
  const song = songSplit(doc, id)?.song;
  if (!song || seconds <= 0 || Math.abs(song.seconds - seconds) < 0.01) return doc;
  const spb = secondsPerBeat(doc.bpm);
  const tracks = doc.tracks.map((t) => {
    if (!t.regions.some((r) => r.assetId === id)) return t;
    const regions = t.regions.flatMap((r) => {
      if (r.assetId !== id || r.loop || r.rate !== 1) return [r];
      const end = r.offset + r.length * spb;
      if (end <= seconds && Math.abs(end - song.seconds) > 0.05) return [r];
      return seconds - r.offset > 0.05 ? [{ ...r, length: (seconds - r.offset) / spb }] : [];
    });
    return { ...t, regions };
  });
  return { ...doc, tracks, splits: withSplit(doc, id, { seconds }) };
}

const roomStep = 30;

export function songLength(known: number, { seconds, final, plan }: SongStream) {
  if (final) return seconds;
  if (seconds > known) return (Math.floor(seconds / roomStep) + 2) * roomStep;
  return plan?.seconds && plan.seconds >= seconds ? plan.seconds : known;
}

export function followStream(doc: StudioDoc, stream: SongStream): StudioDoc {
  const next = takeTempo(doc, stream.songId, stream.plan);
  const song = songSplit(next, stream.songId)?.song;
  return song ? stretchSong(next, stream.songId, songLength(song.seconds, stream)) : next;
}

export function takeTempo(doc: StudioDoc, id: string, plan: SongPlan | undefined): StudioDoc {
  const song = songSplit(doc, id)?.song;
  if (!song?.tempo || !plan?.bpm) return doc;
  const splits = doc.splits.map((s) => (s.song ? { ...s, song: { ...s.song, tempo: 0 } } : s));
  if (doc.bpm !== song.tempo) return { ...doc, splits };
  const beats = parseInt(plan.timesignature, 10);
  return {
    ...retempo(doc, clamp(plan.bpm, 20, 400)),
    ...(doc.key === null ? readKey(plan.keyscale) : {}),
    ...(beats >= 2 && beats <= 12 ? { beatsPerBar: beats } : {}),
    splits,
  };
}

export function finishSong(doc: StudioDoc, id: string, made: MadeSong): StudioDoc {
  const song = songSplit(doc, id)?.song;
  if (!song) return doc;
  const next = stretchSong(takeTempo(doc, id, made), id, made.seconds);
  const title = made.title.trim();
  if (!title || /^untitled( \d+)?$/i.test(title)) return next;
  const name = (song.number > 0 && !title.endsWith(` ${song.number}`) ? `${title} ${song.number}` : title).slice(0, 200);
  const tracks = next.tracks.map((t) => {
    if (!t.regions.some((r) => r.assetId === id)) return t;
    return { ...t, name: t.name === song.name ? name : t.name, regions: t.regions.map((r) => (r.assetId === id && r.name === song.name ? { ...r, name } : r)) };
  });
  return { ...next, tracks };
}
