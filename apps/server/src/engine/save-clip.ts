import type { AceRequest, AceRequestInput } from "@runo/shared";
import { toMp3 } from "../audio/ffmpeg";
import { latentDuration, writeSongFiles } from "../audio/files";
import { isDropped } from "./clips";
import { titleFrom, type Plan } from "./mapping";
import type { TrackResult } from "./multipart";
import type { PipelineDeps } from "./pipeline";

export async function saveClip(deps: PipelineDeps, songId: string, track: TrackResult, request: AceRequestInput, engineSeed: number, plan: Plan) {
  const bitrate = Number(plan.base.mp3_bitrate ?? 320);
  const audio = track.audioType.includes("wav") ? await toMp3(track.audio, bitrate) : track.audio;
  if (isDropped(songId)) return;
  await writeSongFiles(songId, audio, track.latent);
  if (isDropped(songId)) return;
  const requested = Number(request.seed ?? -1);
  const duration = track.latent ? latentDuration(track.latent.length) : Number(request.duration ?? 0);
  const song = deps.songs.update(songId, {
    status: "done",
    error: "",
    duration,
    hasLatent: !!track.latent,
    seed: requested >= 0 ? requested : engineSeed,
    requestJson: JSON.stringify({ ...request, vae_model: request.vae_model || deps.engine.vaeModel(), ...plan.extras }),
  });
  if (song) deps.events.emit({ type: "song", song });
}

export function applyMetadata(deps: PipelineDeps, songId: string, filled: AceRequest, plan: Plan) {
  const current = deps.songs.get(songId);
  const title = current && current.title !== "Untitled" ? current.title : titleFrom(filled.lyrics, filled.caption, "Untitled");
  const song = deps.songs.update(songId, {
    title,
    caption: filled.caption || plan.caption,
    lyrics: filled.lyrics,
    bpm: filled.bpm || plan.meta?.bpm || 0,
    keyscale: filled.keyscale || plan.meta?.keyscale || "",
    timesignature: filled.timesignature || plan.meta?.timesignature || "",
    vocalLanguage: filled.vocal_language,
    duration: filled.duration,
    seed: filled.seed,
  });
  if (song) deps.events.emit({ type: "song", song });
}
