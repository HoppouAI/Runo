import { Hono } from "hono";
import { MasterPreviewQuery, SongEditRequest, cropMinSeconds, editSuffix, type Song } from "@runo/shared";
import { masterPreview } from "../audio/master";
import type { AppContext } from "../context";
import { badRequest, parseBody } from "./validate";
import { newId, nowIso } from "../db/database";
import { hasSongAudio, songSourcePath } from "../audio/files";
import { checkQueueLimit } from "../auth/limits";
import { loudnessFilter } from "../audio/ffmpeg";
import { flashInstalled } from "../setup/flash-manifest";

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
    case "dehiss":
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
    if (edit.kind === "dehiss" && !flashInstalled().hissy) return badRequest("The hiss filter is not installed on this server, add it on the ACE Music Flash page in Settings");
    const reference = edit.kind === "master" && edit.masterStyle === "match" ? readyReference(ctx, edit.referenceId, source.id) : null;
    if (reference && "error" in reference) return badRequest(reference.error);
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
    const master = edit.kind === "master" ? { style: edit.masterStyle, intensity: edit.masterIntensity, sourceId: source.id, reference: reference?.song } : undefined;
    ctx.ingest.enqueue({ job: fullJob, songId: id, sourcePath: songSourcePath(source.id), edit: { filter: level || editFilter(edit, source.duration), bitrate: ctx.settings.get().mp3Bitrate, master, dehiss: edit.kind === "dehiss" ? edit.dehissStrength : undefined } });
    return c.json({ song, job: fullJob }, 201);
  });

  app.get("/preview", async (c) => {
    const q = MasterPreviewQuery.safeParse(c.req.query());
    if (!q.success) return badRequest("That preview request is not valid");
    const { songId, style, intensity, referenceId } = q.data;
    const source = ctx.songs.get(songId);
    if (!source || source.status !== "done" || !hasSongAudio(source.id)) return badRequest("The song is not ready");
    let reference: Song | undefined;
    if (style === "match") {
      const found = readyReference(ctx, referenceId, source.id);
      if ("error" in found) return badRequest(found.error);
      reference = found.song;
    }
    try {
      const audio = await masterPreview(source.id, songSourcePath(source.id), style, intensity, reference ? { id: reference.id, path: songSourcePath(reference.id) } : undefined);
      return c.body(new Uint8Array(audio), 200, { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" });
    } catch (err) {
      return badRequest(err instanceof Error ? err.message : "The preview could not be made");
    }
  });

  return app;
}

function readyReference(ctx: AppContext, referenceId: string | undefined, sourceId: string): { song: Song } | { error: string } {
  if (!referenceId) return { error: "Pick a song to match first" };
  if (referenceId === sourceId) return { error: "Pick a different song to match, not the same one" };
  const song = ctx.songs.get(referenceId);
  if (!song || song.status !== "done" || !hasSongAudio(song.id)) return { error: "The song to match is not ready" };
  return { song };
}
