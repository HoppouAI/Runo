import { z } from "zod";
import { Song, Job } from "./song";
import { EngineStatus, DownloadItem } from "./engine";
import { Yue2Status } from "./yue2";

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
});
export type Progress = z.infer<typeof Progress>;

export function progressFraction(p: Progress) {
  const index = Math.max(0, p.steps.indexOf(p.phase));
  const within = p.total > 0 ? Math.min(1, p.step / p.total) : 0;
  return Math.min(1, (index + within) / Math.max(1, p.steps.length));
}

export const QueueSnapshot = z.object({
  running: z.object({ jobId: z.string().nullable(), estimate: z.number(), elapsed: z.number() }).nullable(),
  waiting: z.array(z.object({ jobId: z.string().nullable(), estimate: z.number() })),
});
export type QueueSnapshot = z.infer<typeof QueueSnapshot>;

export const ServerEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("song"), song: Song }),
  z.object({ type: z.literal("songRemoved"), id: z.string() }),
  z.object({ type: z.literal("job"), job: Job }),
  z.object({ type: z.literal("engine"), status: EngineStatus }),
  z.object({ type: z.literal("yue2"), status: Yue2Status }),
  z.object({ type: z.literal("download"), item: DownloadItem }),
  z.object({ type: z.literal("log"), line: z.string() }),
  z.object({ type: z.literal("progress"), progress: Progress.nullable() }),
  z.object({ type: z.literal("queue"), queue: QueueSnapshot }),
  z.object({ type: z.literal("toast"), level: z.enum(["info", "error"]), message: z.string() }),
]);
export type ServerEvent = z.infer<typeof ServerEvent>;
