import { bpmLimits } from "@runo/shared";

const labelNames: Record<string, string> = { intro: "Intro", verse: "Verse", chorus: "Chorus", bridge: "Bridge", interlude: "Interlude", outro: "Outro", "pre-chorus": "Pre-Chorus" };

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

function lyricBlocks(lyrics: string) {
  const blocks: string[][] = [];
  let cur: string[] | null = null;
  for (const line of lyrics.split(/\r?\n/)) {
    const s = line.trim();
    if (s.startsWith("[") && s.endsWith("]")) blocks.push((cur = []));
    else if (s && cur) cur.push(s);
  }
  if (blocks.length > 0) return blocks;
  return lyrics.split(/\n\s*\n/).map((p) => p.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
}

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

export function fitLyrics(abc: string, lyrics: string) {
  const sung = lyricBlocks(lyrics).filter((b) => b.length > 0);
  const out: string[] = [];
  for (const sec of scoreSections(abc)) {
    const label = labelNames[sec.label.toLowerCase()] ?? titleCase(sec.label);
    const lines = sec.vocal && sung.length > 0 ? sung.shift()! : [];
    out.push(`[${label}]\n${lines.join("\n")}`);
  }
  if (out.length === 0) return lyrics;
  if (sung.length > 0) out[out.length - 1] += `\n${sung.flat().join("\n")}`;
  return out.join("\n\n");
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
