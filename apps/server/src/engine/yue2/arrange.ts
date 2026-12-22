import { bpmLimits, stripLyricCues } from "@runo/shared";

const labelNames: Record<string, string> = { intro: "Intro", verse: "Verse", chorus: "Chorus", bridge: "Bridge", interlude: "Interlude", outro: "Outro", "pre-chorus": "Pre-Chorus" };

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

type Block = { tag: string | null; lines: string[] };
export type SectionLyrics = { label: string; lines: string[]; at?: number[]; kind?: "chorus" | "verse"; hook?: number };

export function labeledBlocks(text: string): Block[] {
  const lyrics = stripLyricCues(text.replace(/\r\n/g, "\n"));
  const blocks: Block[] = [];
  let cur: Block | null = null;
  for (const line of lyrics.split("\n")) {
    const s = line.trim();
    if (s.startsWith("[") && s.endsWith("]")) blocks.push((cur = { tag: s, lines: [] }));
    else if (s && cur) cur.lines.push(s);
  }
  if (blocks.length > 0) return blocks;
  return lyrics.split(/\n\s*\n/).map((p) => ({ tag: null, lines: p.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) }));
}

const lyricBlocks = (lyrics: string) => labeledBlocks(lyrics).map((b) => b.lines);

function scoreSections(abc: string) {
  const out: { label: string; lines: string[] }[] = [];
  for (const line of abc.split(/\r?\n/)) {
    if (line.startsWith("% ")) out.push({ label: line.slice(2).trim(), lines: [] });
    else out.at(-1)?.lines.push(line);
  }
  return out.map((sec) => ({
    label: sec.label,
    vocal: sec.lines.some((line, i) => line.startsWith("V: Vocal") && /[a-gA-G]/.test((sec.lines[i + 1] ?? "").replace(/"[^"]*"/g, "").replace(/[Zz]\d*/g, ""))),
  }));
}

export function sungLines(lyrics: string) {
  return lyricBlocks(lyrics).some((b) => b.length > 0);
}

export const sectionLabel = (label: string) => labelNames[label.toLowerCase()] ?? titleCase(label);

function deal(abc: string, blocks: Block[]) {
  const sung = blocks.filter((b) => b.lines.length > 0);
  const sections: SectionLyrics[] = scoreSections(abc).map((sec) => ({ label: sectionLabel(sec.label), lines: sec.vocal && sung.length > 0 ? sung.shift()!.lines : [] }));
  return { sections, rest: sung };
}

const sectionText = (s: SectionLyrics) => `[${s.label}]\n${s.lines.join("\n")}`;
export const joinSections = (sections: SectionLyrics[]) => sections.map(sectionText).join("\n\n");

export function sectionLyrics(abc: string, lyrics: string) {
  return deal(abc, labeledBlocks(lyrics)).sections;
}

export function fitLyrics(abc: string, lyrics: string) {
  const { sections, rest } = deal(abc, labeledBlocks(lyrics));
  const out = sections.map(sectionText);
  if (out.length === 0) return lyrics;
  if (rest.length > 0) out[out.length - 1] += `\n${rest.flatMap((b) => b.lines).join("\n")}`;
  return out.join("\n\n");
}

export function fitOpening(opening: string, lyrics: string) {
  const { sections, rest } = deal(opening, labeledBlocks(lyrics));
  if (sections.length === 0) return lyrics;
  return [joinSections(sections), ...rest.map((b) => `${b.tag ?? "[Verse]"}\n${b.lines.join("\n")}`)].join("\n\n");
}

export function styleTempo(style: string) {
  const m = /\b(\d{2,3})\s*bpm\b/i.exec(style);
  const bpm = m ? Number(m[1]) : 0;
  return bpm >= bpmLimits.min && bpm <= bpmLimits.max ? bpm : null;
}

export function setTempo(abc: string, bpm: number) {
  if (/^Q:.*$/m.test(abc)) return abc.replace(/^Q:.*$/m, `Q:1/4=${bpm}`);
  return abc.replace(/^K:/m, `Q:1/4=${bpm}\nK:`);
}
