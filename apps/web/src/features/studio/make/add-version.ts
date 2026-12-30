import type { Song, StudioDoc } from "@runo/shared";
import { importSongs } from "../actions";
import { player } from "../engine/player";
import { clamp } from "../model";
import { readKey } from "../song-doc";
import { mayEdit, useStudio } from "../studio-store";
import { useMake, type Run } from "./make-store";
import { hasClips } from "./request";

export const trackOf = (doc: StudioDoc, songId: string) => doc.tracks.find((t) => t.regions.some((r) => r.assetId === songId));

export function hearVersion(run: Run, songId: string) {
  const { doc, edit, look, selectTrack } = useStudio.getState();
  const mine = trackOf(doc, songId);
  if (!mine || !mayEdit()) return;
  const others = run.songIds.flatMap((id) => (id === songId ? [] : (trackOf(doc, id)?.id ?? [])));
  const only = (d: StudioDoc) => ({ ...d, tracks: d.tracks.map((t) => (t.id === mine.id ? { ...t, mute: false } : others.includes(t.id) ? { ...t, mute: true, solo: false } : t)) });
  edit(only);
  look(only);
  selectTrack(mine.id);
}

export async function addVersion(run: Run, song: Song) {
  if (!mayEdit()) return false;
  const { doc, projectId, edit, setTempo, selectTrack } = useStudio.getState();
  const fresh = !hasClips(doc);
  const original = doc.tracks.find((t) => t.id === run.muteTrack);
  if (fresh && song.bpm > 0) setTempo(clamp(song.bpm, 20, 400));
  if (fresh && doc.key === null) edit((d) => ({ ...d, ...readKey(song.keyscale) }));
  if (original) selectTrack(original.id);
  const before = new Set(useStudio.getState().doc.tracks.map((t) => t.id));
  await importSongs([{ id: song.id, title: song.title }], { beat: fresh ? 0 : (run.start ?? player.position()) });
  const now = useStudio.getState();
  if (now.projectId !== projectId || now.doc.tracks.every((t) => before.has(t.id))) return false;
  if (original && useMake.getState().muteOld) {
    now.editTrack(original.id, { mute: true });
    now.lookTrack(original.id, { mute: true });
  }
  return true;
}
