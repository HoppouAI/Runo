import { abcSeconds, checkAbc } from "@runo/shared";
import { fitLyrics, sungLines } from "./arrange";

const tokenHz = 25;
const minSeconds = 10;
const maxSeconds = 40;

export type BarTime = { start: number; end: number };

type Section = { label: string; text: string; start: number; seconds: number; vocal: boolean; bar: number; bars: number };

export type Reference = { abc: string; lyrics: string; tokens: number[]; label: string; start: number; seconds: number };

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
    list.push({ label, text, start: from, seconds, vocal, bar, bars });
    start = from + seconds;
    bar += bars;
  }
  return { head, list };
}

export function sectionStart(abc: string, measures: BarTime[] = [], kind: "chorus" | "verse" = "chorus"): number | null {
  const list = sections(abc, measures)?.list ?? [];
  const pick = list.find((s) => s.label.toLowerCase().startsWith(kind)) ?? list.find((s) => !/^intro/i.test(s.label));
  return pick ? pick.start : null;
}

export type SectionTime = { label: string; start: number; seconds: number; vocal: boolean; bar: number; bars: number };

export function sectionTimes(abc: string, measures: BarTime[] = []): SectionTime[] {
  return (sections(abc, measures)?.list ?? []).filter((s) => s.seconds > 0).map(({ label, start, seconds, vocal, bar, bars }) => ({ label, start, seconds, vocal, bar, bars }));
}

export function sectionsBetween(abc: string, measures: BarTime[], start: number, end: number): { abc: string; seconds: number } | null {
  const parsed = sections(abc, measures);
  if (!parsed || !parsed.list.length) return null;
  const overlap = (s: Section) => Math.max(0, Math.min(end, s.start + s.seconds) - Math.max(start, s.start));
  let picked = parsed.list.filter((s) => s.seconds > 0 && overlap(s) >= s.seconds / 2);
  if (!picked.length) {
    const best = parsed.list.reduce((a, b) => (overlap(b) > overlap(a) ? b : a));
    if (overlap(best) <= 0) return null;
    picked = [best];
  }
  return { abc: parsed.head + picked.map((s) => s.text).join(""), seconds: picked.reduce((sum, s) => sum + s.seconds, 0) };
}

export function pickReference(abc: string, tokens: number[], sourceLyrics: string, lyrics: string, measures: BarTime[] = []): Reference | null {
  const parsed = sections(abc, measures);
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
