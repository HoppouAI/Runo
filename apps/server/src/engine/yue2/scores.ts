import { joinSections, sectionLabel, sectionLyrics, setTempo, type SectionLyrics } from "./arrange";

type Key = { tonic: string; minor: boolean; fifths: number };
type Section = { label: string; lines: string[] };
type Score = { head: string[]; sections: Section[] };

class ScoreError extends Error {}

const letters = "CDEFGAB";
const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const majorKeys: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
const minorKeys: Record<string, number> = { A: 0, E: 1, B: 2, "F#": 3, "C#": 4, "G#": 5, "D#": 6, "A#": 7, D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6, Ab: -7 };
const accIn: Record<string, number> = { "^^": 2, "^": 1, "=": 0, _: -1, __: -2 };
const accOut: Record<number, string> = { 2: "^^", 1: "^", 0: "=", [-1]: "_", [-2]: "__" };
const sharpNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flatNames = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const pitchClass = (name: string) => mod12(base[name[0]!]! + (name.endsWith("#") ? 1 : name.endsWith("b") ? -1 : 0));
const isMusic = (line: string) => !!line && !line.startsWith("%") && !/^[A-Za-z]:/.test(line);
const chorusLike = (label: string) => /^(chorus|hook|refrain)/i.test(label.trim());
const dropped = (label: string) => /^(silence|end)\b/i.test(label.trim());

function parseScore(abc: string): Score | null {
  const lines = abc.replace(/\r\n/g, "\n").split("\n");
  const first = lines.findIndex((l) => l.startsWith("% "));
  if (first < 0) return null;
  const sections: Section[] = [];
  for (const line of lines.slice(first)) {
    if (line.startsWith("% ")) sections.push({ label: line.slice(2).trim(), lines: [] });
    else if (line.trim()) sections.at(-1)!.lines.push(line);
  }
  return { head: lines.slice(0, first), sections };
}

const emit = (head: string[], sections: Section[]) => [...head, ...sections.flatMap((s) => [`% ${s.label}`, ...s.lines])].join("\n");
const field = (head: string[], name: string) => head.find((l) => l.startsWith(`${name}:`))?.slice(name.length + 1).trim() ?? "";

function unitOf(head: string[]) {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(field(head, "L"));
  return m ? Number(m[1]) / Number(m[2]) : 1 / 8;
}

