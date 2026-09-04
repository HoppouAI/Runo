import { z } from "zod";
import { Song, Job } from "./song";
import { EngineStatus, DownloadItem } from "./engine";

export const ProgressStage = z.enum(["lm", "dit", "vae"]);
export type ProgressStage = z.infer<typeof ProgressStage>;

export const ServerEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("song"), song: Song }),
  z.object({ type: z.literal("songRemoved"), id: z.string() }),
  z.object({ type: z.literal("job"), job: Job }),
  z.object({ type: z.literal("engine"), status: EngineStatus }),
  z.object({ type: z.literal("download"), item: DownloadItem }),
  z.object({ type: z.literal("log"), line: z.string() }),
  z.object({ type: z.literal("progress"), stage: ProgressStage, step: z.number(), total: z.number() }),
  z.object({ type: z.literal("toast"), level: z.enum(["info", "error"]), message: z.string() }),
]);
export type ServerEvent = z.infer<typeof ServerEvent>;
