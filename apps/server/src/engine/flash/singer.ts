import type { FlashRequestInput, Song } from "@runo/shared";
import type { PipelineDeps } from "../pipeline";
import { sectionsBetween, sectionTimes, type BarTime } from "../yue2/reference";
import { keptAudio, type FlashHear } from "./keep";
import { priorPlan } from "./remix";

const longest = 60;
const shortest = 10;

export function singerSpan(abc: string, measures: BarTime[], duration: number) {
  const list = sectionTimes(abc, measures);
  const parts = list.map((s, i) => ({ ...s, i })).filter((s) => s.start + shortest < duration && !/^(intro|outro)/i.test(s.label));
  const noted = parts.filter((s) => s.vocal);
  const sung = noted.length ? noted : parts.filter((s) => /^(verse|chorus)/i.test(s.label));
  const first = sung.find((s) => /^verse/i.test(s.label)) ?? sung[0];
  if (!first) return null;
  const chorus = sung.find((s) => s.i > first.i && /^chorus/i.test(s.label));
  const span = (from: number, to: number) => list[to]!.start + list[to]!.seconds - list[from]!.start;
  let from = first.i;
  let to = chorus?.i ?? first.i;
  if (span(from, to) > longest && chorus) from = chorus.i;
  while (span(from, to) < shortest && list[to + 1]?.vocal) to++;
  const start = list[from]!.start;
  const end = Math.min(duration, list[to]!.start + list[to]!.seconds);
  return end - start >= shortest && end - start <= longest * 1.5 ? { start, end } : null;
}

export async function hearSinger(deps: PipelineDeps, jobId: string, source: Song, request: FlashRequestInput, layout: { abc: string; measures: BarTime[] }, language: string, signal: AbortSignal, encoder: boolean, hear?: FlashHear) {
  if (source.instrumental || !request.prior_score) return null;
  const span = singerSpan(layout.abc, layout.measures, source.duration);
  const part = span && sectionsBetween(layout.abc, layout.measures, span.start, span.end);
  if (!span || !part) return null;
  const kept = await keptAudio(deps, jobId, { mode: "sample", songId: source.id, start: span.start, end: span.end, auto: false, add: 0 }, signal, false, encoder, hear);
  if (!kept.lyrics.trim()) return null;
  const caption = source.caption.trim() || request.caption;
  const turn = { prior_caption: caption, prior_lyrics: kept.lyrics.trim(), prior_plan: priorPlan(part.abc, caption, part.seconds, language), prior_score: part.abc };
  const whole = { caption: request.prior_caption ?? request.caption, lyrics: request.prior_lyrics ?? request.lyrics, plan: request.prior_plan ?? "", score: request.prior_score };
  console.log(`flash keeps the singer of ${source.title}: ${kept.start.toFixed(1)}s to ${kept.end.toFixed(1)}s, ${kept.tokens.length} tokens`);
  return { turn: { ...turn, priors: [...(request.priors ?? []), whole] }, tokens: kept.tokens };
}
