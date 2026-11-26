import { abcSeconds } from "@runo/shared";
import { fitLyrics, sungLines } from "./arrange";

const tokenHz = 25;
const minSeconds = 10;
const maxSeconds = 40;

type Section = { label: string; text: string; start: number; seconds: number; vocal: boolean };

export type Reference = { abc: string; lyrics: string; tokens: number[]; label: string; start: number; seconds: number };

function sections(abc: string): { head: string; list: Section[] } | null {
  const at = abc.search(/^% /m);
  if (at < 0) return null;
  const head = abc.slice(0, at);
  const body = abc.slice(at);
  // a meter change mid song breaks the bar to seconds math, skip those
  if (/^M:/m.test(body)) return null;
  const list: Section[] = [];
  let start = 0;
  for (const chunk of body.split(/^(?=% )/m)) {
    const text = chunk.endsWith("\n") ? chunk : `${chunk}\n`;
    const label = text.slice(2, text.indexOf("\n")).trim();
    const seconds = abcSeconds(head + text) ?? 0;
    const lines = text.split("\n");
    const vocal = lines.some((line, i) => line.startsWith("V: Vocal") && /[a-gA-G]/.test((lines[i + 1] ?? "").replace(/"[^"]*"/g, "").replace(/[Zz]\d*/g, "")));
    list.push({ label, text, start, seconds, vocal });
    start += seconds;
  }
  return { head, list };
}

export function pickReference(abc: string, tokens: number[], sourceLyrics: string, lyrics: string): Reference | null {
  const parsed = sections(abc);
  if (!parsed) return null;
  const fits = (s: Section) => s.vocal && s.seconds >= minSeconds && s.seconds <= maxSeconds && Math.round((s.start + s.seconds) * tokenHz) <= tokens.length;
  const chorus = parsed.list.findIndex((s) => /^chorus/i.test(s.label) && fits(s));
  const pick = chorus >= 0 ? chorus : parsed.list.findIndex(fits);
  const section = parsed.list[pick];
  if (!section) return null;
  const words = sungLines(sourceLyrics) ? sourceLyrics : lyrics;
  const block = fitLyrics(abc, words).split(/\n\s*\n/)[pick] ?? `[${section.label}]`;
  const from = Math.round(section.start * tokenHz);
  const to = Math.round((section.start + section.seconds) * tokenHz);
  return {
    abc: parsed.head + section.text + abc.slice(parsed.head.length),
    lyrics: `${block}\n\n${lyrics}`,
    tokens: tokens.slice(from, to),
    label: section.label,
    start: section.start,
    seconds: section.seconds,
  };
}
