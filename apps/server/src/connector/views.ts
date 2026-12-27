import { tierInfo, type Job, type Song, type SongSummary } from "@runo/shared";
import type { Host } from "./host";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function compact<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false && !(Array.isArray(v) && v.length === 0))) as Partial<T>;
}

export function songView(host: Host, song: Song | SongSummary, full = false) {
  const done = song.status === "done";
  return compact({
    id: song.id,
    title: song.title,
    status: song.status,
    error: song.error,
    kind: "label" in song && song.label ? song.label : song.kind,
    model: song.modelTier ? tierInfo[song.modelTier].label : undefined,
    seconds: song.duration ? Math.round(song.duration * 100) / 100 : undefined,
    length: song.duration ? clock(song.duration) : undefined,
    bpm: song.bpm || undefined,
    key: song.keyscale,
    instrumental: song.instrumental,
    liked: song.liked,
    made_from: song.parentId,
    part: song.track,
    workspace: song.workspaceId === "default" ? undefined : song.workspaceId,
    in_trash: !!song.deletedAt,
    created: song.createdAt,
    styles: full ? song.caption : song.caption.slice(0, 160),
    lyrics: full && "lyrics" in song ? song.lyrics : undefined,
    seed: full && song.seed >= 0 ? song.seed : undefined,
    listen: done ? host.audioLink(song.id, song.title) : undefined,
    page: `${host.base}/song/${song.id}`,
  });
}

export function jobView(job: Job) {
  return compact({ id: job.id, label: job.label, stage: job.stage, error: job.error, songs: job.songIds });
}

export function started(host: Host, { job, songs }: { job: Job; songs: Song[] }) {
  return {
    job: job.id,
    status: "started",
    songs: songs.map((s) => ({ id: s.id, title: s.title, page: `${host.base}/song/${s.id}` })),
    next: "Call wait_for with the job id to know when it is ready.",
  };
}
