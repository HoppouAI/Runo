import { Hono } from "hono";
import { bakedLoraClash, CreateRequest, mashupLength, mashupLimits, songCodes, tierInfo, type Song } from "@runo/shared";
import type { AppContext } from "../context";
import { badRequest, parseBody } from "./validate";
import { newId, nowIso } from "../db/database";
import { planCreate, stemTitle, PlanError, type LoraRef, type Plan } from "../engine/mapping";
import { hasSongAudio, latentDuration, readLatent, readVoiceRef } from "../audio/files";
import { buildTimbreReference } from "../engine/timbre";
import { spliceMashup } from "../engine/mashup";
import { findCustomModel } from "../setup/custom-models";
import type { AudioParts } from "../engine/client";
import { checkInviteQuota, checkQueueLimit, spendInviteSongs } from "../auth/limits";

const vocalTracks = new Set(["vocals", "backing_vocals"]);
const customLmRepeatPenalty = 6;

function placeholder(plan: Plan, req: CreateRequest, source: Song | null, index: number, jobId: string): Song {
  const id = newId();
  const track = plan.tracks?.[index];
  const isolated = track && plan.kind !== "layer";
  return {
    id,
    title: track ? stemTitle(plan.title, track, plan.kind === "layer") : plan.title || (plan.needsLm ? "Untitled" : `Untitled ${index + 1}`),
    caption: plan.caption,
    lyrics: isolated && !vocalTracks.has(track) ? "" : plan.lyrics,
    instrumental: isolated ? !vocalTracks.has(track) : plan.instrumental,
    kind: plan.kind,
    taskType: plan.taskType,
    status: "queued",
    error: "",
    parentId: source?.id ?? null,
    track: track ?? "",
    workspaceId: req.workspaceId,
    voiceId: req.voiceId,
    modelTier: plan.tier,
    modelName: String(plan.base.synth_model ?? ""),
    duration: Number(plan.base.duration ?? 0),
    bpm: plan.meta?.bpm ?? Number(plan.base.bpm ?? 0),
    keyscale: plan.meta?.keyscale ?? String(plan.base.keyscale ?? ""),
    timesignature: plan.meta?.timesignature ?? String(plan.base.timesignature ?? ""),
    vocalLanguage: String(plan.base.vocal_language ?? ""),
    seed: -1,
    liked: false,
    disliked: false,
    playCount: 0,
    hasLatent: false,
    artSeed: id,
    createdAt: nowIso(),
    deletedAt: null,
    requestJson: JSON.stringify({ ...(plan.flash ?? plan.yue2 ?? plan.base), ...plan.extras }),
    jobId,
  };
}

