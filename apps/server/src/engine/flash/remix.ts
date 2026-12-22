import { abcSeconds, type Song } from "@runo/shared";
import { buildMashup, field, parseKey, ScoreError, type MashupSource } from "../yue2/scores";

export type Turn = { lyrics: string; score: string; seconds: number };

export function mashupTurn(a: Song, first: MashupSource, b: Song, second: MashupSource): { turns: Turn[]; lyrics: string; spliced: boolean } {
  try {
    const built = buildMashup([first, second], null);
    return { turns: [{ lyrics: built.lyrics, score: built.abc, seconds: abcSeconds(built.abc) ?? a.duration }], lyrics: built.lyrics, spliced: true };
  } catch (err) {
    if (!(err instanceof ScoreError)) throw err;
    console.warn(`mashup keeps the two songs apart: ${err.message}`);
    const own = (song: Song, source: MashupSource): Turn => ({ lyrics: song.instrumental ? "[Instrumental]" : song.lyrics.trim() || "[Instrumental]", score: source.abc, seconds: song.duration });
    return { turns: [own(a, first), own(b, second)], lyrics: mashupWords(a, b), spliced: false };
  }
}

export function priorTurn(turn: Turn, caption: string, language: string) {
  const sung = turn.lyrics.trim() !== "[Instrumental]";
  return { caption, lyrics: turn.lyrics, score: turn.score, plan: priorPlan(turn.score, caption, turn.seconds, !sung ? "zxx" : /^[a-z]{2}$/.test(language) ? language : "en") };
}

function mashupWords(a: Song, b: Song) {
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
