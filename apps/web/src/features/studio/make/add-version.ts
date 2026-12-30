import type { Song } from "@runo/shared";
import { importSongs } from "../actions";
import { player } from "../engine/player";
import { clamp } from "../model";
import { readKey } from "../song-doc";
import { mayEdit, useStudio } from "../studio-store";
import { useMake, type Run } from "./make-store";
import { hasClips } from "./request";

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
  if (original && useMake.getState().cover.muteOld) now.editTrack(original.id, { mute: true });
  return true;
}