export function createRoutes(ctx: AppContext) {
  const app = new Hono();

  app.post("/", async (c) => {
    const req = await parseBody(c, CreateRequest);
    checkQueueLimit(ctx);
    const settings = ctx.settings.get();
    const engineName = tierInfo[req.modelTier ?? settings.modelTier].engine;
    const yue2 = engineName === "yue2";
    const scored = yue2 || engineName === "flash";
    if (yue2 && ctx.yue2.status().state === "missing") return badRequest("YuE2 is not installed, put its engine and models in place first or pick another model");
    if (engineName === "flash" && ctx.flash.status().state === "missing") return badRequest("ACE Music Flash is not installed, put its engine and models in place first or pick another model");
    if (!scored && ctx.engine.status().state === "missing") return badRequest("Finish setup first, the engine or models are not installed");
    if (!scored && ctx.engine.isRemote() && !ctx.engine.isReady()) {
      const status = await ctx.engine.start();
      if (status.state !== "ready" && status.state !== "busy") return badRequest(status.message || "The engine server is not connected");
    }
    if (!scored && req.audio?.mode === "cover-v2" && !ctx.engine.features().flowEdit) return badRequest("Cover V2 needs a newer engine build than the one installed, use Cover for now");
    if (!scored && req.audio?.mode === "cover-v3" && !ctx.engine.features().remake) return badRequest("Cover V3 needs a newer engine build than the one installed, use Cover for now");
    if (!scored && req.audio?.mode === "cover-v3" && req.audio.order === "before" && !ctx.engine.features().remakeOrder) return badRequest("Putting the new song before the original needs a newer engine build, switch New Song Goes back to After");
    if (!scored && req.audio?.mode === "cover-v3" && req.audio.influence < 100 && !ctx.engine.features().remakeListen) return badRequest("Audio Influence on Cover V3 needs a newer engine build, put it back to 100 for now");
    if (!scored && req.audio?.mode === "remix") {
      if (!ctx.engine.features().lmRemix) return badRequest("Composer Remix needs a newer engine build than the one installed");
      if (!ctx.engine.customLm()) return badRequest("Composer Remix needs a composer trained for remixing, pick it as the custom composer in Settings");
    }
    if (!ctx.workspaces.get(req.workspaceId)) req.workspaceId = "default";
    let source: Song | null = null;
    let partner: Song | null = null;
    let mashup: Song[] = [];
    let parts: AudioParts | null = null;
    if (req.audio?.source.songId) {
      source = ctx.songs.get(req.audio.source.songId);
      if (!source || source.status !== "done") return badRequest("The source song is not ready");
      if (scored) {
        if (!hasSongAudio(source.id)) return badRequest("The source song has no audio file to transcribe");
        if (req.audio.mode === "mashup") {
          const ids = [...new Set([source.id, ...req.audio.parts.map((p) => p.songId)])];
          if (ids.length !== 2) return badRequest("A mashup on this model takes exactly two different songs");
          for (const id of ids) {
            const song = ctx.songs.get(id);
            if (!song || song.status !== "done" || !hasSongAudio(id)) return badRequest("One of the mashup songs is not ready or has no audio, swap it for another one");
            mashup.push(song);
          }
        }
      } else if (req.audio.mode === "join") {
        partner = req.audio.joinSongId ? ctx.songs.get(req.audio.joinSongId) : null;
        if (!partner || partner.status !== "done") return badRequest("Pick a finished song to join on");
        if (!hasSongAudio(source.id) || !hasSongAudio(partner.id)) return badRequest("One of the songs has no audio file to join");
      } else if (req.audio.mode === "mashup") {
        const cuts = req.audio.parts;
        if (cuts.length < 2) return badRequest("A mashup needs at least two parts");
        if (cuts.some((p) => p.end - p.start < mashupLimits.min)) return badRequest(`Every mashup part has to be at least ${mashupLimits.min} second long`);
        if (mashupLength(cuts) > mashupLimits.total) return badRequest("The mashup is longer than 10 minutes, trim some parts");
        const loaded: { part: (typeof cuts)[number]; latent: Buffer }[] = [];
        const cache = new Map<string, Buffer | null>();
        for (const part of cuts) {
          const song = mashup.find((s) => s.id === part.songId) ?? ctx.songs.get(part.songId);
          if (song?.status === "done" && !cache.has(song.id)) cache.set(song.id, await readLatent(song.id));
          const latent = song ? cache.get(song.id) : null;
          if (!song || !latent) return badRequest("One of the mashup songs is not ready or has no saved latent, swap it for another one");
          if (!mashup.includes(song)) mashup.push(song);
          loaded.push({ part, latent });
        }
        parts = { srcLatents: spliceMashup(loaded) };
      } else if (req.audio.mode === "remix") {
        const latent = source.hasLatent ? await readLatent(source.id) : null;
        if (latent) parts = { srcLatents: latent };
        else if (!songCodes(source.requestJson)) return badRequest("The source song has no saved latent or codes, so the composer cannot read it");
      } else if (req.audio.mode !== "rerender" || !songCodes(source.requestJson)) {
        const latent = await readLatent(source.id);
        if (!latent) return badRequest("The source song has no saved latent, so it cannot be reused yet");
        parts = req.audio.mode === "remaster" ? { srcLatents: latent, refLatents: latent } : { srcLatents: latent };
      }
    }
    if (req.voiceId && !scored) {
      const voice = ctx.voices.get(req.voiceId);
      const ref = voice ? await readVoiceRef(voice.id) : null;
      if (!voice || !ref) return badRequest("That voice no longer exists, pick another one");
      if (req.audio?.mode !== "remaster") parts = { ...(parts ?? {}), refLatents: ref };
    }
    const referenceId = !scored && req.audio?.mode !== "remaster" ? req.referenceSongId : null;
    if (referenceId) {
      const reference = ctx.songs.get(referenceId);
      const latent = reference?.status === "done" ? (reference.id === source?.id && parts?.srcLatents ? parts.srcLatents : await readLatent(reference.id)) : null;
      if (!latent) return badRequest("The sound reference song is not ready or has no saved latent, pick another one");
      parts = { ...(parts ?? {}), refLatents: buildTimbreReference(latent) };
    }
    let soundSource: Song | null = null;
    if (engineName === "flash" && !req.audio && req.referenceSongId && settings.flash.voicePick) {
      soundSource = ctx.songs.get(req.referenceSongId);
      if (!soundSource || soundSource.status !== "done" || !hasSongAudio(soundSource.id)) return badRequest("The song to borrow the voice and sound from is not ready or has no audio, pick another one");
    }
    let lora: LoraRef | null = null;
    if (req.lora && !yue2) {
      const found = ctx.loras.find(req.lora.id);
      if (!found) return badRequest("That LoRA is not in the LoRAs folder anymore, pick another one or drop it");
      const flashLora = engineName === "flash" || found.family === "flash";
      if (!flashLora && !ctx.engine.hasAdapter(found.id)) return badRequest("That LoRA is not on the engine server, copy it into the adapters folder there or drop it");
      lora = { id: found.id, family: found.family, trigger: found.trigger };
      if (!flashLora) ctx.loras.ensureLoaded(found.id);
    }
    let plan: Plan;
    try {
      plan = planCreate(req, settings, source, lora, partner, mashup, soundSource);
    } catch (err) {
      if (err instanceof PlanError) return badRequest(err.message);
      throw err;
    }
    if (plan.flashKeep) {
      const { translator, encoder } = ctx.flash.status().installed;
      if (plan.flashKeep.mode === "replace" && !encoder) return badRequest("Replacing a section on Flash needs its song encoder, put encoder.gguf in the models/flash folder");
      if (!translator && !encoder) return badRequest("Continuing from a song on Flash needs its song encoder, put encoder.gguf (or the older translator.gguf) in the models/flash folder");
      if (ctx.yue2.status().state === "missing") return badRequest("Continuing from a song on Flash needs the YuE2 engine to listen to it, and it is not installed");
    }
    if (plan.vocalsOnly && ctx.engine.missingSep(["vocals"]).length) return badRequest(ctx.engine.isRemote() ? "The engine server does not have the vocal separation model" : "The vocal separation model is not installed, put it in the models folder first");
    if (!String(plan.base.caption ?? "").trim()) {
      return badRequest(req.mode === "simple" ? "Describe the song you want first" : "Add a style description first");
    }
    if (req.audio?.mode === "mashup" && parts?.srcLatents) plan = { ...plan, base: { ...plan.base, duration: latentDuration(parts.srcLatents.length) } };
    if (plan.engine === "ace") plan = resolvePlanModels(ctx, plan, req.customModel);
    if (plan.remix && source && !parts?.srcLatents) plan = { ...plan, base: { ...plan.base, lm_source_codes: songCodes(source.requestJson) } };
    if (referenceId) plan = { ...plan, extras: { ...plan.extras, reference_song_id: referenceId } };
    if (soundSource && plan.flashKeep) plan = { ...plan, extras: { ...plan.extras, reference_song_id: soundSource.id } };
    const revisionId = plan.engine === "yue2" && req.yue2.revisionId ? linkRevision(ctx, req.yue2.revisionId) : null;
    if (revisionId) plan = { ...plan, extras: { ...plan.extras, revision_id: revisionId } };
    const label = plan.tracks ? (plan.kind === "layer" && plan.tracks[0] ? stemTitle(plan.title, plan.tracks[0], true) : `${plan.title} stems`) : plan.title || String(plan.base.caption).slice(0, 60);
    checkInviteQuota(ctx, plan.clips);
    const jobId = newId();
    const songs = Array.from({ length: plan.clips }, (_, i) => placeholder(plan, req, source, i, jobId));
    const job = ctx.jobs.insert(jobId, label, req);
    for (const song of songs) {
      ctx.songs.insert(song, jobId);
      ctx.events.emit({ type: "song", song });
    }
    if (revisionId && songs[0]) ctx.revisions.attach(revisionId, songs[0].id);
    const fullJob = ctx.jobs.get(jobId) ?? job;
    ctx.events.emit({ type: "job", job: fullJob });
    ctx.pipeline.enqueue({ job: fullJob, plan, request: req, songIds: songs.map((s) => s.id), parts, sourceSeconds: source?.duration ?? 0 });
    spendInviteSongs(ctx, plan.clips);
    return c.json({ job: fullJob, songs }, 201);
  });

  return app;
}

