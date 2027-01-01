import { Hono } from "hono";
import { rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { BulkSongBody, EmptyTrashBody, canRemove, canReencode, goneTrack, keptTrack, latentEncodable, CreateRequest, removeInfo, removerName, SeparateRequest, separatorNames, isWholeVocal, stemHasVocals, geminiTranscribeModels, lyricsSearchReady, PeaksQuery, SharePatch, SongPatch, SongQuery, toSongSummary, type DescribeResult, type LyricsTranscript, type Song } from "@runo/shared";
import { removeShareVideos } from "../audio/share-video";
import { prepareShareVideo } from "../embed/meta";
import type { AppContext } from "../context";
import { badRequest, notFound, parseBody, parseQuery } from "./validate";
import { hasSongAudio, removeSongFiles, songMp3Path, songSourcePath } from "../audio/files";
import { songPeaks } from "../audio/peaks";
import { LyricSyncError, readLyricSync, removeLyricSync, syncSongLyrics } from "../audio/lyric-sync";
import { ensureLatent } from "../engine/yue2/latent";
import { hasSungLyrics, songSections } from "../audio/sections";
import { toF32Mono16k, toMonoMp3, toWav16k } from "../audio/ffmpeg";
import { paths } from "../config";
import { lyricsAlignerPath } from "../setup/yue2-manifest";
import { localTranscribe } from "../transcribe/local";
import { lyricsListener, qwenTranscribe } from "../transcribe/qwen";
import { openaiTranscribe, whisperServerTranscribe } from "../transcribe/remote";
import { formatLyrics, hasWords, recognizedTitle, transcribeLyrics, type TranscribeResult } from "../transcribe/gemini";
import { describeAudio } from "../transcribe/caption";
import { flashCanDescribe, flashDescribe, styleWriter } from "../engine/flash/describe";
import { knownTempo } from "../engine/flash/tempo";
import { songFeel } from "../transcribe/feel";
import { researchLyrics } from "../transcribe/research";
import { researchNote, researchTranscriptSchema } from "../transcribe/research-prompt";
import { newId, nowIso } from "../db/database";
import { checkQueueLimit } from "../auth/limits";
import { chooseSplit } from "../engine/studio-split";

export function songRoutes(ctx: AppContext) {
  const app = new Hono();

  const engineListen = async (song: Song, signal: AbortSignal) => {
    const latent = await ensureLatent(ctx, song);
    if (!latent) badRequest("This song has no audio the engine can listen to");
    const heard = await ctx.ingest.listen(latent, signal);
    if (!heard) badRequest("The engine is not running, start it under Settings and try again");
    return heard;
  };

  app.get("/", (c) => c.json(ctx.songs.list(parseQuery(c, SongQuery))));

  app.post("/bulk", async (c) => {
    const body = await parseBody(c, BulkSongBody);
    if (body.action === "move" && !body.workspaceId) badRequest("workspaceId is required to move songs");
    const ids = body.ids.filter((id) => ctx.songs.get(id));
    for (const id of ids) {
      if (body.action === "delete") {
        ctx.songs.hardDelete(id);
        await removeSongFiles(id);
        ctx.events.emit({ type: "songRemoved", id });
        continue;
      }
      const song =
        body.action === "trash" ? ctx.songs.softDelete(id)
        : body.action === "restore" ? ctx.songs.restore(id)
        : body.action === "like" ? ctx.songs.update(id, { liked: true, disliked: false })
        : body.action === "unlike" ? ctx.songs.update(id, { liked: false })
        : ctx.songs.update(id, { workspaceId: body.workspaceId });
      if (song) ctx.events.emit({ type: "song", song });
    }
    return c.json({ ok: true, count: ids.length });
  });

  app.post("/trash/empty", async (c) => {
    const body = await parseBody(c, EmptyTrashBody);
    const ids = ctx.songs.trashedIds(body.workspaceId);
    for (const id of ids) {
      ctx.songs.hardDelete(id);
      await removeSongFiles(id);
      ctx.events.emit({ type: "songRemoved", id });
    }
    return c.json({ ok: true, count: ids.length });
  });

  app.get("/:id", (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    if (!song) return notFound("song");
    const parent = song.parentId ? ctx.songs.get(song.parentId) : null;
    return c.json({ song, parent: parent && toSongSummary(parent), children: ctx.songs.children(song.id).map(toSongSummary) });
  });

  app.get("/:id/tempo", async (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    if (!song) return notFound("song");
    return c.json({ bpm: await knownTempo(song) });
  });

  app.post("/:id/separate", async (c) => {
    const body = await parseBody(c, SeparateRequest);
    const source = ctx.songs.get(c.req.param("id"));
    if (!source) return notFound("song");
    if (source.status !== "done" || !hasSongAudio(source.id)) return badRequest("The song is not ready yet");
    const dereverb = body.mode === "dereverb";
    if (dereverb && !canRemove(source, body.remove)) return badRequest(`${removeInfo[body.remove].label} only works on stems that did not go through it yet`);
    const split = chooseSplit(ctx, body, { sung: source.kind === "stem" && isWholeVocal(source.track), songId: source.id });
    if ("problem" in split) return badRequest(split.problem);
    const { plan, choice } = split;
    checkQueueLimit(ctx);
    const jobId = newId();
    const label = `${source.title} (${plan.summary})`;
    const songs: Song[] = plan.outputs.map((out) => {
      const id = newId();
      const track = !dereverb ? out.track : out.track === "reverb" ? goneTrack(body.remove, source.track) : keptTrack(body.remove, source.track);
      const vocal = stemHasVocals(track);
      return {
        ...source,
        id,
        title: `${source.title} (${out.label})`,
        lyrics: vocal ? source.lyrics : "",
        instrumental: !vocal,
        kind: "stem",
        taskType: "extract",
        status: "queued",
        error: "",
        parentId: (dereverb && source.parentId) || source.id,
        track,
        modelName: dereverb ? removerName(body.remove, choice.separator) : separatorNames[choice.separator],
        seed: -1,
        liked: false,
        disliked: false,
        playCount: 0,
        hasLatent: false,
        artSeed: id,
        createdAt: nowIso(),
        deletedAt: null,
        requestJson: JSON.stringify({ task_type: "extract", separate: choice }),
        jobId,
      };
    });
    const request = CreateRequest.parse({ workspaceId: source.workspaceId, title: source.title, audio: { source: { songId: source.id }, mode: "stems" } });
    const job = ctx.jobs.insert(jobId, label, { separate: choice, songId: source.id });
    for (const song of songs) {
      ctx.songs.insert(song, jobId);
      ctx.events.emit({ type: "song", song });
    }
    const fullJob = ctx.jobs.get(jobId) ?? job;
    ctx.events.emit({ type: "job", job: fullJob });
    const tier = source.modelTier ?? ctx.settings.get().modelTier;
    ctx.pipeline.enqueue({
      job: fullJob,
      plan: { tier, engine: "ace", kind: "stem", taskType: "extract", needsLm: false, clips: songs.length, base: {}, yue2: null, needsLyrics: false, title: source.title, caption: source.caption, lyrics: source.lyrics, instrumental: source.instrumental },
      request,
      songIds: songs.map((s) => s.id),
      parts: null,
      sourceSeconds: source.duration,
      separation: { plan, sourceId: source.id },
    });
    return c.json({ job: fullJob, songs }, 201);
  });

  app.get("/:id/peaks", async (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id) || !hasSongAudio(id)) return notFound("audio");
    const { detail } = parseQuery(c, PeaksQuery);
    c.header("cache-control", "private, max-age=31536000, immutable");
    return c.json(await songPeaks(id, detail));
  });

  app.get("/:id/sections", async (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    if (!song) return notFound("song");
    if (hasSungLyrics(song) && (lyricsAlignerPath() || (ctx.engine.status().state === "ready" && ctx.engine.canGenerate()) || ctx.engine.servers.usable("lyrics")) && !(await readLyricSync(song.id))) await syncSongLyrics(ctx, song).catch(() => null);
    else if (latentEncodable(song)) await ensureLatent(ctx, song).catch(() => null);
    return c.json(await songSections(song));
  });

  app.get("/:id/lyric-sync", async (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    return c.json({ sync: await readLyricSync(id) });
  });

  app.post("/:id/lyric-sync", async (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    if (!song) return notFound("song");
    if (song.status !== "done") badRequest("The song is not ready yet");
    try {
      return c.json({ sync: await syncSongLyrics(ctx, song, c.req.query("fresh") === "1") });
    } catch (err) {
      if (err instanceof LyricSyncError) badRequest(err.message);
      throw err;
    }
  });

  app.post("/:id/transcribe", async (c) => {
    const id = c.req.param("id");
    const song = ctx.songs.get(id);
    if (!song) return notFound("song");
    if (!hasSongAudio(id)) badRequest("This song has no audio to listen to yet");
    const settings = ctx.settings.get();
    const provider = lyricsListener(settings);
    const hints = { title: song.title, duration: song.duration, caption: song.caption };
    if (provider === "qwen") {
      const t = await qwenTranscribe({ settings, pcm: await toF32Mono16k(songMp3Path(id)), title: song.title, signal: c.req.raw.signal });
      if (!hasWords(t)) badRequest("Qwen3-ASR could not hear any lyrics in this song");
      return c.json(transcriptResult(t));
    }
    if (provider === "whisper") {
      const wav = await toWav16k(songMp3Path(id));
      if (settings.whisperMode === "server") {
        const t = await whisperServerTranscribe({ settings, local: ctx.local, audio: wav, hints, signal: c.req.raw.signal });
        if (!t.instrumental && !hasWords(t)) badRequest("Whisper could not hear any lyrics in this song");
        return c.json(transcriptResult(t));
      }
      const audioPath = resolve(paths.tmp, `retranscribe-${id}-${Date.now()}.wav`);
      await writeFile(audioPath, wav);
      try {
        const t = await localTranscribe({ audioPath, hints, settings, local: ctx.local, signal: c.req.raw.signal });
        if (!t.instrumental && !hasWords(t)) badRequest("Whisper could not hear any lyrics in this song");
        return c.json(transcriptResult(t));
      } finally {
        await rm(audioPath, { force: true });
      }
    }
    if (provider === "openai") {
      const audio = await toMonoMp3(songMp3Path(id));
      const t = await openaiTranscribe({ settings, local: ctx.local, audio, hints, signal: c.req.raw.signal });
      if (!t.instrumental && !hasWords(t)) badRequest("OpenAI could not hear any lyrics in this song");
      return c.json(transcriptResult(t));
    }
    if (provider === "engine") {
      const heard = await engineListen(song, c.req.raw.signal);
      const instrumental = /^\s*\[instrumental\]\s*$/i.test(heard.lyrics);
      if (!instrumental && !heard.lyrics.trim()) badRequest("The engine could not hear any lyrics in this song");
      return c.json({ lyrics: heard.lyrics.trim(), instrumental, language: heard.vocal_language.slice(0, 8).toLowerCase(), title: "", confidence: "low", model: "Built in analysis", source: "" } satisfies LyricsTranscript);
    }
    const apiKey = settings.geminiApiKey.trim();
    if (!apiKey) badRequest("Add a Gemini or OpenAI setup in Settings under Connections first");
    const audio = await toMonoMp3(songMp3Path(id));
    const signal = c.req.raw.signal;
    const research = lyricsSearchReady(settings);
    const extra = research ? { schema: researchTranscriptSchema, note: researchNote } : {};
    const models = geminiTranscribeModels(settings);
    const t = await transcribeLyrics({ apiKey, audio, hints, signal, models, ...extra });
    if (!t.instrumental && !hasWords(t)) badRequest("Gemini could not hear any lyrics in this song");
    if (!research) return c.json(transcriptResult(t));
    const outcome = await researchLyrics({
      apiKey,
      baseUrl: settings.searxngUrl,
      sources: settings.lyricsSearchSources,
      audio,
      first: t,
      fileName: song.title,
      hints: { title: song.title, duration: song.duration },
      signal,
      models,
    });
    return c.json(transcriptResult(outcome.transcript));
  });

  app.post("/:id/reencode", (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    if (!song) return notFound("song");
    if (!canReencode(song)) badRequest("Only uploaded, edited, separated, Flash and YuE2 audio can be encoded again, ACE-Step songs already have their own latents");
    if (song.status !== "done" || !hasSongAudio(song.id)) badRequest("The song is not ready yet");
    if (!ctx.engine.canEncode()) badRequest("Finish setup first, the engine or models are not installed");
    checkQueueLimit(ctx);
    const job = ctx.jobs.insert(newId(), `Re-encode ${song.title}`, { reencode: song.id });
    ctx.events.emit({ type: "job", job });
    ctx.ingest.enqueue({ job, songId: song.id, sourcePath: songSourcePath(song.id), reencode: true });
    return c.json({ job }, 201);
  });

  app.post("/:id/describe", async (c) => {
    const id = c.req.param("id");
    const song = ctx.songs.get(id);
    if (!song) return notFound("song");
    if (!hasSongAudio(id)) badRequest("This song has no audio to listen to yet");
    const settings = ctx.settings.get();
    const writer = styleWriter(settings, ctx.ingest.canListen());
    if (writer === "engine") {
      const heard = await engineListen(song, c.req.raw.signal);
      if (!heard.caption) badRequest("The engine did not describe the sound, try again");
      return c.json({ caption: heard.caption, model: "Built in analysis", bpm: heard.bpm || undefined, keyscale: heard.keyscale || undefined, timesignature: heard.timesignature || undefined, language: heard.vocal_language || undefined } satisfies DescribeResult);
    }
    if (writer === "flash") {
      if (!flashCanDescribe(settings)) badRequest("Flash needs its song encoder and language model tokenizer to describe songs, add them in Settings under ACE Music Flash");
      const said = await flashDescribe(ctx.flash, song, () => undefined, c.req.raw.signal);
      if (!said.caption) badRequest("Flash did not describe the sound, try again");
      return c.json({ caption: said.caption, model: "ACE Music Flash", bpm: said.bpm, keyscale: said.keyscale, timesignature: said.timesignature, language: said.language } satisfies DescribeResult);
    }
    if (writer !== "gemini") badRequest("Add a Gemini API key in Settings under AI first");
    const [audio, feel] = await Promise.all([toMonoMp3(songMp3Path(id)), songFeel(song, ctx.yue2, c.req.raw.signal)]);
    const result = await describeAudio({
      apiKey: settings.geminiApiKey.trim(),
      audio,
      hints: { title: song.title, duration: song.duration, lyrics: song.instrumental ? "" : song.lyrics, ...feel },
      signal: c.req.raw.signal,
    });
    if (!result.caption) badRequest("Gemini did not describe the sound, try again");
    return c.json(result satisfies DescribeResult);
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const before = ctx.songs.get(id);
    if (!before) return notFound("song");
    const patch = await parseBody(c, SongPatch);
    if (patch.liked) patch.disliked = false;
    if (patch.disliked) patch.liked = false;
    if (patch.lyrics !== undefined && patch.instrumental === undefined) patch.instrumental = /^\s*\[instrumental\]\s*$/i.test(patch.lyrics);
    if (patch.vocalLanguage !== undefined) patch.vocalLanguage = patch.vocalLanguage.trim().toLowerCase();
    if (patch.lyrics !== undefined && patch.lyrics.trim() !== before.lyrics.trim()) await removeLyricSync(id);
    const song = ctx.songs.update(id, patch);
    if (song) ctx.events.emit({ type: "song", song });
    return c.json(song);
  });

  app.get("/:id/share", (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    return c.json(ctx.shares.forSong(id));
  });

  app.put("/:id/share", async (c) => {
    const id = c.req.param("id");
    const song = ctx.songs.get(id);
    if (!song) return notFound("song");
    if (song.status !== "done") badRequest("Wait for the song to finish before sharing it");
    const share = ctx.shares.upsert(id, await parseBody(c, SharePatch));
    prepareShareVideo(ctx, share.token);
    return c.json(share);
  });

  app.post("/:id/share/reset", (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    return c.json(ctx.shares.resetToken(id) ?? notFound("share"));
  });

  app.delete("/:id/share", (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    ctx.shares.remove(id);
    void removeShareVideos(id);
    return c.json({ ok: true });
  });

  app.post("/:id/play", (c) => {
    ctx.songs.incrementPlay(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.delete("/:id", (c) => {
    const id = c.req.param("id");
    const song = ctx.songs.get(id);
    if (!song) return notFound("song");
    const updated = ctx.songs.softDelete(id);
    if (updated) ctx.events.emit({ type: "song", song: updated });
    return c.json(updated);
  });

  app.post("/:id/restore", (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    const updated = ctx.songs.restore(id);
    if (updated) ctx.events.emit({ type: "song", song: updated });
    return c.json(updated);
  });

  app.delete("/:id/permanent", async (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    ctx.songs.hardDelete(id);
    await removeSongFiles(id);
    ctx.events.emit({ type: "songRemoved", id });
    return c.json({ ok: true });
  });

  return app;
}

function transcriptResult(t: TranscribeResult): LyricsTranscript {
  return {
    lyrics: formatLyrics(t),
    instrumental: t.instrumental,
    language: t.language.slice(0, 8).toLowerCase(),
    title: recognizedTitle(t),
    confidence: t.confidence,
    model: t.model,
    source: t.source ?? "",
  };
}
