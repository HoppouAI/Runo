import { statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { CreateRequest, removeInfo, voiceClipMinutes, voiceSetupProblem, type SeparateRequest, type Song, type StudioDryRequest, type StudioSplitStart, type StudioVoiceRequest, type VoiceConvertRequest, type VoiceSettings } from "@runo/shared";
import type { z } from "zod";
import { f32ToFlacFile } from "../audio/ffmpeg";
import { checkQueueLimit } from "../auth/limits";
import type { AppContext } from "../context";
import { newId } from "../db/database";
import type { StoredAsset } from "../db/repos/studio";
import { importSong } from "../routes/import-song";
import type { Plan } from "./mapping";
import { planToSing, type SeparationPlan } from "./separate";
import { assetPath, chooseSplit } from "./studio-split";
import type { VoiceSink } from "./voice-job";

type SongBody = z.output<typeof VoiceConvertRequest>;
type StudioBody = z.output<typeof StudioVoiceRequest>;
type DryBody = z.output<typeof StudioDryRequest>;
type Problem = { problem: string };

const withSeed = (s: VoiceSettings): VoiceSettings => ({ ...s, seed: s.seed < 0 ? Math.floor(Math.random() * 2 ** 31) : s.seed });

const jobPlan = (ctx: AppContext, title: string): Plan => ({ tier: ctx.settings.get().modelTier, engine: "ace", kind: "voice", taskType: "text2music", needsLm: false, clips: 1, base: {}, yue2: null, needsLyrics: false, title, caption: "", lyrics: "", instrumental: false });

export function vocalSplit(ctx: AppContext, body: Pick<SongBody, "source" | "leadOnly" | "dry">): { plan: SeparationPlan | null } | Problem {
  const plain: SeparateRequest = { mode: "split", target: "vocals", parts: [], dry: false, remove: "reverb" };
  let want: SeparateRequest | null = null;
  if (body.leadOnly) want = body.dry ? { ...plain, mode: "advanced", parts: ["lead_vocal"], dry: true } : { ...plain, target: "lead_vocal" };
  else if (body.source === "song") want = { ...plain, target: body.dry ? "dry_vocals" : "vocals" };
  else if (body.dry) want = { ...plain, mode: "dereverb" };
  if (!want) return { plan: null };
  const from = { sung: body.source !== "song", careful: true };
  const noEcho = body.dry && ctx.engine.hasSep("deecho") ? chooseSplit(ctx, want, { ...from, echoToo: true }) : null;
  const split = noEcho && !("problem" in noEcho) ? noEcho : chooseSplit(ctx, want, from);
  return "problem" in split ? split : { plan: planToSing(split.plan) };
}

function pickVoice(ctx: AppContext, id: string, speaker: number) {
  const setup = voiceSetupProblem[ctx.voiceModels.setup()];
  if (setup) return { problem: setup };
  const voice = ctx.voiceModels.get(id);
  if (!voice) return { problem: "That voice is gone, pick another one" };
  const rvc = voice.kind === "rvc" ? ctx.voiceModels.rvcProblem() : "";
  if (rvc) return { problem: rvc };
  if (speaker >= Math.max(1, voice.speakers.length)) return { problem: "That voice has no such singer" };
  return { voice };
}

export function startVoiceSong(ctx: AppContext, source: Song, body: SongBody): { song: Song; jobId: string } | Problem {
  const picked = pickVoice(ctx, body.voiceId, body.settings.speaker);
  if ("problem" in picked) return picked as Problem;
  if (source.duration > voiceClipMinutes * 60) return { problem: `That is longer than ${voiceClipMinutes} minutes, crop it first` };
  const split = vocalSplit(ctx, body);
  if ("problem" in split) return split;
  checkQueueLimit(ctx);
  const { voice } = picked;
  const settings = withSeed(body.settings);
  const jobId = newId();
  const id = newId();
  const title = body.title || `${source.title} (${voice.name})`.slice(0, 120);
  const { source: from, music, leadOnly, dry } = body;
  const song: Song = {
    ...source,
    ...importSong(id, title, body.workspaceId),
    caption: source.caption,
    lyrics: source.lyrics,
    vocalLanguage: source.vocalLanguage,
    bpm: source.bpm,
    timesignature: source.timesignature,
    keyscale: settings.pitch % 12 === 0 ? source.keyscale : "",
    kind: "voice",
    parentId: source.id,
    modelName: voice.name,
    seed: settings.seed,
    requestJson: JSON.stringify({ task_type: "voice", voice: { id: voice.id, name: voice.name, kind: voice.kind, speaker: voice.speakers.length > 1 ? voice.speakers[settings.speaker] : undefined }, source: from, music, leadOnly, dry, settings }),
    jobId,
  };
  const job = ctx.jobs.insert(jobId, title, { voice: { voiceId: voice.id, songId: source.id, source: from, music, leadOnly, dry, settings } });
  ctx.songs.insert(song, jobId);
  ctx.voiceModels.used(voice.id);
  ctx.events.emit({ type: "song", song });
  const full = ctx.jobs.get(jobId) ?? job;
  ctx.events.emit({ type: "job", job: full });
  ctx.pipeline.enqueue({
    job: full,
    plan: jobPlan(ctx, title),
    request: CreateRequest.parse({ workspaceId: body.workspaceId, title }),
    songIds: [id],
    parts: null,
    sourceSeconds: source.duration,
    conversion: { voice: { name: voice.name, file: ctx.voiceModels.file(voice.id), kind: voice.kind }, settings, split: split.plan, rest: from === "vocals" || music, sourceId: source.id },
  });
  return { song, jobId };
}

function studioSink(ctx: AppContext, sources: StoredAsset[], ids: string[], name: string, made: string[]): VoiceSink {
  const file = (i: number) => ({ id: ids[i] as string, ext: ".flac" });
  return {
    paths: sources.map(assetPath),
    save: async (i, pcm) => void (await f32ToFlacFile(pcm, assetPath(file(i)))),
    finish: () =>
      made.forEach((what, m) =>
        sources.forEach((s, i) => {
          const own = file(m * sources.length + i);
          ctx.studio.addAsset({ ...own, name: `${sources.length > 1 ? s.name : name} (${what})`.slice(0, 160), bytes: statSync(assetPath(own)).size });
        }),
      ),
    undo: async () => void (await Promise.all(ids.map((_, i) => rm(assetPath(file(i)), { force: true })))),
  };
}

export function startStudioVoice(ctx: AppContext, sources: StoredAsset[], body: StudioBody): StudioSplitStart | Problem {
  const picked = pickVoice(ctx, body.voiceId, body.settings.speaker);
  if ("problem" in picked) return picked as Problem;
  const split = vocalSplit(ctx, { source: "vocals", leadOnly: false, dry: body.dry });
  if ("problem" in split) return split;
  checkQueueLimit(ctx);
  const { voice } = picked;
  const settings = withSeed(body.settings);
  const name = body.name || sources[0]?.name || "Vocals";
  const jobId = newId();
  const ids = sources.map(() => newId());
  const label = `${name} (${voice.name})`;
  const job = ctx.jobs.insert(jobId, label, { voice: { voiceId: voice.id, dry: body.dry, settings }, studio: { projectId: body.projectId, assets: ids } });
  ctx.voiceModels.used(voice.id);
  ctx.events.emit({ type: "job", job });
  ctx.pipeline.enqueue({
    job,
    plan: jobPlan(ctx, label),
    request: CreateRequest.parse({ title: label.slice(0, 120) }),
    songIds: [],
    parts: null,
    sourceSeconds: body.seconds,
    conversion: { voice: { name: voice.name, file: ctx.voiceModels.file(voice.id), kind: voice.kind }, settings, split: split.plan, rest: false, sourceId: "", sink: studioSink(ctx, sources, ids, name, ["Converted"]) },
  });
  return { jobId, stems: ids.map((assetId) => ({ assetId, label: voice.name })) };
}

export function startStudioDry(ctx: AppContext, sources: StoredAsset[], body: DryBody): StudioSplitStart | Problem {
  const { remove } = body;
  const split = chooseSplit(ctx, { mode: "dereverb", target: "vocals", parts: [], dry: false, remove }, { sung: true, careful: true });
  if ("problem" in split) return split;
  checkQueueLimit(ctx);
  const name = body.name || sources[0]?.name || "Vocals";
  const { label, kept, gone, busy } = removeInfo[remove];
  const made = body.reverb ? [kept, gone] : [kept];
  const jobId = newId();
  const ids = made.flatMap(() => sources.map(() => newId()));
  const job = ctx.jobs.insert(jobId, `${name} (${label})`, { separate: { mode: "dereverb", remove }, studio: { projectId: body.projectId, assets: ids } });
  ctx.events.emit({ type: "job", job });
  ctx.pipeline.enqueue({
    job,
    plan: { ...jobPlan(ctx, name), kind: "stem", taskType: "extract" },
    request: CreateRequest.parse({ title: name.slice(0, 120) }),
    songIds: [],
    parts: null,
    sourceSeconds: body.seconds,
    separation: { plan: planToSing(split.plan), sourceId: "", drying: { sink: studioSink(ctx, sources, ids, name, made), reverb: body.reverb, busy } },
  });
  return { jobId, stems: ids.map((assetId, i) => ({ assetId, label: made[Math.floor(i / sources.length)] as string })) };
}