function parseKey(value: string): Key | null {
  const m = /^\s*([A-Ga-g])([#b]?)\s*(m(?:in(?:or)?)?)?(?![a-z])/.exec(value);
  if (!m) return null;
  const tonic = m[1]!.toUpperCase() + m[2];
  const minor = !!m[3];
  const fifths = (minor ? minorKeys : majorKeys)[tonic];
  return fifths === undefined ? null : { tonic, minor, fifths };
}

function signature(fifths: number) {
  const sig: Record<string, number> = Object.fromEntries([...letters].map((l) => [l, 0]));
  for (const l of "FCGDAEB".slice(0, Math.max(0, fifths))) sig[l] = 1;
  for (const l of "BEADGCF".slice(0, Math.max(0, -fifths))) sig[l] = -1;
  return sig;
}

function keyShift(from: Key, to: Key) {
  let target = pitchClass(to.tonic);
  if (from.minor !== to.minor) target = mod12(target + (to.minor ? 3 : -3));
  const d = mod12(target - pitchClass(from.tonic));
  return d > 5 ? d - 12 : d;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function length(num: number, den: number) {
  const g = gcd(num, den);
  const n = num / g;
  const d = den / g;
  if (d === 1) return n === 1 ? "" : String(n);
  return `${n === 1 ? "" : n}/${d}`;
}

type Walker = { note: (acc: string | undefined, letter: string, marks: string) => string; chord?: (name: string) => string; length?: (text: string) => string; bar?: () => void };

function walk(line: string, on: Walker) {
  const out: string[] = [];
  const note = /(\^\^|\^|__|_|=)?([A-Ga-gzx])([,']*)/y;
  const dur = /(\d*)(\/*)(\d*)/y;
  let i = 0;
  while (i < line.length) {
    const ch = line[i]!;
    if (ch === '"' || ch === "!") {
      const close = line.indexOf(ch, i + 1);
      const end = close < 0 ? line.length : close + 1;
      const inner = line.slice(i + 1, close < 0 ? line.length : close);
      out.push(ch === '"' && on.chord ? `"${on.chord(inner)}"` : line.slice(i, end));
      i = end;
      continue;
    }
    if (ch === "[" && /^\[[A-Za-z]:/.test(line.slice(i, i + 3))) {
      const close = line.indexOf("]", i);
      const end = close < 0 ? line.length : close + 1;
      out.push(line.slice(i, end));
      i = end;
      continue;
    }
    if (ch === "(" && /\d/.test(line[i + 1] ?? "")) {
      const m = /^\(\d+/.exec(line.slice(i))!;
      out.push(m[0]);
      i += m[0].length;
      continue;
    }
    if (ch === "Z") {
      const m = /^Z\d*/.exec(line.slice(i))!;
      out.push(m[0]);
      i += m[0].length;
      continue;
    }
    if (ch === "|") {
      on.bar?.();
      out.push(ch);
      i += 1;
      continue;
    }
    note.lastIndex = i;
    const m = note.exec(line);
    if (m) {
      out.push(on.note(m[1], m[2]!, m[3] ?? ""));
      dur.lastIndex = note.lastIndex;
      const d = dur.exec(line)!;
      out.push(on.length ? on.length(d[0]) : d[0]);
      i = dur.lastIndex;
      continue;
    }
    out.push(ch);
    i += 1;
  }
  return out.join("");
}

function scaleLengths(lines: string[], factor: number) {
  if (factor === 1) return lines;
  const scale = (text: string) => {
    const m = /^(\d*)(\/*)(\d*)$/.exec(text)!;
    const num = m[1] ? Number(m[1]) : 1;
    const den = m[2] ? (m[3] ? Number(m[3]) : 2 ** m[2].length) : 1;
    return length(num * factor, den);
  };
  return lines.map((line) => (isMusic(line) ? walk(line, { note: (acc, letter, marks) => (acc ?? "") + letter + marks, length: scale }) : line));
}

function transposeLines(lines: string[], from: Key, semis: number, toFifths: number) {
  if (semis === 0 && from.fifths === toFifths) return lines;
  const oldSig = signature(from.fifths);
  const newSig = signature(toFifths);
  const names = toFifths >= 0 ? sharpNames : flatNames;
  const moveRoot = (root: string) => names[mod12(pitchClass(root) + semis)]!;
  const moveChord = (text: string) => {
    const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(text);
    return m ? moveRoot(m[1]!) + m[2] + (m[3] ? `/${moveRoot(m[3])}` : "") : text;
  };
  const spell = (midi: number, state: Map<string, number>) => {
    const p = mod12(midi);
    const cands: [string, number][] = [];
    for (const l of letters) for (const a of [-1, 0, 1]) if (mod12(base[l]! + a) === p) cands.push([l, a]);
    const pref = toFifths >= 0 ? 1 : -1;
    const [l, a] = cands.find(([l, a]) => newSig[l] === a) ?? cands.find(([, a]) => a === 0) ?? cands.find(([, a]) => a === pref) ?? cands[0]!;
    const octave = Math.floor((midi - a - base[l]!) / 12) - 1;
    let text = (octave <= 4 ? l : l.toLowerCase()) + (octave < 4 ? ",".repeat(4 - octave) : octave > 5 ? "'".repeat(octave - 5) : "");
    const slot = `${l}${octave}`;
    if ((state.get(slot) ?? newSig[l]) !== a) {
      state.set(slot, a);
      text = accOut[a] + text;
    }
    return text;
  };
  return lines.map((line) => {
    if (!isMusic(line)) return line;
    const src = new Map<string, number>();
    const dst = new Map<string, number>();
    return walk(line, {
      chord: moveChord,
      note: (acc, letter, marks) => {
        if (letter === "z" || letter === "x") return letter;
        const l = letter.toUpperCase();
        const octave = (letter === l ? 4 : 5) - (marks.match(/,/g)?.length ?? 0) + (marks.match(/'/g)?.length ?? 0);
        if (acc !== undefined) src.set(`${l}${octave}`, accIn[acc]!);
        const a = src.get(`${l}${octave}`) ?? oldSig[l]!;
        return spell((octave + 1) * 12 + base[l]! + a + semis, dst);
      },
      bar: () => {
        src.clear();
        dst.clear();
      },
    });
  });
}

type Piece = { text: string; units: number; note: string };

function barPieces(bar: string): Piece[] | null {
  const pieces: Piece[] = [];
  const note = /(\^\^|\^|__|_|=)?[A-Ga-gzx][,']*/y;
  const dur = /(\d*)(\/*)(\d*)(-?)/y;
  let i = 0;
  while (i < bar.length) {
    const ch = bar[i]!;
    if (ch === '"' || ch === "!") {
      const close = bar.indexOf(ch, i + 1);
      const end = close < 0 ? bar.length : close + 1;
      pieces.push({ text: bar.slice(i, end), units: 0, note: "" });
      i = end;
      continue;
    }
    if (ch === "[" && /^\[[A-Za-z]:/.test(bar.slice(i, i + 3))) {
      const close = bar.indexOf("]", i);
      const end = close < 0 ? bar.length : close + 1;
      pieces.push({ text: bar.slice(i, end), units: 0, note: "" });
      i = end;
      continue;
    }
    if (/[([<>Z]/.test(ch)) return null;
    note.lastIndex = i;
    const m = note.exec(bar);
    if (m) {
      dur.lastIndex = note.lastIndex;
      const d = dur.exec(bar)!;
      const num = d[1] ? Number(d[1]) : 1;
      const den = d[2] ? (d[3] ? Number(d[3]) : 2 ** d[2].length) : 1;
      pieces.push({ text: m[0] + d[0], units: num / den, note: m[0] });
      i = dur.lastIndex;
      continue;
    }
    pieces.push({ text: ch, units: 0, note: "" });
    i += 1;
  }
  return pieces;
}

function lengthText(units: number) {
  for (const den of [1, 2, 4, 8, 16, 32, 64]) {
    const num = units * den;
    if (Math.abs(num - Math.round(num)) < 1e-6) return length(Math.round(num), den);
  }
  return length(Math.max(1, Math.round(units * 64)), 64);
}

function fixBar(bar: string, target: number) {
  const pieces = barPieces(bar);
  if (!pieces || !pieces.some((p) => p.note)) return bar;
  const total = pieces.reduce((sum, p) => sum + p.units, 0);
  if (Math.abs(total - target) < 1e-6) return bar;
  if (total < target) return `${bar.replace(/-(\s*)$/, "$1").trimEnd()} z${lengthText(target - total)} `;
  let used = 0;
  let out = "";
  let pending = "";
  for (const p of pieces) {
    if (!p.note) {
      pending += p.text;
      continue;
    }
    if (used >= target - 1e-6) break;
    const left = target - used;
    out += pending + (p.units <= left + 1e-6 ? p.text : p.note + lengthText(left));
    used += Math.min(p.units, left);
    pending = "";
  }
  return `${out.replace(/-\s*$/, "").trimEnd()} `;
}

function voiceOf(line: string) {
  return /^V:\s*(\S+)/.exec(line)?.[1] ?? "";
}

export function repairScore(abc: string) {
  const score = parseScore(abc);
  if (!score) return abc;
  const meter = field(score.head, "M");
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(meter);
  const bar = m ? Number(m[1]) / Number(m[2]) : meter.startsWith("C") || !meter ? 1 : 0;
  if (!bar) return abc;
  const target = bar / unitOf(score.head);
  const sections = score.sections.map((section) => {
    const lines = section.lines.map((line) => (isMusic(line) ? line.split(/(\|\]|\|\||\|:|:\||\|)/).map((part, i) => (i % 2 === 0 && part.trim() ? fixBar(part, target) : part)).join("") : line));
    const counts = new Map<string, { bars: number; last: number }>();
    const even = () => {
      const most = Math.max(0, ...[...counts.values()].map((c) => c.bars));
      for (const c of counts.values()) {
        if (c.bars >= most) continue;
        const line = lines[c.last]!.trimEnd();
        lines[c.last] = `${line.endsWith("|") ? line : `${line} |`} Z${most - c.bars} |`;
      }
      counts.clear();
    };
    let voice = "";
    lines.forEach((line, i) => {
      if (line.startsWith("V:")) {
        voice = voiceOf(line);
        if (counts.has(voice)) even();
      } else if (isMusic(line) && voice) {
        const c = counts.get(voice) ?? { bars: 0, last: i };
        counts.set(voice, { bars: c.bars + lineBars(line), last: i });
      }
    });
    even();
    return { ...section, lines };
  });
  return emit(score.head, sections);
}

type Source = { abc: string; lyrics: string; instrumental: boolean };
type Picked = { song: number; section: Section; index: number; slot: Section };

function lineBars(line: string) {
  return line
    .split("|")
    .map((bar) => bar.trim())
    .filter(Boolean)
    .reduce((sum, bar) => sum + (/^Z\d*$/.test(bar) ? Number(bar.slice(1) || 1) : 1), 0);
}

function sectionBars(lines: string[]) {
  return lines.reduce((sum, line, i) => sum + (lines[i - 1]?.startsWith("V: Vocal") ? lineBars(line) : 0), 0);
}

function trimBars(lines: string[], limit: number) {
  const blocks: string[][] = [];
  for (const line of lines) {
    if (line.startsWith("V: Vocal") || blocks.length === 0) blocks.push([]);
    blocks.at(-1)!.push(line);
  }
  const kept: string[] = [];
  let bars = 0;
  for (const block of blocks) {
    if (kept.length > 0 && bars >= limit) break;
    kept.push(...block);
    bars += sectionBars(block);
  }
  return kept;
}

type Mashup = { abc: string; lyrics: string; order: string[] };

function vocalSection(section: Section) {
  return section.lines.some((line, i) => line.startsWith("V: Vocal") && /[a-gA-G]/.test((section.lines[i + 1] ?? "").replace(/"[^"]*"/g, "").replace(/[Zz]\d*/g, "")));
}

function pickSections(a: Section[], b: Section[]): Picked[] {
  const keepA = a.map((section, index) => ({ section, index })).filter((s) => !dropped(s.section.label));
  const fromB = b.map((section, index) => ({ section, index })).filter((s) => !dropped(s.section.label));
  const bVocal = fromB.filter((s) => vocalSection(s.section));
  const sungChorus = bVocal.filter((s) => chorusLike(s.section.label));
  const bChorus = sungChorus.length > 0 ? sungChorus : fromB.filter((s) => chorusLike(s.section.label));
  if (keepA.some((s) => chorusLike(s.section.label)) && bChorus.length > 0) {
    let next = 0;
    return keepA.map((s) => (chorusLike(s.section.label) ? { song: 1, ...bChorus[next++ % bChorus.length]!, slot: s.section } : { song: 0, ...s, slot: s.section }));
  }
  if (bVocal.length === 0) throw new ScoreError("The second song has no chorus or sung sections to trade in, pick another song");
  let turn = 0;
  let next = 0;
  return keepA.map((s) => {
    if (!vocalSection(s.section)) return { song: 0, ...s, slot: s.section };
    turn += 1;
    return turn % 2 === 0 ? { song: 1, ...bVocal[next++ % bVocal.length]!, slot: s.section } : { song: 0, ...s, slot: s.section };
  });
}

export function buildMashup(sources: [Source, Source], bpm: number | null): Mashup {
  const [a, b] = sources.map((s) => parseScore(s.abc));
  if (!a || !b) throw new ScoreError("One of the songs has no sections in its score, so it cannot be mashed up");
  const meterA = field(a.head, "M") || "4/4";
  const meterB = field(b.head, "M") || "4/4";
  if (meterA !== meterB) throw new ScoreError(`The songs are in different time signatures (${meterA} and ${meterB}), pick two songs in the same one`);
  const keyA = parseKey(field(a.head, "K"));
  const keyB = parseKey(field(b.head, "K"));
  const unitA = unitOf(a.head);
  const unitB = unitOf(b.head);
  const unit = Math.min(unitA, unitB);
  const head = unit === unitA ? a.head : a.head.map((l) => (l.startsWith("L:") ? `L:${field(b.head, "L")}` : l));
  const fit = (lines: string[], from: number, song: number) => {
    const scaled = scaleLengths(lines, Math.round(from / unit));
    return song === 1 && keyA && keyB ? transposeLines(scaled, keyB, keyShift(keyB, keyA), keyA.fifths) : scaled;
  };
  const picked = pickSections(a.sections, b.sections);
  if (!picked.some((p) => p.song === 1)) throw new ScoreError("The first song has no sung sections to trade, put the song with vocals first");
  const words = sources.map((s) => (s.instrumental || !s.lyrics.trim() ? null : sectionLyrics(s.abc, s.lyrics)));
  const cut = picked.map((p) => {
    if (p.song === 0) return { lines: p.section.lines, share: 1 };
    const lines = trimBars(p.section.lines, sectionBars(p.slot.lines));
    return { lines, share: sectionBars(lines) / Math.max(1, sectionBars(p.section.lines)) };
  });
  const sections = picked.map((p, i) => ({ label: p.section.label, lines: fit(cut[i]!.lines, p.song === 0 ? unitA : unitB, p.song) }));
  const lyrics: SectionLyrics[] = picked.map((p, i) => {
    const all = words[p.song]?.[p.index]?.lines ?? [];
    return { label: sectionLabel(p.section.label), lines: all.slice(0, Math.ceil(all.length * cut[i]!.share)) };
  });
  const abc = emit(head, sections);
  const sung = lyrics.some((s) => s.lines.length > 0);
  return { abc: bpm ? setTempo(abc, bpm) : abc, lyrics: sung ? joinSections(lyrics) : "[Instrumental]", order: picked.map((p) => `${p.song === 0 ? "A" : "B"} ${sectionLabel(p.section.label)}`) };
}

export function scoreOpening(abc: string, keep: number) {
  const score = parseScore(abc);
  if (!score) throw new ScoreError("The score has no sections to keep an opening from");
  const sections = score.sections.filter((s) => !dropped(s.label));
  if (sections.length <= keep) throw new ScoreError(`The score only has ${sections.length} sections, keep fewer than that so YuE2 has something to write`);
  return { abc: `${emit(score.head, sections.slice(0, keep))}\n`, kept: sections.slice(0, keep).map((s) => sectionLabel(s.label)) };
}

export function keepOpening(opening: string, written: string, keep: number) {
  const fixed = parseScore(opening);
  const fresh = parseScore(written);
  if (!fixed || !fresh) throw new ScoreError("The written score has no sections");
  const rest = fresh.sections.filter((s) => !dropped(s.label)).slice(keep);
  if (rest.length === 0) throw new ScoreError("The written score stops where the kept opening ends");
  if ((field(fixed.head, "M") || "4/4") !== (field(fresh.head, "M") || "4/4")) throw new ScoreError("The written score changed the time signature of the opening");
  const unitFixed = unitOf(fixed.head);
  const unitFresh = unitOf(fresh.head);
  const unit = Math.min(unitFixed, unitFresh);
  const head = unit === unitFixed ? fixed.head : fixed.head.map((l) => (l.startsWith("L:") ? `L:${field(fresh.head, "L")}` : l));
  const keyFixed = parseKey(field(fixed.head, "K"));
  const keyFresh = parseKey(field(fresh.head, "K"));
  const move = (lines: string[]) => (keyFixed && keyFresh && keyFixed.fifths !== keyFresh.fifths ? transposeLines(lines, keyFresh, keyShift(keyFresh, keyFixed), keyFixed.fifths) : lines);
  const kept = fixed.sections.slice(0, keep).map((s) => ({ ...s, lines: scaleLengths(s.lines, Math.round(unitFixed / unit)) }));
  const after = rest.map((s) => ({ ...s, lines: move(scaleLengths(s.lines, Math.round(unitFresh / unit))) }));
  return emit(head, [...kept, ...after]);
}

export type ArrangeSource = { abc: string; lyrics: string };
export type ArrangePart = { from: string; label: string; bars: number; chords: string[]; ins: string; vocal?: string };
export type Drift = { id: string; kept: number };

function pitches(bars: string[], key: Key | null) {
  const sig = signature(key?.fifths ?? 0);
  const out: number[] = [];
  for (const bar of bars) {
    const state = new Map<string, number>();
    walk(bar.replace(/"[^"]*"/g, ""), {
      note: (acc, letter, marks) => {
        if (letter === "z" || letter === "x") return letter;
        const l = letter.toUpperCase();
        const octave = (letter === l ? 4 : 5) - (marks.match(/,/g)?.length ?? 0) + (marks.match(/'/g)?.length ?? 0);
        if (acc !== undefined) state.set(`${l}${octave}`, accIn[acc]!);
        out.push((octave + 1) * 12 + base[l]! + (state.get(`${l}${octave}`) ?? sig[l]!));
        return letter;
      },
    });
  }
  return out;
}

function keptShare(source: number[], edited: number[]) {
  if (source.length === 0) return 1;
  const row = new Array<number>(edited.length + 1).fill(0);
  for (const a of source) {
    let diag = 0;
    for (let j = 1; j <= edited.length; j++) {
      const up = row[j]!;
      row[j] = a === edited[j - 1] ? diag + 1 : Math.max(row[j]!, row[j - 1]!);
      diag = up;
    }
  }
  return row[edited.length]! / Math.max(source.length, edited.length);
}
export type ArrangePlan = { key: string; tempo: number; sections: ArrangePart[] };
export type SourcePart = { id: string; label: string; bars: number; sung: boolean; words: string[] };

type Loaded = { score: Score; key: Key | null; unit: number; parts: { id: string; full: number; section: Section }[]; lyrics: SectionLyrics[] };

const songLetter = (i: number) => String.fromCharCode(65 + i);
const chordName = /^[A-G][#b]?[A-Za-z0-9+#°ø()/]*$/;

function loadSource(src: ArrangeSource, i: number): Loaded {
  const score = parseScore(src.abc);
  if (!score) throw new ScoreError(`Song ${songLetter(i)} has no sections in its score`);
  const parts = score.sections.map((section, full) => ({ section, full })).filter((s) => !dropped(s.section.label)).map((s, n) => ({ id: `${songLetter(i)}${n + 1}`, ...s }));
  return { score, key: parseKey(field(score.head, "K")), unit: unitOf(score.head), parts, lyrics: sectionLyrics(src.abc, src.lyrics) };
}

function voiceLines(section: Section) {
  const out: Record<string, string[]> = {};
  let voice = "";
  for (const line of section.lines) {
    if (line.startsWith("V:")) voice = voiceOf(line);
    else if (isMusic(line) && voice) (out[voice] ??= []).push(line);
  }
  return out;
}

function splitBars(line: string, target: number) {
  return line
    .replace(/Z(\d*)/g, (_, n: string) => Array.from({ length: Number(n || 1) }, () => `z${lengthText(target)}`).join("|"))
    .split(/\|+[\]:]?|:\|+/)
    .map((bar) => bar.trim())
    .filter(Boolean);
}

function chordBar(bar: string, chords: string[], target: number) {
  const plain = bar.replace(/"[^"]*"/g, "");
  if (chords.length === 0) return plain;
  const pieces = barPieces(plain);
  if (!pieces) return `"${chords[0]}"${plain}`;
  let pos = 0;
  let next = 0;
  let out = "";
  for (const p of pieces) {
    if (p.note) {
      while (next < chords.length && pos >= (next * target) / chords.length - 1e-6) out += `"${chords[next++]}"`;
      pos += p.units;
    }
    out += p.text;
  }
  return out;
}

function fitBars(bars: string[], count: number, target: number) {
  const fixed = bars.slice(0, count).map((bar) => fixBar(bar, target).trim());
  while (fixed.length < count) fixed.push(`z${lengthText(target)}`);
  return fixed;
}

export function sourceParts(sources: ArrangeSource[]): { abc: string; parts: SourcePart[] }[] {
  return sources.map((src, i) => {
    const loaded = loadSource(src, i);
    const target = barUnits(loaded.score.head);
    const ids = new Map(loaded.parts.map((p) => [p.full, p.id]));
    const marked = emit(
      loaded.score.head,
      loaded.score.sections.map((s, full) => ({ ...s, label: ids.has(full) ? `[${ids.get(full)}] ${s.label}` : s.label })),
    );
    const parts = loaded.parts.map((p) => ({ id: p.id, label: sectionLabel(p.section.label), bars: splitBars((voiceLines(p.section).Vocal ?? []).join("|"), target).length, sung: vocalSection(p.section), words: loaded.lyrics[p.full]?.lines ?? [] }));
    return { abc: marked, parts };
  });
}

function barUnits(head: string[]) {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(field(head, "M"));
  return (m ? Number(m[1]) / Number(m[2]) : 1) / unitOf(head);
}

export function arrangeScore(sources: ArrangeSource[], plan: ArrangePlan, title: string, cover: boolean, editable = false) {
  const drift: Drift[] = [];
  const loaded = sources.map(loadSource);
  const first = loaded[0];
  if (!first) throw new ScoreError("There is no source score to arrange");
  const meter = field(first.score.head, "M") || "4/4";
  if (loaded.some((l) => (field(l.score.head, "M") || "4/4") !== meter)) throw new ScoreError("The two songs are in different time signatures, so their melodies cannot share one score");
  const problems: string[] = [];
  const key = parseKey(plan.key) ?? first.key;
  const unit = Math.min(1 / 16, ...loaded.map((l) => l.unit));
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(meter);
  const target = (m ? Number(m[1]) / Number(m[2]) : 1) / unit;
  const byId = new Map(loaded.flatMap((l, song) => l.parts.map((p) => [p.id, { ...p, song, source: l }] as const)));
  const used: string[] = [];
  const sections: Section[] = [];
  const lyrics: SectionLyrics[] = [];
  for (const [n, part] of plan.sections.entries()) {
    const id = part.from.replace(/[^0-9A-Z]/gi, "").toUpperCase();
    const label = (part.label || "section").replace(/[\r\n%]/g, " ").trim().toLowerCase();
    const pick = id ? byId.get(id) : undefined;
    if (id && !pick) {
      problems.push(`Section ${n + 1} uses ${part.from}, which is not one of the source sections`);
      continue;
    }
    let vocal: string[];
    let ins: string[];
    if (pick) {
      used.push(pick.id);
      const lines = voiceLines(pick.section);
      const move = (text: string[]) => (pick.source.key && key && (pick.source.key.fifths !== key.fifths || pick.source.key.tonic !== key.tonic) ? transposeLines(text, pick.source.key, keyShift(pick.source.key, key), key.fifths) : text);
      const scale = (text: string[]) => scaleLengths(text, Math.round(pick.source.unit / unit));
      vocal = splitBars(move(scale(lines.Vocal ?? [])).join("|"), target);
      ins = splitBars(move(scale(lines.Ins ?? [])).join("|"), target);
      const edit = (part.vocal ?? "").replace(/^V:.*$/gm, "").replace(/"[^"]*"/g, "").replace(/\n+/g, "|").trim();
      const edited = edit && editable ? splitBars(scaleLengths([edit], Math.round(1 / 16 / unit))[0] ?? "", target).map((bar) => fixBar(bar, target).trim()) : [];
      if (edited.length > 0) {
        const pc = (notes: number[]) => notes.map((n) => ((n % 12) + 12) % 12);
        drift.push({ id: pick.id, kept: keptShare(pc(pitches(vocal, key)), pc(pitches(edited, key))) });
        vocal = edited;
      }
      const words = pick.source.lyrics[pick.full];
      lyrics.push({ label: sectionLabel(label), lines: words?.lines ?? [] });
    } else {
      const bars = Math.max(1, Math.min(32, Math.round(part.bars) || 4));
      vocal = Array.from({ length: bars }, () => `z${lengthText(target)}`);
      ins = [];
      lyrics.push({ label: sectionLabel(label), lines: [] });
    }
    const insText = part.ins.replace(/^V:.*$/gm, "").replace(/"[^"]*"/g, "").replace(/\n+/g, "|").trim();
    const written = insText ? splitBars(scaleLengths([insText], Math.round(1 / 16 / unit))[0] ?? "", target) : [];
    const insBars = written.length > 0 ? fitBars(written, vocal.length, target) : fitBars(ins, vocal.length, target);
    const chords = part.chords.map((c) => c.replace(/"/g, "").trim().split(/\s+/).filter((x) => chordName.test(x)));
    const vocalBars = vocal.map((bar, i) => chordBar(bar, chords[i] ?? [], target));
    sections.push({ label, lines: ["V: Vocal", `${vocalBars.join("|")}|`, "V: Ins", `${insBars.join("|")}|`] });
  }
  const sung = loaded.flatMap((l) => l.parts).map((p) => p.id);
  if (cover && used.join(",") !== sung.join(",")) problems.push(`A cover has to use every source section exactly once and in order (${sung.join(", ")}), new instrumental sections can go anywhere`);
  if (!cover && loaded.length > 1 && !loaded.every((_, i) => used.some((u) => u.startsWith(songLetter(i))))) problems.push("A mashup has to use sections from both songs");
  if (sections.length === 0) problems.push("The arrangement has no sections");
  const keyText = key ? `${key.tonic}${key.minor ? "m" : ""}` : field(first.score.head, "K");
  const head = ["X:1", `T:${title}`, `M:${meter}`, `L:1/${Math.round(1 / unit)}`, `Q:1/4=${Math.round(plan.tempo)}`, 'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"', 'V: Ins clef=treble name="Ins Melody" snm="Inst."', `K:${keyText}`];
  return { abc: emit(head, sections), lyrics: lyrics.some((s) => s.lines.length > 0) ? joinSections(lyrics) : "", problems, drift };
}