function linkRevision(ctx: AppContext, id: string) {
  const revision = ctx.revisions.get(id);
  if (!revision) badRequest("That revision is gone, ask the agent again");
  if (!revision.songId) return revision.id;
  return ctx.revisions.create({ rootId: revision.rootId, baseId: revision.baseId, feedback: revision.feedback, proposal: revision.proposal, model: revision.model }).id;
}

function resolvePlanModels(ctx: AppContext, plan: Plan, pick?: string): Plan {
  const remote = ctx.engine.isRemote();
  const custom = findCustomModel(pick ?? ctx.settings.get().customModel, ctx.engine.remoteModels());
  const useCustom = !!custom && custom.tier === plan.tier;
  const synth = useCustom ? custom.file : ctx.engine.resolveModel(String(plan.base.synth_model));
  const customLm = ctx.engine.customLm();
  const lm = customLm ?? ctx.engine.resolveModel(String(plan.base.lm_model));
  if ((!useCustom && synth !== plan.base.synth_model) || (plan.needsLm && !customLm && lm !== plan.base.lm_model)) {
    ctx.events.toast("info", remote ? "The engine server does not have the selected model quality, using what it has instead" : "The selected model quality is not downloaded, using the installed one instead");
  }
  if (!ctx.engine.hasModel(synth)) badRequest(`The engine server does not have the ${tierInfo[plan.tier].label} model, pick another one`);
  if (plan.needsLm && !ctx.engine.hasModel(lm)) badRequest("The engine server has no composer model, put one in its models folder first");
  if (useCustom && plan.base.adapter && bakedLoraClash(String(plan.base.adapter), custom)) {
    badRequest(`${custom.name} already has that LoRA baked in, remove the LoRA or switch to the plain ${tierInfo[custom.tier].label} model`);
  }
  const lmPenalty = customLm && plan.needsLm ? { lm_repeat_penalty: customLmRepeatPenalty } : {};
  return { ...plan, base: { ...plan.base, synth_model: synth, lm_model: lm, ...lmPenalty } };
}
