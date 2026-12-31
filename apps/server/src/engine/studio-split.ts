import { statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { CreateRequest, fissionModels, isFission, separateProblem, separatorNames, StudioSplitRequest, type FissionSize, type SeparateChoice, type SeparateRequest, type Separator, type StudioSplitStart, type StudioSplitState } from "@runo/shared";
import type { z } from "zod";
import type { AppContext } from "../context";
import { hasSongAudio } from "../audio/files";
import { toWav48k, writeFlac } from "../audio/ffmpeg";
import { checkQueueLimit } from "../auth/limits";
import { userDir } from "../auth/folders";
import { currentUserId, runAs } from "../auth/scope";
import { newId } from "../db/database";
import type { StoredAsset } from "../db/repos/studio";
import { needsOnlyVocals, planSeparation, type SeparationPlan } from "./separate";

export type KeptStem = { index: number; wav: Buffer; label: string };

export type StemSink = {
  ids: string[];
  read: () => Promise<Buffer>;
  save: (stems: KeptStem[], saving: (done: number, label: string) => void, signal: AbortSignal) => Promise<void>;
};

type SplitPayload = { studio?: { projectId: string; assets: string[] } };

export const assetPath = (asset: { id: string; ext: string; userId?: string }) => resolve(userDir("studio", asset.userId), `${asset.id}${asset.ext}`);

export function splitBlocked(ctx: AppContext, plan: SeparationPlan) {
  if (ctx.engine.servers.usable("stems", { sep: plan.models })) return "";
  if (ctx.engine.status().state === "missing") return "Finish setup first, the engine or models are not installed";
  const missing = ctx.engine.missingSep(plan.models);
  if (missing.length === 0) return "";
  const file = missing.map((m) => (isFission(m) ? fissionModels[m] : "")).find(Boolean);
  if (file && !ctx.engine.features().stemFission) return "Your engine is too old for Stem Fission, run Setup again to update it";
  if (missing.includes("fissionDereverb")) return `${file} is not installed, put its file in the models folder first`;
  const cleaner = missing.includes("deecho") ? "echo remover" : missing.includes("deeffect") ? "effect remover" : "";
  if (cleaner && !ctx.engine.features().deecho) return `Your engine is too old for the ${cleaner}, run Setup again to update it`;
  if (cleaner) return `The ${cleaner} is not installed, download it in Settings under Stem splitting`;
  return `${file || "A stem model this needs"} is not installed, download it in Settings under Stem splitting`;
}

export const soundsSung = (name: string) => /\((vocals|dry vocals|vocals \((dry|no echo|no effects)\))\)$/i.test(name.trim());

function finishedVocals(ctx: AppContext, songId: string, choice: SeparateChoice) {
  const same = (json: string) => {
    const made = (JSON.parse(json || "{}") as { separate?: Partial<SeparateChoice> }).separate;
    return choice.separator === "uvr" ? made?.mode !== "auto" : made?.size === choice.size;
  };
  return ctx.songs.children(songId).find((s) => s.kind === "stem" && s.track === "vocals" && s.status === "done" && s.modelName === separatorNames[choice.separator] && hasSongAudio(s.id) && same(s.requestJson))?.id;
}

export type SplitSource = { sung?: boolean; songId?: string; careful?: boolean; echoToo?: boolean };

export function chooseSplit(ctx: AppContext, body: SeparateRequest, source: SplitSource = {}): { choice: SeparateChoice; plan: SeparationPlan } | { problem: string } {
  const picked = ctx.settings.server().stems;
  const reverb = picked.reverb === "fission" && ctx.engine.hasSep("fissionDereverb") ? "fission" : "uvr";
  const separator = body.separator ?? (body.mode === "dereverb" ? reverb : picked.separator);
  const size = body.size ?? picked.size;
  const tries: { separator: Separator; size: FissionSize }[] = [{ separator, size }];
  if (!body.size) tries.push({ separator, size: size === "small" ? "large" : "small" });
  if (!body.separator) tries.push({ separator: separator === "uvr" ? "fission" : "uvr", size });
  let first = "";
  for (const t of tries) {
    const choice = { ...body, ...t };
    const wrong = separateProblem(choice);
    const reused = !wrong && !source.sung && source.songId && needsOnlyVocals(choice) ? finishedVocals(ctx, source.songId, choice) : undefined;
    const plan = wrong ? null : { ...planSeparation(choice, (m) => ctx.engine.hasSep(m) && (!isFission(m) || ctx.engine.features().stemFission), !!source.sung || !!reused, source.careful, source.echoToo), vocalsFrom: reused };
    const problem = plan ? splitBlocked(ctx, plan) : wrong;
    if (plan && !problem) return { choice, plan };
    first ||= problem;
  }
  return { problem: first };
}

function stemSink(ctx: AppContext, source: StoredAsset, ids: string[], name: string): StemSink {
  return {
    ids,
    read: () => toWav48k(assetPath(source)),
    save: async (stems, saving, signal) => {
      const files: { id: string; ext: string; path: string; name: string }[] = [];
      try {
        for (const [i, stem] of stems.entries()) {
          if (signal.aborted) throw new Error("Cancelled");
          saving(i, stem.label);
          const file = { id: ids[stem.index] as string, ext: ".flac" };
          files.push({ ...file, path: assetPath(file), name: `${name} (${stem.label})` });
          await writeFlac(stem.wav, assetPath(file));
        }
        if (signal.aborted) throw new Error("Cancelled");
      } catch (err) {
        await Promise.all(files.map((f) => rm(f.path, { force: true })));
        throw err;
      }
      for (const f of files) ctx.studio.addAsset({ id: f.id, ext: f.ext, name: f.name, bytes: statSync(f.path).size });
    },
  };
}

export function startStudioSplit(ctx: AppContext, source: StoredAsset, plan: SeparationPlan, body: z.output<typeof StudioSplitRequest>): StudioSplitStart {
  checkQueueLimit(ctx);
  const { projectId, seconds, name: given, ...separate } = body;
  const name = given || source.name;
  const jobId = newId();
  const ids = plan.outputs.map(() => newId());
  const job = ctx.jobs.insert(jobId, `${name} (${plan.summary})`, { separate, studio: { projectId, assets: ids } });
  ctx.events.emit({ type: "job", job });
  ctx.pipeline.enqueue({
    job,
    plan: { tier: ctx.settings.get().modelTier, engine: "ace", kind: "stem", taskType: "extract", needsLm: false, clips: ids.length, base: {}, yue2: null, needsLyrics: false, title: name, caption: "", lyrics: "", instrumental: false },
    request: CreateRequest.parse({ title: name.slice(0, 120) }),
    songIds: [],
    parts: null,
    sourceSeconds: seconds,
    separation: { plan, sourceId: source.id, sink: stemSink(ctx, source, ids, name) },
  });
  return { jobId, stems: plan.outputs.map((out, i) => ({ assetId: ids[i] as string, label: out.label })) };
}

export function studioSplitState(ctx: AppContext, jobId: string): StudioSplitState {
  const job = ctx.jobs.get(jobId);
  const other = job ? null : ctx.auth.user(ctx.studio.splitOwner(jobId));
  if (other && other.id !== currentUserId()) return runAs(other, () => studioSplitState(ctx, jobId));
  if (!job) return { stage: "failed", error: "That split is gone", ready: [] };
  const assets = ctx.jobs.payload<SplitPayload>(jobId)?.studio?.assets ?? [];
  return { stage: job.stage, error: job.error, ready: assets.filter((a) => ctx.studio.asset(a)) };
}

export function cancelStudioSplits(ctx: AppContext, projectId: string) {
  for (const job of ctx.jobs.active()) {
    const studio = ctx.jobs.payload<SplitPayload>(job.id)?.studio;
    if (studio?.projectId === projectId && !studio.assets.some((a) => ctx.studio.inUse(a))) ctx.pipeline.cancel(job.id);
  }
}
