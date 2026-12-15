export type AbcIssue = { line: number; message: string };
export type AbcCheck = { issues: AbcIssue[]; measures: number; voices: string[]; sections: string[] };

const tupletSpan: Record<number, number> = { 2: 3, 3: 2, 4: 3, 5: 2, 6: 2, 7: 2, 8: 3, 9: 2 };

function fraction(text: string) {
  const m = /^(\d+)\/(\d+)$/.exec(text.trim());
  return m ? Number(m[1]) / Number(m[2]) : text.trim() === "C" ? 1 : text.trim() === "C|" ? 1 : 0;
}

function lengthOf(num: string, slashes: string) {
  let value = num ? Number(num) : 1;
  if (slashes) {
    const m = /^\/(\d*)$/.exec(slashes);
    if (m) value /= m[1] ? Number(m[1]) : 2;
    else value /= 2 ** slashes.length;
  }
  return value;
}

type Bar = { units: number; rests: number };

function readBars(body: string): Bar[] {
  const bars: Bar[] = [];
  let units = 0;
  let tuplet = 0;
  let factor = 1;
  let broken = 0;
  let last = 0;
  const text = body.replace(/"[^"]*"/g, "").replace(/\[[A-Za-z]:[^\]]*\]/g, "").replace(/![^!]*!/g, "");
  const token = /(Z(\d*))|(\((\d))|(\[([^\]]*)\](\d*)(\/\d*|\/+)?)|([\^_=]*[A-Ga-gzx][,']*)(\d*)(\/\d*|\/+)?|(\|+[\]:]?|:\|+|\]|\|)|([<>]+)/g;
  let m: RegExpExecArray | null;
  const push = (value: number) => {
    let v = value;
    if (broken) {
      v *= broken;
      broken = 0;
    }
    if (tuplet > 0) {
      v *= factor;
      tuplet--;
    }
    units += v;
    last = v;
  };
  while ((m = token.exec(text))) {
    if (m[1]) {
      if (units > 0) bars.push({ units, rests: 0 });
      units = 0;
      bars.push({ units: -1, rests: m[2] ? Number(m[2]) : 1 });
    } else if (m[3]) {
      const p = Number(m[4]);
      tuplet = p;
      factor = (tupletSpan[p] ?? 2) / p;
    } else if (m[5]) {
      const inner = /[A-Ga-gz][,']*(\d*)(\/\d*|\/+)?/.exec(m[6] ?? "");
      const base = inner ? lengthOf(inner[1] ?? "", inner[2] ?? "") : 1;
      push(base * lengthOf(m[7] ?? "", m[8] ?? ""));
    } else if (m[9]) push(lengthOf(m[10] ?? "", m[11] ?? ""));
    else if (m[12]) {
      if (units > 0) bars.push({ units, rests: 0 });
      units = 0;
    } else if (m[13]) {
      const dot = 1 - 0.5 ** m[13].length;
      units += m[13][0] === ">" ? last * dot : -last * dot;
      broken = m[13][0] === ">" ? 1 - dot : 1 + dot;
    }
  }
  if (units > 0) bars.push({ units, rests: 0 });
  return bars;
}

function barCount(bars: Bar[]) {
  return bars.reduce((n, b) => n + (b.units < 0 ? b.rests : 1), 0);
}

export function checkAbc(abc: string): AbcCheck {
  const issues: AbcIssue[] = [];
  const lines = abc.replace(/\r\n?/g, "\n").split("\n");
  const add = (line: number, message: string) => {
    if (issues.length < 24) issues.push({ line, message });
  };
  let meter = 0;
  let unit = 0;
  let key = false;
  const declared: string[] = [];
  const sections: string[] = [];
  let voice = "";
  let section = "";
  let measures = 0;
  const counts = new Map<string, number>();
  const flushBlock = (line: number) => {
    if (counts.size < 2) {
      counts.clear();
      return;
    }
    const values = [...counts.entries()];
    const first = values[0];
    if (first && values.some(([, n]) => n !== first[1])) add(line, `${section ? `In the ${section}, the` : "The"} parts have different bar counts (${values.map(([v, n]) => `${v} ${n}`).join(", ")})`);
    counts.clear();
  };
  lines.forEach((raw, index) => {
    const line = raw.trim();
    const no = index + 1;
    if (!line) return;
    if (line.startsWith("%")) {
      const name = line.replace(/^%+\s*/, "");
      if (name) {
        flushBlock(no);
        section = name;
        sections.push(name);
      }
      return;
    }
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (field) {
      const [, f, value = ""] = field;
      if (f === "M") meter = fraction(value);
      else if (f === "L") unit = fraction(value);
      else if (f === "K") key = true;
      else if (f === "V") {
        const name = value.split(/\s+/)[0] ?? "";
        if (!key && name && !declared.includes(name)) declared.push(name);
        else if (key) {
          if (counts.has(name)) flushBlock(no);
          voice = name;
        }
      }
      return;
    }
    if (!key) return add(no, "Music starts before the K: key line");
    if (!meter || !unit) return;
    const bars = readBars(line);
    const target = meter / unit;
    bars.forEach((bar, i) => {
      if (bar.units >= 0 && Math.abs(bar.units - target) > 1e-6) add(no, `Bar ${i + 1} of this ${voice || "line"} line is ${round(bar.units)} ${unitName(unit)} long, it should be ${round(target)}`);
    });
    const n = barCount(bars);
    counts.set(voice, (counts.get(voice) ?? 0) + n);
    if (voice === (declared[0] ?? voice)) measures += n;
  });
  flushBlock(lines.length);
  if (!meter) add(1, "The score is missing its M: meter line");
  if (!unit) add(1, "The score is missing its L: note length line");
  if (!key) add(1, "The score is missing its K: key line");
  if (!declared.includes("Vocal")) add(1, "YuE2 expects a V: Vocal part");
  if (!declared.includes("Ins")) add(1, "YuE2 expects a V: Ins part");
  return { issues, measures, voices: declared, sections };
}

type MusicLine = { voice: string; short: boolean; bars: number; first: number; drop: boolean };

export function evenBars(abc: string): { abc: string; dropped: number[] } {
  const lines = abc.replace(/\r\n?/g, "\n").split("\n");
  const music = new Map<number, MusicLine>();
  const meterFor = new Map<number, number>();
  const meterValue = new Map<number, number>();
  const byVoice = new Map<string, number[]>();
  let main = 0;
  let unit = 0;
  let key = false;
  let voice = "";
  let firstVoice = "";
  let bar = 0;
  const meters = new Map<string, number>();
  const pendingMeter = new Map<string, number>();
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (!key) {
      if (field?.[1] === "M") main = fraction(field[2] ?? "");
      else if (field?.[1] === "L") unit = fraction(field[2] ?? "");
      else if (field?.[1] === "K") key = true;
      else if (field?.[1] === "V" && !firstVoice) firstVoice = (field[2] ?? "").split(/\s+/)[0] ?? "";
      return;
    }
    if (field) {
      if (field[1] === "V") voice = (field[2] ?? "").split(/\s+/)[0] ?? "";
      else if (field[1] === "M") {
        const m = fraction(field[2] ?? "");
        meters.set(voice, m);
        meterValue.set(i, m);
        pendingMeter.set(voice, i);
      }
      return;
    }
    if (!line || line.startsWith("%")) return;
    const bars = barCount(readBars(line));
    const meter = meters.get(voice) ?? main;
    music.set(i, { voice, short: !!main && meter > 0 && meter < main - 1e-9, bars, first: voice === firstVoice ? bar : -1, drop: false });
    if (voice === firstVoice) bar += bars;
    const m = pendingMeter.get(voice);
    if (m !== undefined) {
      meterFor.set(m, i);
      pendingMeter.delete(voice);
    }
    byVoice.set(voice, [...(byVoice.get(voice) ?? []), i]);
  });
  if (!main || !unit) return { abc, dropped: [] };
  for (const list of byVoice.values()) {
    let run: number[] = [];
    const close = () => {
      if (run.length && run.reduce((n, i) => n + music.get(i)!.bars, 0) <= 1) for (const i of run) music.get(i)!.drop = true;
      run = [];
    };
    for (const i of list) {
      if (music.get(i)!.short) run.push(i);
      else close();
    }
    close();
  }
  const dropped: number[] = [];
  for (const m of music.values()) if (m.drop && m.first >= 0) for (let k = 0; k < m.bars; k++) dropped.push(m.first + k);
  if (![...music.values()].some((m) => m.drop)) return { abc, dropped: [] };
  const out: string[] = [];
  const shown = new Map<string, number>();
  let head = true;
  voice = "";
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (head) {
      out.push(raw);
      if (field?.[1] === "K") head = false;
      return;
    }
    if (field?.[1] === "V") {
      voice = (field[2] ?? "").split(/\s+/)[0] ?? "";
      let kept = false;
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j]!.trim();
        if (/^V:/.test(next) || next.startsWith("%")) break;
        const m = music.get(j);
        if (m && !m.drop) kept = true;
      }
      if (kept) out.push(raw);
      return;
    }
    if (field?.[1] === "M") {
      const target = meterFor.get(i);
      if (target !== undefined && music.get(target)?.drop) return;
      const value = meterValue.get(i) ?? 0;
      if (value === (shown.get(voice) ?? main)) return;
      shown.set(voice, value);
      out.push(raw);
      return;
    }
    if (music.get(i)?.drop) return;
    out.push(raw);
  });
  return { abc: out.join("\n"), dropped };
}

