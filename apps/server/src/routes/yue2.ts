import { Hono } from "hono";
import { ReviseBody, Yue2PlanBody, Yue2ScoreMode, Yue2TranscribeBody, type ReviseSession, type Song, type Yue2ScoreOrigin, type Yue2SongScore, type Yue2SourceScore } from "@runo/shared";
import { z } from "zod";
import type { AppContext } from "../context";
import { badRequest, notFound, parseBody, parseQuery } from "./validate";
import { checkMaintenance } from "../auth/limits";
import { hasSongAudio } from "../audio/files";
import { readCachedAbc } from "../engine/yue2/abc";
import { agentReady, reviseScore } from "../assist/score-agent";
import { AssistError } from "../assist/common";

const ModeQuery = z.object({ mode: Yue2ScoreMode.default("melody") });

function request(song: Song): Record<string, unknown> {
  try {
    return JSON.parse(song.requestJson) as Record<string, unknown>;
  } catch {
    return {};
  }
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

export function songScore(song: Song): Yue2SongScore {
  const req = request(song);
  const abc = text(req.abc);
  const origin = (text(req.score_origin) || (abc ? (song.kind === "cover" ? "transcribed" : "planned") : "none")) as Yue2ScoreOrigin;
  return { abc, origin, cot: text(req.cot), sourceId: song.kind === "cover" ? song.parentId : null };
}

export function yue2Routes(ctx: AppContext) {
  const app = new Hono();

  const needsEngine = () => {
    if (ctx.yue2.status().state === "missing") badRequest("YuE2 is not installed on this server");
  };

  app.post("/plan", async (c) => {
    checkMaintenance(ctx);
    const body = await parseBody(c, Yue2PlanBody);
    if (body.engine === "flash") {
      if (ctx.flash.status().state === "missing") badRequest("ACE Music Flash is not installed on this server");
    } else needsEngine();
    return c.json(ctx.scoreTasks.plan(body));
  });

  app.get("/tasks/:id", (c) => {
    const task = ctx.scoreTasks.get(c.req.param("id"));
    return task ? c.json(task) : notFound("task");
  });

  app.post("/tasks/:id/cancel", (c) => c.json({ ok: ctx.scoreTasks.cancel(c.req.param("id")) }));

  app.get("/sources/:id/score", async (c) => {
    const id = c.req.param("id");
    const { mode } = parseQuery(c, ModeQuery);
    if (!ctx.songs.get(id)) return notFound("song");
    const cached = await readCachedAbc(id, mode, ctx.yue2.client.transcriberModel());
    const score: Yue2SourceScore = {
      songId: id,
      mode,
      abc: cached?.abc ?? "",
      hasMidi: !!cached?.midis.transcription,
      notes: cached?.stats.melody_notes ?? 0,
      measures: cached?.stats.abc_measures ?? 0,
      task: ctx.scoreTasks.activeTranscribe(id, mode),
    };
    return c.json(score);
  });

  app.post("/sources/:id/score", async (c) => {
    checkMaintenance(ctx);
    needsEngine();
    const id = c.req.param("id");
    const body = await parseBody(c, Yue2TranscribeBody);
    const song = ctx.songs.get(id);
    if (!song || song.status !== "done" || !hasSongAudio(id)) return badRequest("That song has no finished audio to transcribe");
    return c.json(ctx.scoreTasks.transcribe(id, body.mode, body.force));
  });

  app.get("/sources/:id/midi", async (c) => {
    const id = c.req.param("id");
    const { mode } = parseQuery(c, ModeQuery);
    const song = ctx.songs.get(id);
    const midi = song ? (await readCachedAbc(id, mode, ctx.yue2.client.transcriberModel()))?.midis.transcription : undefined;
    if (!song || !midi) return notFound("midi");
    const name = `${song.title || "source"} melody`.replace(/[\\/:*?"<>|]+/g, " ").trim();
    return new Response(Buffer.from(midi, "base64"), { headers: { "content-type": "audio/midi", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}.mid` } });
  });

  app.get("/songs/:id/score", (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    return song ? c.json(songScore(song)) : notFound("song");
  });

  app.get("/revisions/:songId", (c) => {
    const songId = c.req.param("songId");
    if (!ctx.songs.get(songId)) return notFound("song");
    const rootId = ctx.revisions.rootOf(songId);
    const revisions = ctx.revisions.list(rootId);
    const versions: ReviseSession["versions"] = [];
    const root = ctx.songs.get(rootId);
    if (root && !root.deletedAt) versions.push({ song: root, revisionId: null });
    for (const revision of revisions) {
      const song = revision.songId ? ctx.songs.get(revision.songId) : null;
      if (song && !song.deletedAt) versions.push({ song, revisionId: revision.id });
    }
    const session: ReviseSession = { rootId, versions, revisions, agentReady: agentReady(ctx.settings.get()) };
    return c.json(session);
  });

  app.post("/revisions", async (c) => {
    checkMaintenance(ctx);
    const body = await parseBody(c, ReviseBody);
    const base = ctx.songs.get(body.songId);
    if (!base || base.status !== "done") return badRequest("Pick a finished song to revise");
    if (base.modelTier !== "yue2") return badRequest("Only YuE2 songs have a score the agent can revise");
    const current = {
      abc: body.abc ?? songScore(base).abc,
      style: body.style ?? base.caption,
      lyrics: body.lyrics ?? (base.instrumental ? "[Instrumental]" : base.lyrics),
      title: base.title,
    };
    const rootId = ctx.revisions.rootOf(base.id);
    try {
      const { proposal, model } = await reviseScore(ctx.settings.get(), current, body.feedback, ctx.revisions.list(rootId), c.req.raw.signal);
      return c.json(ctx.revisions.create({ rootId, baseId: base.id, feedback: body.feedback, proposal, model }), 201);
    } catch (err) {
      if (err instanceof AssistError) badRequest(err.message);
      throw err;
    }
  });

  app.delete("/revisions/:id", (c) => {
    ctx.revisions.remove(c.req.param("id"));
    return c.json({ ok: true });
  });

  return app;
}
