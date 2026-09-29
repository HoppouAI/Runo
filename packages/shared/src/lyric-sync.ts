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

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

function srtStamp(sec: number) {
  const ms = Math.max(0, Math.round(sec * 1000));
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

function lrcStamp(sec: number) {
  const cs = Math.max(0, Math.round(sec * 100));
  return `${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

export function subtitleCues(lines: SyncedLine[]) {
  const cues: SyncedLine[] = [];
  for (const line of lines) {
    if (isTagLine(line.text)) continue;
    const last = cues[cues.length - 1];
    if (last && line.start - last.start < 0.05) {
      last.text += `\n${line.text}`;
      last.end = Math.max(last.end, line.end);
    } else cues.push({ ...line });
  }
  return cues.map((cue, i) => {
    const next = cues[i + 1];
    const end = next ? Math.min(next.start, Math.max(cue.end, cue.start + 1.5)) : Math.max(cue.end, cue.start + 2);
    return { ...cue, end };
  });
}

export function toSrt(lines: SyncedLine[]) {
  return subtitleCues(lines)
    .map((cue, i) => `${i + 1}\n${srtStamp(cue.start)} --> ${srtStamp(cue.end)}\n${cue.text}\n`)
    .join("\n");
}

export function toLrc(lines: SyncedLine[]) {
  return lines
    .filter((line) => !isTagLine(line.text))
    .map((line) => `[${lrcStamp(line.start)}]${line.text}`)
    .join("\n");
}