export function abcSeconds(abc: string): number | null {
  const meter = /^M:\s*(\d+)\s*\/\s*(\d+)/m.exec(abc);
  const tempo = /^Q:\s*(?:(\d+)\s*\/\s*(\d+)\s*=\s*)?(\d+)/m.exec(abc);
  const length = /^L:\s*(\d+)\s*\/\s*(\d+)/m.exec(abc);
  if (!meter || !tempo) return null;
  const bar = Number(meter[1]) / Number(meter[2]);
  const beat = tempo[1] && tempo[2] ? Number(tempo[1]) / Number(tempo[2]) : length ? Number(length[1]) / Number(length[2]) : 0.25;
  const bpm = Number(tempo[3]);
  const { measures } = checkAbc(abc);
  if (!bar || !beat || !bpm || !measures) return null;
  return (measures * bar * 60) / (beat * bpm);
}

function restLength(units: number) {
  if (Number.isInteger(units)) return units === 1 ? "z" : `z${units}`;
  for (const d of [2, 4, 8, 16]) if (Number.isInteger(units * d)) return `z${units * d}/${d}`;
  return `z${Math.max(1, Math.round(units))}`;
}

function silenceBar(bar: string): { text: string; units: number } | null {
  if (/[([<>]/.test(bar.replace(/"[^"]*"/g, ""))) return null;
  const token = /("[^"]*")|(?:[\^_=]*[A-Ga-g][,']*|[zx])(\d*)(\/\d*|\/+)?/g;
  let text = "";
  let pending = 0;
  let units = 0;
  let m: RegExpExecArray | null;
  while ((m = token.exec(bar))) {
    if (m[1]) {
      if (pending > 0) text += restLength(pending);
      pending = 0;
      text += m[1];
      continue;
    }
    const length = lengthOf(m[2] ?? "", m[3] ?? "");
    pending += length;
    units += length;
  }
  if (pending > 0) text += restLength(pending);
  return { text, units };
}

export function melodyOnlyScore(abc: string): string {
  const lines = abc.replace(/\r/g, "").split("\n");
  const key = lines.findIndex((l) => /^K:/.test(l));
  if (key < 0) return abc;
  return lines.map((l, i) => (i <= key || /^[A-Za-z]:/.test(l) || l.startsWith("%") ? l : l.replace(/"[^"]*"/g, ""))).join("\n");
}

export function scoreOpening(abc: string): string {
  const lines = abc.replace(/\r/g, "").trim().split("\n");
  const key = lines.findIndex((l) => /^K:/.test(l));
  if (key < 0) return "";
  const body = lines.slice(key + 1);
  const sections = body.flatMap((l, i) => (/^%\s*\S/.test(l) ? [i] : []));
  const voices = body.flatMap((l, i) => (/^V:/.test(l) ? [i] : []));
  const end = sections.length >= 2 ? sections[1] : voices.length >= 3 ? voices[2] : -1;
  if (end === undefined || end < 0) return "";
  return [...lines.slice(0, key + 1), ...body.slice(0, end)].join("\n").trimEnd();
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_RE = /("[^"]*"|\[[A-Za-z]:[^\]]*\]|![^!]*!)|(\^\^|\^|__|_|=)?([A-Ga-g])([,']*)/g;

function vocalLines(lines: string[]): number[] {
  const out: number[] = [];
  let voice = "";
  lines.forEach((l, i) => {
    const v = /^V:\s*(\S+)/.exec(l);
    if (v) voice = v[1] ?? "";
    else if (voice === "Vocal" && !/^[A-Za-z]:/.test(l) && !l.startsWith("%")) out.push(i);
  });
  return out;
}

export function flashVocalRegister(abc: string): { abc: string; octaves: number } {
  const lines = abc.replace(/\r/g, "").split("\n");
  const sung = vocalLines(lines);
  const pitches: number[] = [];
  for (const i of sung) {
    for (const m of (lines[i] ?? "").matchAll(NOTE_RE)) {
      if (m[1] || !m[3]) continue;
      const marks = m[4] ?? "";
      const acc = { "^": 1, "^^": 2, _: -1, __: -2 }[m[2] ?? ""] ?? 0;
      pitches.push(60 + (STEP[m[3].toUpperCase()] ?? 0) + (m[3] === m[3].toLowerCase() ? 12 : 0) + 12 * ((marks.match(/'/g)?.length ?? 0) - (marks.match(/,/g)?.length ?? 0)) + acc);
    }
  }
  if (pitches.length < 8) return { abc, octaves: 0 };
  pitches.sort((a, b) => a - b);
  const median = pitches[Math.floor(pitches.length / 2)] ?? 67;
  const octaves = Math.max(0, Math.round((67 - median) / 12));
  return { abc: octaves ? raiseVocal(abc, octaves) : abc, octaves };
}

export function raiseVocal(abc: string, octaves = 1): string {
  const lines = abc.replace(/\r/g, "").split("\n");
  const up = (line: string) =>
    line.replace(NOTE_RE, (all, skip: string | undefined, acc: string | undefined, letter: string, marks: string) => {
      if (skip) return all;
      if (marks.includes(",")) return `${acc ?? ""}${letter}${marks.slice(1)}`;
      if (letter === letter.toUpperCase()) return `${acc ?? ""}${letter.toLowerCase()}${marks}`;
      return `${acc ?? ""}${letter}${marks}'`;
    });
  for (const i of vocalLines(lines)) for (let n = 0; n < octaves; n++) lines[i] = up(lines[i] ?? "");
  return lines.join("\n");
}

export function instrumentalScore(abc: string): string {
  const lines = abc.split("\n");
  const body = (i: number, voice: string) => lines[i]?.trim() === `V: ${voice}` && lines[i + 1] !== undefined && !/^[A-Za-z]:/.test(lines[i + 1] ?? "");
  for (let i = 0; i < lines.length; i++) {
    if (!body(i, "Vocal")) continue;
    const spread = (line: string) => {
      const bars: (string | null)[] = [];
      for (const bar of line.split("|").filter((b) => b.trim())) {
        const rest = /^\s*Z(\d*)\s*$/.exec(bar);
        if (rest) for (let n = 0; n < (rest[1] ? Number(rest[1]) : 1); n++) bars.push(null);
        else bars.push(bar);
      }
      return bars;
    };
    const sung = spread(lines[i + 1] ?? "");
    const quiet = sung.map((bar) => (bar === null ? { text: "Z", units: 0 } : silenceBar(bar)));
    if (quiet.some((b) => !b)) continue;
    lines[i + 1] = `${quiet.map((b) => b?.text ?? "Z").join("|")}|`;
    if (!body(i + 2, "Ins")) continue;
    const played = spread(lines[i + 3] ?? "");
    if (played.length !== sung.length) continue;
    const lead = sung.map((bar, n) => {
      const notes = (bar ?? "").replace(/"[^"]*"/g, "");
      if (/[A-Ga-g]/.test(notes)) return notes;
      const units = quiet[n]?.units ?? 0;
      return played[n] ?? (units > 0 ? restLength(units) : "Z");
    });
    lines[i + 3] = `${lead.join("|")}|`;
  }
  return lines.join("\n");
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

function unitName(unit: number) {
  const d = Math.round(1 / unit);
  return d === 16 ? "sixteenths" : d === 8 ? "eighths" : d === 4 ? "quarters" : `1/${d} notes`;
}
