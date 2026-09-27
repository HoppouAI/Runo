import { z } from "zod";

export const ArchiveFormat = z.enum(["mp3", "wav"]);
export type ArchiveFormat = z.infer<typeof ArchiveFormat>;

export const ArchiveRequest = z.object({
  ids: z.array(z.string()).min(1).max(500),
  format: ArchiveFormat.default("mp3"),
});
export type ArchiveRequest = z.infer<typeof ArchiveRequest>;

export type ArchiveStatus = {
  id: string;
  state: "building" | "ready" | "failed";
  percent: number;
  detail: string;
  name: string;
  size: number;
  count: number;
  skipped: number;
  error: string | null;
};
