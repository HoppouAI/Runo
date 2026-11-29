import { Hono } from "hono";
import { SongEditRequest, cropMinSeconds, editSuffix, type Song } from "@runo/shared";
import type { AppContext } from "../context";
import { badRequest, parseBody } from "./validate";
import { newId, nowIso } from "../db/database";
import { hasSongAudio, songSourcePath } from "../audio/files";
import { checkQueueLimit } from "../auth/limits";
import { loudnessFilter } from "../audio/ffmpeg";

const round2 = (n: number) => Math.round(n * 100) / 100;

const edgeFade = 0.015;

function cropFilter(start: number, end: number, duration: number) {
  const len = round2(end - start);
  const parts = [`atrim=start=${round2(start)}:end=${round2(end)}`, "asetpts=PTS-STARTPTS"];
  if (start > 0) parts.push(`afade=t=in:st=0:d=${edgeFade}`);
  if (end < duration) parts.push(`afade=t=out:st=${round2(len - edgeFade)}:d=${edgeFade}`);
  return parts.join(",");
}

export function editFilter(edit: SongEditRequest, duration: number) {
  switch (edit.kind) {
    case "crop":
      return cropFilter(edit.start, edit.end, duration);
    case "reverse":
      return "areverse";
    case "speed": {
      const speed = round2(edit.speed);
      return edit.keepPitch ? `atempo=${speed}` : `aresample=48000,asetrate=${Math.round(48000 * speed)},aresample=48000`;
    }
    case "fade-in":
      return `afade=t=in:st=0:d=${edit.fadeSeconds}`;
    case "fade-out":
      return `afade=t=out:st=${Math.max(0, round2(duration - edit.fadeSeconds))}:d=${edit.fadeSeconds}`;
    case "normalize":
    case "master":
      return "";
  }
}

export function editRoutes(ctx: AppContext) {
  const app = new Hono();

  app.post("/", async (c) => {
    const edit = await parseBody(c, SongEditRequest);
    checkQueueLimit(ctx);
    const source = ctx.songs.get(edit.songId);
    if (!source || source.status !== "done" || !hasSongAudio(source.id)) return badRequest("The source song is not ready");
    const fade = edit.kind === "fade-in" || edit.kind === "fade-out";
    if (fade && edit.fadeSeconds >= source.duration) return badRequest("The fade is longer than the song");
    if (edit.kind === "crop") {
      edit.end = Math.min(edit.end, source.duration);
      if (edit.end - edit.start < cropMinSeconds) return badRequest(`The crop has to be longer than ${cropMinSeconds} second`);
      if (edit.start <= 0.05 && edit.end >= source.duration - 0.05) return badRequest("Move the handles in to crop something off");
    }
    const level = edit.kind === "normalize" ? await loudnessFilter(songSourcePath(source.id)) : "";
    if (edit.kind === "normalize" && !level) return badRequest("This song is already at a normal volume");
    const id = newId();
    const speed = edit.kind === "speed" ? edit.speed : 1;
    const song: Song = {
      ...source,
      id,
      title: `${source.title} (${editSuffix(edit)})`,
      kind: "edit",
      status: "queued",
      error: "",
      parentId: source.id,
      track: "",
      duration: edit.kind === "crop" ? round2(edit.end - edit.start) : round2(source.duration / speed),
      bpm: Math.round(source.bpm * speed),
      keyscale: edit.kind === "speed" && !edit.keepPitch ? "" : source.keyscale,
      seed: -1,
      liked: false,
      disliked: false,
      playCount: 0,
      hasLatent: false,
      artSeed: id,
      createdAt: nowIso(),
      deletedAt: null,
      requestJson: JSON.stringify(edit),
    };
    const job = ctx.jobs.insert(newId(), song.title, edit);
    ctx.songs.insert(song, job.id);
    ctx.events.emit({ type: "song", song });
    const fullJob = ctx.jobs.get(job.id) ?? job;
    ctx.events.emit({ type: "job", job: fullJob });
    const master = edit.kind === "master" ? { style: edit.masterStyle, intensity: edit.masterIntensity } : undefined;
    ctx.ingest.enqueue({ job: fullJob, songId: id, sourcePath: songSourcePath(source.id), edit: { filter: level || editFilter(edit, source.duration), bitrate: ctx.settings.get().mp3Bitrate, master } });
    return c.json({ song, job: fullJob }, 201);
  });

  return app;
}
