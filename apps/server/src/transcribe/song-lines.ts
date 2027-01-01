import type { Transcript } from "./gemini";

export type SungWord = { text: string; start: number; end: number };
export type SungLine = { text: string; start: number; end: number };

const longestLine = 16;
const echoLines = 4;

const wordsOf = (line: string) =>
  line
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean);

function breakAfter(word: SungWord, next: SungWord) {
  const gap = Math.max(0, Math.min(1.5, next.start - word.end));
  const mark = /[.!?。！？]["')]*$/.test(word.text) ? 1.6 : /[,;:，、]["')]*$/.test(word.text) ? 1 : 0;
  return gap * 2.5 + mark + (/^["'(]?\p{Lu}/u.test(next.text) && !/^I\b/.test(next.text) ? 0.3 : 0);
}

const lengthCost = (count: number) => (count < 6 ? (6 - count) * 0.45 : count > 10 ? (count - 10) * 0.6 : 0);

function tidy(text: string) {
  const line = text.replace(/[,.;:，。、]+$/, "").trim();
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export function lyricLines(words: SungWord[]): SungLine[] {
  const best = [0];
  const from = [0];
  for (let end = 1; end <= words.length; end++) {
    best[end] = Infinity;
    for (let start = Math.max(0, end - longestLine); start < end; start++) {
      const gain = end < words.length ? breakAfter(words[end - 1] as SungWord, words[end] as SungWord) : 0;
      const inside = (words[end - 1] as SungWord).end - (words[start] as SungWord).start;
      const cost = (best[start] as number) + 1.3 + lengthCost(end - start) + Math.max(0, inside - 7) * 0.4 - gain;
      if (cost < (best[end] as number)) {
        best[end] = cost;
        from[end] = start;
      }
    }
  }
  const lines: SungLine[] = [];
  for (let end = words.length; end > 0; end = from[end] as number) {
    const part = words.slice(from[end] as number, end);
    lines.unshift({ text: tidy(part.map((w) => w.text).join(" ")), start: (part[0] as SungWord).start, end: (part.at(-1) as SungWord).end });
  }
  return lines.filter((line) => line.text);
}

function alike(a: string[], b: string[]) {
  if (a.length < 3 || b.length < 3) return false;
  let row = new Array<number>(b.length + 1).fill(0);
  for (const word of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) next[j] = b[j - 1] === word ? (row[j - 1] as number) + 1 : Math.max(row[j] as number, next[j - 1] as number);
    row = next;
  }
  return (2 * (row[b.length] as number)) / (a.length + b.length) >= 0.7;
}

export function lyricSections(lines: SungLine[]): Transcript["sections"] {
  const words = lines.map((line) => wordsOf(line.text));
  const again = words.map((mine, i) => words.some((other, j) => Math.abs(i - j) >= echoLines && alike(mine, other)));
  const chorus = again.map((yes, i) => yes || (!!again[i - 1] && !!again[i + 1]));
  const pair = chorus.map((yes, i) => yes && (!!chorus[i - 1] || !!chorus[i + 1]));
  const settled = pair.map((yes, i) => yes || (!!pair[i - 1] && !!pair[i + 1]));
  const sections: Transcript["sections"] = [];
  let verses = 0;
  lines.forEach((line, i) => {
    const previous = lines[i - 1];
    const rest = previous ? line.start - previous.end : 0;
    const paused = rest >= 5 && (sections.at(-1)?.lines.length ?? 0) > 2 && lines.length - i > 2;
    if (!previous || settled[i] !== settled[i - 1] || paused) sections.push({ tag: settled[i] ? "Chorus" : `Verse ${++verses}`, performer: "", description: "", lines: [] });
    sections.at(-1)?.lines.push(line.text);
  });
  return sections;
}
