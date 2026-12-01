import { joinSections, sectionLabel, sectionLyrics, type SectionLyrics } from "./arrange";
import { accIn, barPieces, base, dropped, emit, field, fixBar, isMusic, keyShift, lengthText, parseKey, parseScore, scaleLengths, ScoreError, signature, transposeLines, unitOf, vocalSection, voiceOf, walk, type Key, type Score, type Section } from "./scores";

export type ArrangeSource = { abc: string; lyrics: string };
export type ArrangePart = { from: string; label: string; bars: number; chords: string[]; ins: string; vocal?: string };
export type ArrangePlan = { key: string; tempo: number; sections: ArrangePart[] };
export type SourcePart = { id: string; label: string; bars: number; sung: boolean; words: string[] };
export type Drift = { id: string; kept: number; reverted: boolean };

type Loaded = { score: Score; key: Key | null; unit: number; parts: { id: string; full: number; section: Section }[]; lyrics: SectionLyrics[] };

const songLetter = (i: number) => String.fromCharCode(65 + i);
const chordName = /^[A-G][#b]?[A-Za-z0-9+#°ø()/]*$/;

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

function loadSource(src: ArrangeSource, i: number): Loaded {
  const score = parseScore(src.abc);
  if (!score) throw new ScoreError(`Song ${songLetter(i)} has no sections in its score`);
  const parts = score.sections
    .map((section, full) => ({ section, full }))
    .filter((s) => !dropped(s.section.label))
    .map((s, n) => ({ id: `${songLetter(i)}${n + 1}`, ...s }));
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

function barUnits(head: string[]) {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(field(head, "M"));
  return (m ? Number(m[1]) / Number(m[2]) : 1) / unitOf(head);
}

const cleanPart = (text: string) => text.replace(/^V:.*$/gm, "").replace(/"[^"]*"/g, "").replace(/\n+/g, "|").trim();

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

export type ArrangeRules = { cover: boolean; editable: boolean; floor: number; keepChords: boolean; keepSections: boolean };

export function sourceMeta(sources: ArrangeSource[]) {
  const score = sources[0] ? parseScore(sources[0].abc) : null;
  const head = score?.head ?? [];
  const tempo = /^(?:\d+\s*\/\s*\d+\s*=\s*)?(\d+)/.exec(field(head, "Q"));
  return { key: field(head, "K"), tempo: tempo ? Number(tempo[1]) : 120 };
}

export function keyDistance(from: string, to: string) {
  const a = parseKey(from);
  const b = parseKey(to);
  if (!a || !b) return 0;
  return a.minor !== b.minor ? 12 : Math.abs(keyShift(a, b));
}

export function arrangeScore(sources: ArrangeSource[], plan: ArrangePlan, title: string, rules: ArrangeRules) {
  const { cover, editable, floor, keepChords, keepSections } = rules;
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
    if (!id && keepSections) continue;
    if (id && !pick) {
      problems.push(`Section ${n + 1} uses ${part.from}, which is not one of the source sections`);
      continue;
    }
    let vocal: string[];
    let ins: string[];
    let original = false;
    if (pick) {
      used.push(pick.id);
      const lines = voiceLines(pick.section);
      const move = (text: string[]) => (pick.source.key && key && (pick.source.key.fifths !== key.fifths || pick.source.key.tonic !== key.tonic) ? transposeLines(text, pick.source.key, keyShift(pick.source.key, key), key.fifths) : text);
      const scale = (text: string[]) => scaleLengths(text, Math.round(pick.source.unit / unit));
      vocal = splitBars(move(scale(lines.Vocal ?? [])).join("|"), target);
      ins = splitBars(move(scale(lines.Ins ?? [])).join("|"), target);
      original = true;
      const edit = cleanPart(part.vocal ?? "");
      const edited = edit && editable ? splitBars(scaleLengths([edit], Math.round(1 / 16 / unit))[0] ?? "", target).map((bar) => fixBar(bar, target).trim()) : [];
      if (edited.length > 0) {
        const pc = (notes: number[]) => notes.map((x) => ((x % 12) + 12) % 12);
        const kept = keptShare(pc(pitches(vocal, key)), pc(pitches(edited, key)));
        const reverted = kept < floor;
        drift.push({ id: pick.id, kept, reverted });
        if (!reverted) {
          vocal = edited;
          original = false;
        }
      }
      lyrics.push({ label: sectionLabel(label), lines: pick.source.lyrics[pick.full]?.lines ?? [] });
    } else {
      const bars = Math.max(1, Math.min(32, Math.round(part.bars) || 4));
      vocal = Array.from({ length: bars }, () => `z${lengthText(target)}`);
      ins = [];
      lyrics.push({ label: sectionLabel(label), lines: [] });
    }
    const insText = cleanPart(part.ins);
    const written = insText ? splitBars(scaleLengths([insText], Math.round(1 / 16 / unit))[0] ?? "", target) : [];
    const insBars = fitBars(written.length > 0 ? written : ins, vocal.length, target);
    const chords = part.chords.map((c) => c.replace(/"/g, "").trim().split(/\s+/).filter((x) => chordName.test(x)));
    const vocalBars = keepChords && original && vocal.some((bar) => bar.includes('"')) ? vocal : vocal.map((bar, i) => chordBar(bar, chords[i] ?? [], target));
    sections.push({ label, lines: ["V: Vocal", `${vocalBars.join("|")}|`, "V: Ins", `${insBars.join("|")}|`] });
  }
  const all = loaded.flatMap((l) => l.parts).map((p) => p.id);
  if (cover && used.join(",") !== all.join(",")) problems.push(`A cover has to use every source section exactly once and in order (${all.join(", ")}), new instrumental sections can go anywhere`);
  if (!cover && loaded.length > 1 && !loaded.every((_, i) => used.some((u) => u.startsWith(songLetter(i))))) problems.push("A mashup has to use sections from both songs");
  if (sections.length === 0) problems.push("The arrangement has no sections");
  const keyText = key ? `${key.tonic}${key.minor ? "m" : ""}` : field(first.score.head, "K");
  const head = ["X:1", `T:${title}`, `M:${meter}`, `L:1/${Math.round(1 / unit)}`, `Q:1/4=${Math.round(plan.tempo)}`, 'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"', 'V: Ins clef=treble name="Ins Melody" snm="Inst."', `K:${keyText}`];
  return { abc: emit(head, sections), lyrics: lyrics.some((s) => s.lines.length > 0) ? joinSections(lyrics) : "", problems, drift };
}
