import { z } from "zod";

export const SyncedLine = z.object({
  text: z.string(),
  start: z.number(),
  end: z.number(),
});
export type SyncedLine = z.infer<typeof SyncedLine>;

export const LyricSync = z.object({
  lines: z.array(SyncedLine),
  lrc: z.string(),
  ditScore: z.number(),
  lmScore: z.number(),
});
export type LyricSync = z.infer<typeof LyricSync>;

export const isTagLine = (text: string) => /^\[[^\]]*\]$/.test(text.trim());

export function activeLine(lines: SyncedLine[], time: number) {
  let hit = -1;
  lines.forEach((line, i) => {
    if (!isTagLine(line.text) && line.start <= time) hit = i;
  });
  return hit;
}
