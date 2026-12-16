import type { Song } from "@runo/shared";
import { field, parseKey } from "../yue2/scores";

export function mashupWords(a: Song, b: Song) {
  const blocks = (s: Song) => (s.instrumental ? [] : s.lyrics.replace(/\r/g, "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean));
  const chorus = (p: string) => /^\[(pre-?)?chorus|^\[hook/i.test(p);
  const first = blocks(a);
  const hooks = blocks(b).filter(chorus);
  if (!first.length) return hooks.length ? hooks.join("\n\n") : "[Instrumental]";
  let next = 0;
  return first.map((p) => (chorus(p) && hooks.length ? hooks[next++ % hooks.length]! : p)).join("\n\n");
}

export function priorPlan(score: string, caption: string, duration: number, language: string) {
  const head = score.replace(/\r/g, "").split("\n");
  const end = head.findIndex((l) => l.startsWith("K:"));
  const top = head.slice(0, end < 0 ? head.length : end + 1);
  const lines: string[] = [];
  const bpm = /^Q:\s*1\/4\s*=\s*([\d.]+)/m.exec(score)?.[1];
  if (bpm) lines.push(`bpm: ${Math.round(Number(bpm))}`);
  lines.push(`caption: ${caption.replace(/\s+/g, " ").trim()}`);
  if (duration > 0) lines.push(`duration: ${Math.round(duration)}`);
  const key = parseKey(field(top, "K"));
  if (key) lines.push(`keyscale: ${key.tonic.replace(/^([A-G])b$/, "$1\u266d")} ${key.minor ? "minor" : "major"}`);
  lines.push(`language: ${language}`);
  const meter = field(top, "M").split("/")[0]?.trim();
  if (meter && /^\d+$/.test(meter)) lines.push(`timesignature: ${meter}`);
  return `<think>\n${lines.join("\n")}\n</think>`;
}
