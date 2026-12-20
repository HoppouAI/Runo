import { setTempo } from "../yue2/arrange";
import { keyShift, parseKey, transposeLines } from "../yue2/scores";

export function scoreBpm(abc: string) {
  const bpm = Number(/^Q:\s*(?:\d+\/\d+\s*=\s*)?([\d.]+)/m.exec(abc)?.[1] ?? 0);
  return Number.isFinite(bpm) && bpm > 0 ? bpm : 0;
}

export function retuneScore(abc: string, bpm: number, keyscale: string) {
  let out = abc;
  if (bpm > 0 && Math.round(scoreBpm(out)) !== Math.round(bpm)) out = setTempo(out, Math.round(bpm));
  const line = /^K:(.*)$/m.exec(out);
  const from = line ? parseKey(line[1] ?? "") : null;
  const to = keyscale ? parseKey(keyscale) : null;
  if (!from || !to || (from.tonic === to.tonic && from.minor === to.minor)) return out;
  const lines = transposeLines(out.replace(/\r/g, "").split("\n"), from, keyShift(from, to), to.fifths);
  return lines.map((l) => (/^K:/.test(l) ? `K:${to.tonic}${to.minor ? "m" : ""}` : l)).join("\n");
}
