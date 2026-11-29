import { abcSeconds, checkAbc } from "@runo/shared";
import { fitLyrics, sungLines } from "./arrange";

const tokenHz = 25;
const kvSlots = 24576;
const charTokens = 0.75;
const promptSlack = 300;
const minSeconds = 10;

export type BarTime = { start: number; end: number };

type Section = { label: string; text: string; start: number; seconds: number; vocal: boolean };

export type Reference = { abc: string; lyrics: string; tokens: number[]; whole: boolean; label: string; seconds: number; maxTokens: number };

function sections(abc: string, measures: BarTime[]): { head: string; list: Section[] } | null {
  const at = abc.search(/^% /m);
  if (at < 0) return null;
  const head = abc.slice(0, at);
  const body = abc.slice(at);
  // a meter change mid song breaks the bar to seconds math, skip those
  if (/^M:/m.test(body)) return null;
  const list: Section[] = [];
  let start = 0;
  let bar = 0;
  for (const chunk of body.split(/^(?=% )/m)) {
    const text = chunk.endsWith("\n") ? chunk : `${chunk}\n`;
    const label = text.slice(2, text.indexOf("\n")).trim();
    const bars = checkAbc(head + text).measures;
    const first = measures[bar];
    const last = measures[bar + bars - 1];
    // real bar times from the transcriber beat the tempo math, which drifts when the band does
    const from = first && last ? first.start : start;
    const seconds = first && last ? last.end - first.start : (abcSeconds(head + text) ?? 0);
    const lines = text.split("\n");
    const vocal = lines.some((line, i) => line.startsWith("V: Vocal") && /[a-gA-G]/.test((lines[i + 1] ?? "").replace(/"[^"]*"/g, "").replace(/[Zz]\d*/g, "")));
    list.push({ label, text, start: from, seconds, vocal });
    start = from + seconds;
    bar += bars;
  }
  return { head, list };
}

export function composeBudget(seconds: number) {
  return Math.ceil(seconds * tokenHz * 1.2) + 250;
}

export function pickReference(abc: string, tokens: number[], sourceLyrics: string, lyrics: string, style: string, measures: BarTime[], fit: boolean): Reference | null {
  const parsed = sections(abc, measures);
  const list = parsed?.list ?? [];
  const first = list[0];
  const last = list[list.length - 1];
  if (!parsed || !first || !last) return null;
  const maxTokens = composeBudget(last.start + last.seconds - first.start);
  const words = sungLines(sourceLyrics) ? sourceLyrics : lyrics;
  const blocks = fitLyrics(abc, words).split(/\n\s*\n/);
  const from = Math.round(first.start * tokenHz);
  let top = list.length;
  while (top > 1 && /^silence/i.test(list[top - 1]?.label ?? "")) top--;
  for (let n = top; n > 0; n--) {
    const kept = list.slice(0, n);
    const end = kept[n - 1] as Section;
    const to = Math.round((end.start + end.seconds) * tokenHz);
    if (to > tokens.length + 2 || !kept.some((s) => s.vocal)) continue;
    const seconds = end.start + end.seconds - first.start;
    if (seconds < minSeconds) return null;
    const whole = n === top;
    const refLyrics = whole && !fit ? words.trim() : blocks.slice(0, n).join("\n\n");
    const refAbc = parsed.head + kept.map((s) => s.text).join("") + abc.slice(parsed.head.length);
    const prompt = Math.ceil((style.length + refAbc.length + refLyrics.length + lyrics.length) * charTokens) + (to - from) + promptSlack;
    if (prompt + maxTokens > kvSlots) continue;
    return { abc: refAbc, lyrics: `${refLyrics}\n\n${lyrics}`, tokens: tokens.slice(from, Math.min(to, tokens.length)), whole, label: end.label, seconds, maxTokens };
  }
  return null;
}
