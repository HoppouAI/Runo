import { z } from "zod";
import { Song, Job } from "./song";
import { EngineStatus, DownloadItem } from "./engine";
import { Yue2Status } from "./yue2";
import { FlashStatus } from "./flash";
import { VoiceTraining } from "./voice-training";
import { StudioHere, StudioLive, StudioPlay, StudioView } from "./studio-library";

export const ProgressPhase = z.enum(["queued", "compose", "encode", "analyze", "render", "decode", "save"]);
export type ProgressPhase = z.infer<typeof ProgressPhase>;

export const Progress = z.object({
  jobId: z.string(),
  label: z.string(),
  steps: z.array(ProgressPhase),
  phase: ProgressPhase,
  detail: z.string().default(""),
  step: z.number().default(0),
  total: z.number().default(0),
  clip: z.number().default(1),
  clips: z.number().default(1),
  startedAt: z.string(),
  phaseElapsed: z.number().default(0),
  perClip: z.boolean().default(false),
  songId: z.string().default(""),
  clipElapsed: z.number().default(0),
  side: z.record(z.string(), z.object({ detail: z.string(), step: z.number(), total: z.number() })).default({}),
  activity: z.string().default(""),
  rate: z.string().default(""),
  approx: z.boolean().default(false),
  unit: z.string().default(""),
});
export type Progress = z.infer<typeof Progress>;

export function progressFraction(p: Progress) {
  const index = Math.max(0, p.steps.indexOf(p.phase));
  const within = p.total > 0 ? Math.min(1, p.step / p.total) : 0;
  return Math.min(1, (index + within) / Math.max(1, p.steps.length));
}

export const PhaseEstimate = z.object({ phase: ProgressPhase, estimate: z.number() });
export type PhaseEstimate = z.infer<typeof PhaseEstimate>;

export const QueueRunning = z.object({ jobId: z.string().nullable(), estimate: z.number(), elapsed: z.number(), phases: z.array(PhaseEstimate).default([]), where: z.string().default("") });
export type QueueRunning = z.infer<typeof QueueRunning>;

export const QueueLane = z.object({
  running: QueueRunning.nullable(),
  also: z.array(QueueRunning).default([]),
  waiting: z.array(z.object({ jobId: z.string().nullable(), estimate: z.number(), wait: z.number().optional() })),
});
export type QueueLane = z.infer<typeof QueueLane>;

export const emptyLane = (): QueueLane => ({ running: null, also: [], waiting: [] });
export const QueueSnapshot = QueueLane.extend({ imports: QueueLane.default(emptyLane), side: QueueLane.default(emptyLane), yue2: QueueLane.default(emptyLane) });
export type QueueSnapshot = z.infer<typeof QueueSnapshot>;

export const SongPlan = z.object({ seconds: z.number(), bpm: z.number(), keyscale: z.string(), timesignature: z.string() });
export type SongPlan = z.infer<typeof SongPlan>;

export const SongStream = z.object({ songId: z.string(), chunks: z.number(), seconds: z.number(), total: z.number().optional(), final: z.boolean(), plan: SongPlan.optional() });
export type SongStream = z.infer<typeof SongStream>;

export const ServerEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("song"), song: Song }),
  z.object({ type: z.literal("songRemoved"), id: z.string() }),
  z.object({ type: z.literal("songStream"), stream: SongStream }),
  z.object({ type: z.literal("job"), job: Job }),
  z.object({ type: z.literal("engine"), status: EngineStatus }),
  z.object({ type: z.literal("yue2"), status: Yue2Status }),
  z.object({ type: z.literal("flash"), status: FlashStatus }),
  z.object({ type: z.literal("download"), item: DownloadItem }),
  z.object({ type: z.literal("log"), line: z.string() }),
  z.object({ type: z.literal("progress"), progress: Progress.nullable(), jobId: z.string().optional() }),
  z.object({ type: z.literal("queue"), queue: QueueSnapshot }),
  z.object({ type: z.literal("toast"), level: z.enum(["info", "warning", "error"]), message: z.string(), title: z.string().optional() }),
  z.object({ type: z.literal("maintenance"), on: z.boolean(), message: z.string() }),
  z.object({ type: z.literal("voiceTraining"), training: VoiceTraining }),
  z.object({ type: z.literal("studio"), projectId: z.string(), rev: z.number(), label: z.string(), gone: z.boolean().default(false) }),
  z.object({ type: z.literal("studioAsset"), projectId: z.string(), assetId: z.string() }),
  z.object({ type: z.literal("studioHere"), projectId: z.string(), here: z.array(StudioHere) }),
  StudioLive.extend({ type: z.literal("studioLive"), projectId: z.string() }),
  StudioPlay.extend({ type: z.literal("studioPlay"), projectId: z.string() }),
  StudioView.extend({ type: z.literal("studioView"), projectId: z.string() }),
]);
export type ServerEvent = z.infer<typeof ServerEvent>;
