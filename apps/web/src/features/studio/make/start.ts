import type { Job, Song } from "@runo/shared";
import { snapBeat } from "../actions";
import { holdStems } from "../engine/assets";
import { player } from "../engine/player";
import { withSongs } from "../song-tracks";
import { maxTracks } from "../split-doc";
import { mayEdit, useStudio } from "../studio-store";
import { useMake, type MakeKind } from "./make-store";
import { hasClips } from "./request";
import type { Source } from "./source";

const guess = 180;
const maxAtOnce = 50;

export function noRoom(clips: number) {
  const { doc } = useStudio.getState();
  if (doc.tracks.length + clips > maxTracks) return `A project can have ${maxTracks} tracks, remove some first`;
  if (doc.splits.length + clips > maxAtOnce) return "This project already has a lot in the works, wait for some of it first";
  return "";
}

type Started = { job: Pick<Job, "id">; songs: Pick<Song, "id">[]; projectId: string; kind: MakeKind; title: string; seconds: number; match: boolean; source: Source | null };

export function songsStarted({ job, songs, projectId, kind, title, seconds, match, source }: Started) {
  const start = source?.start ?? null;
  const original = source?.muteTrack ?? "";
  useMake.getState().addRun({ jobId: job.id, projectId, songIds: songs.map((s) => s.id), kind, start, muteTrack: original, at: Date.now() });
  useMake.setState({ tab: "results" });
  const { projectId: open, doc } = useStudio.getState();
  if (open !== projectId || !mayEdit()) return;
  const empty = !hasClips(doc);
  const playhead = player.playing ? player.origin : player.position();
  const name = (title.trim() || (source ? `${source.title} (Cover)` : "New song")).slice(0, 190);
  for (const { id } of songs) holdStems(id, [id]);
  useStudio.getState().edit((now) =>
    withSongs(now, {
      job: job.id,
      songs: songs.map(({ id }, i) => ({ id, name: songs.length > 1 ? `${name} ${i + 1}` : name })),
      start: start ?? (empty ? 0 : Math.max(0, snapBeat(playhead))),
      seconds: seconds || guess,
      original,
      muteOriginal: useMake.getState().muteOld,
      tempo: empty && !match ? now.bpm : 0,
    }),
  );
  const { doc: after, selectTrack } = useStudio.getState();
  const made = after.tracks.find((t) => t.regions.some((r) => r.assetId === songs[0]?.id));
  if (made) selectTrack(made.id);
}
