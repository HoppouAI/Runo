import { z } from "zod";
import { isTagLine, type SyncedLine } from "./lyric-sync";

const seconds = z.number().min(0).max(1_000_000);
const id = z.string().max(64);

export const StudioLyricLine = z.object({ text: z.string().max(1000), trackId: id, assetId: id, from: seconds, to: seconds, start: seconds, end: seconds });
export type StudioLyricLine = z.infer<typeof StudioLyricLine>;

export const StudioLyricsRequest = z.object({
  clips: z
    .array(z.object({ assetId: id.min(1), from: seconds, seconds: z.number().min(0.01).max(36000), gap: seconds }))
    .min(1)
    .max(400),
  title: z.string().max(200).default(""),
  lyrics: z.string().max(50_000).default(""),
});
export type StudioLyricsRequest = z.infer<typeof StudioLyricsRequest>;

export type StudioLyricsSetup = { transcribes: boolean; times: boolean };
export type StudioHeardLine = { text: string; clip: number; from: number; to: number };
export type StudioLyricsResult = { text: string; lines: StudioHeardLine[]; untimed: "" | "missing" | "unclear" };
export type StudioLyricsState = { id: string; stage: "waiting" | "running" | "done" | "failed"; doing: string; progress: number; error: string; result: StudioLyricsResult | null };

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

export const wordLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !isTagLine(line));

function sameLines(now: string[], then: string[]) {
  const [a, b] = [now.map(plain), then.map(plain)];
  const best = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  const at = (i: number, j: number) => best[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) (best[i] as Uint32Array)[j] = a[i] && a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  }
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] && a[i] === b[j]) pairs.push([i++, j++]);
    else if (at(i + 1, j) >= at(i, j + 1)) i++;
    else j++;
  }
  return pairs;
}

export function timedLyrics(text: string, times: SyncedLine[]): SyncedLine[] {
  const words = wordLines(text);
  const pairs = sameLines(words, times.map((t) => t.text));
  if (pairs.length === 0) return [];
  const out: SyncedLine[] = [];
  let [i, j] = [0, 0];
  for (const [nextI, nextJ] of [...pairs, [words.length, times.length] as [number, number]]) {
    const [fresh, old] = [words.slice(i, nextI), times.slice(j, nextJ)];
    const [first, last] = [old[0], old[old.length - 1]];
    if (fresh.length === old.length) fresh.forEach((line, k) => out.push({ ...(old[k] as SyncedLine), text: line }));
    else if (first && last) {
      const step = Math.max(0, last.end - first.start) / fresh.length;
      fresh.forEach((line, k) => out.push({ text: line, start: first.start + step * k, end: first.start + step * (k + 1) }));
    }
    const kept = times[nextJ];
    if (kept && nextI < words.length) out.push({ ...kept, text: words[nextI] as string });
    [i, j] = [nextI + 1, nextJ + 1];
  }
  return out.sort((a, b) => a.start - b.start);
}
