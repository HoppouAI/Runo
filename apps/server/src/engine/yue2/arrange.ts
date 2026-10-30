import { bpmLimits } from "@runo/shared";

type Bar = [meter: string, text: string];
type Section = { label: string; Vocal: Bar[]; Ins: Bar[] };
type Key = { tonic: string; minor: boolean; fifths: number };

const letters = "CDEFGAB";
const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const majorKeys: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
const minorKeys: Record<string, number> = { A: 0, E: 1, B: 2, "F#": 3, "C#": 4, "G#": 5, "D#": 6, "A#": 7, D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6, Ab: -7 };
const accIn: Record<string, number> = { "^^": 2, "^": 1, "=": 0, _: -1, __: -2 };
const accOut: Record<number, string> = { 2: "^^", 1: "^", 0: "=", [-1]: "_", [-2]: "__" };
const sharpNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flatNames = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const vocalKinds = ["verse", "chorus", "pre-chorus", "prechorus", "bridge", "hook", "refrain"];
const repeatKinds = ["chorus", "hook", "refrain"];
const labelNames: Record<string, string> = { intro: "Intro", verse: "Verse", chorus: "Chorus", bridge: "Bridge", interlude: "Interlude", outro: "Outro", "pre-chorus": "Pre-Chorus" };

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const roundEven = (x: number) => (Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : Math.round(x));
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
const pitchClass = (name: string) => mod12(base[name[0]!]! + (name.endsWith("#") ? 1 : name.endsWith("b") ? -1 : 0));

function split(abc: string) {
  const lines = abc.split(/\r?\n/);
  const first = lines.findIndex((l) => l.startsWith("% "));
  if (first < 0) return null;
  return { head: lines.slice(0, first), body: lines.slice(first) };
}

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

function lyricSections(lyrics: string) {
  const out: string[][] = [];
  let cur: string[] | null = null;
  for (const line of lyrics.split(/\r?\n/)) {
    const s = line.trim();
    if (s.startsWith("[") && s.endsWith("]")) out.push((cur = [s]));
    else if (s && cur) cur.push(s);
  }
  return out;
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

function parseKey(value: string): Key | null {
  const m = /^\s*([A-Ga-g])([#b]?)\s*(m(?:in(?:or)?)?)?(?![a-z])/.exec(value);
  if (!m) return null;
  const tonic = m[1]!.toUpperCase() + m[2];
  const minor = !!m[3];
  const fifths = (minor ? minorKeys : majorKeys)[tonic];
  return fifths === undefined ? null : { tonic, minor, fifths };
}

const keyOf = (abc: string) => {
  const line = /^K:(.*)$/m.exec(abc);
  return line ? parseKey(line[1]!) : null;
};

function signature(fifths: number) {
  const sig: Record<string, number> = Object.fromEntries([...letters].map((l) => [l, 0]));
  for (const l of "FCGDAEB".slice(0, Math.max(0, fifths))) sig[l] = 1;
  for (const l of "BEADGCF".slice(0, Math.max(0, -fifths))) sig[l] = -1;
  return sig;
}

export function transpose(abc: string, semis: number) {
  const key = keyOf(abc);
  if (semis === 0 || !key) return abc;
  const table = key.minor ? minorKeys : majorKeys;
  const pc = mod12(pitchClass(key.tonic) + semis);
  const options = Object.keys(table).filter((k) => pitchClass(k) === pc);
  if (options.length === 0) return abc;
  const newTonic = options.reduce((best, k) => (Math.abs(table[k]!) < Math.abs(table[best]!) ? k : best));
  const newFifths = table[newTonic]!;
  const oldSig = signature(key.fifths);
  const newSig = signature(newFifths);
  const names = newFifths >= 0 ? sharpNames : flatNames;

  const spell = (midi: number, state: Map<string, number>) => {
    const p = mod12(midi);
    const cands: [string, number][] = [];
    for (const l of letters) for (const a of [-1, 0, 1]) if (mod12(base[l]! + a) === p) cands.push([l, a]);
    const diatonic = cands.find(([l, a]) => newSig[l] === a);
    const pref = newFifths >= 0 ? 1 : -1;
    const [l, a] = diatonic ?? cands.find(([, a]) => a === 0) ?? cands.find(([, a]) => a === pref) ?? cands[0]!;
    const octave = Math.floor((midi - a - base[l]!) / 12) - 1;
    let text = (octave <= 4 ? l : l.toLowerCase()) + (octave < 4 ? ",".repeat(4 - octave) : octave > 5 ? "'".repeat(octave - 5) : "");
    const slot = `${l}${octave}`;
    if ((state.get(slot) ?? newSig[l]) !== a) {
      state.set(slot, a);
      text = accOut[a] + text;
    }
    return text;
  };

  const moveRoot = (root: string) => names[mod12(pitchClass(root) + semis)]!;
  const moveChord = (text: string) => {
    const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(text);
    return m ? moveRoot(m[1]!) + m[2] + (m[3] ? `/${moveRoot(m[3])}` : "") : text;
  };

  const note = /(\^\^|\^|__|_|=)?([A-Ga-g])([,']*)/y;
  const musicLine = (line: string) => {
    const out: string[] = [];
    const src = new Map<string, number>();
    const dst = new Map<string, number>();
    let i = 0;
    while (i < line.length) {
      const ch = line[i]!;
      const close = ch === '"' || ch === "!" ? line.indexOf(ch, i + 1) : -1;
      if (close > 0) {
        const j = close;
        const inner = line.slice(i + 1, j);
        out.push(ch + (ch === '"' ? moveChord(inner) : inner) + ch);
        i = j + 1;
        continue;
      }
      if (ch === "[" && /^\[[A-Za-z]:/.test(line.slice(i, i + 3))) {
        const j = line.indexOf("]", i);
        out.push(line.slice(i, j < 0 ? undefined : j + 1));
        if (j < 0) break;
        i = j + 1;
        continue;
      }
      if (ch === "|") {
        src.clear();
        dst.clear();
        out.push(ch);
        i += 1;
        continue;
      }
      note.lastIndex = i;
      const m = note.exec(line);
      if (m) {
        const [, acc, letter, marks] = m as unknown as [string, string | undefined, string, string];
        const l = letter.toUpperCase();
        const octave = (letter === l ? 4 : 5) - (marks.match(/,/g)?.length ?? 0) + (marks.match(/'/g)?.length ?? 0);
        if (acc !== undefined) src.set(`${l}${octave}`, accIn[acc]!);
        const a = src.get(`${l}${octave}`) ?? oldSig[l]!;
        out.push(spell((octave + 1) * 12 + base[l]! + a + semis, dst));
        i = note.lastIndex;
        continue;
      }
      out.push(ch);
      i += 1;
    }
    return out.join("");
  };

  let body = false;
  return abc
    .split(/\r?\n/)
    .map((line) => {
      if (line.startsWith("K:")) {
        body = true;
        return `K:${newTonic}${key.minor ? "m" : ""}`;
      }
      if (body && line && !line.startsWith("%") && !/^[A-Za-z]:/.test(line)) return musicLine(line);
      return line;
    })
    .join("\n");
}

function kind(label: string) {
  const l = label.toLowerCase().trim();
  const vocal = vocalKinds.find((k) => l.startsWith(k));
  if (vocal) return vocal;
  const other = ["intro", "interlude", "outro", "instrumental", "solo", "break"].find((k) => l.startsWith(k));
  if (other) return other === "outro" ? "outro" : other === "intro" ? "intro" : "interlude";
  return l;
}

function expandBars(line: string, meter: string): Bar[] {
  const out: Bar[] = [];
  for (const raw of line.split("|")) {
    const seg = raw.trim();
    if (!seg) continue;
    const rest = /^Z(\d*)$/.exec(seg);
    if (rest) for (let i = 0; i < Number(rest[1] || 1); i++) out.push([meter, "Z"]);
    else out.push([meter, seg]);
  }
  return out;
}

const headerMeter = (head: string[]) => head.find((l) => l.startsWith("M:"))?.slice(2).trim() ?? "4/4";

function parseSections(abc: string) {
  const parts = split(abc);
  if (!parts) return null;
  const hdr = headerMeter(parts.head);
  const out: Section[] = [];
  const meters: Record<string, string> = { Vocal: hdr, Ins: hdr };
  let voice = "";
  for (const line of parts.body) {
    const cur = out.at(-1);
    if (line.startsWith("% ")) out.push({ label: line.slice(2).trim(), Vocal: [], Ins: [] });
    else if (line.startsWith("V:")) voice = line.slice(2).trim().split(/\s+/)[0] ?? "";
    else if (line.startsWith("M:") && voice in meters) meters[voice] = line.slice(2).trim();
    else if (cur && line.includes("|") && (voice === "Vocal" || voice === "Ins")) cur[voice].push(...expandBars(line, meters[voice]!));
  }
  for (const s of out) {
    const n = Math.min(s.Vocal.length, s.Ins.length) || Math.max(s.Vocal.length, s.Ins.length);
    const pad = (bars: Bar[]) => [...bars, ...Array.from({ length: n }, (): Bar => [bars.at(-1)?.[0] ?? hdr, "Z"])].slice(0, n);
    s.Vocal = pad(s.Vocal);
    s.Ins = pad(s.Ins);
  }
  return { head: parts.head, sections: out };
}

function emitBars(bars: Bar[]) {
  const out: string[] = [];
  let run = 0;
  for (const b of [...bars.map((x) => x[1]), null]) {
    if (b === "Z") {
      run += 1;
      continue;
    }
    if (run) out.push(run > 1 ? `Z${run}` : "Z");
    run = 0;
    if (b !== null) out.push(b);
  }
  return `${out.join("|")}|`;
}

function emitSection(label: string, vocal: Bar[], ins: Bar[], state: { meter: string }) {
  const lines = [`% ${label}`];
  let i = 0;
  while (i < vocal.length) {
    const meter = vocal[i]![0];
    let j = i;
    while (j < vocal.length && j - i < 4 && vocal[j]![0] === meter) j += 1;
    const mark = meter !== state.meter ? [`M:${meter}`] : [];
    lines.push("V: Vocal", ...mark, emitBars(vocal.slice(i, j)), "V: Ins", ...mark, emitBars(ins.slice(i, j)));
    state.meter = meter;
    i = j;
  }
  return lines.join("\n");
}

function fitLength(sec: Section, n: number, meter: string): [Bar[], Bar[]] {
  const m = sec.Vocal.length;
  if (m === 0 || n <= 0) {
    const rest = Array.from({ length: Math.max(0, n) }, (): Bar => [meter, "Z"]);
    return [rest, rest];
  }
  const idx = Array.from({ length: n }, (_, i) => i % m);
  return [idx.map((i) => sec.Vocal[i]!), idx.map((i) => sec.Ins[i]!)];
}

function keyShift(src: Key, plan: Key) {
  let target = pitchClass(plan.tonic);
  if (src.minor !== plan.minor) target = mod12(target + (plan.minor ? 3 : -3));
  const d = mod12(target - pitchClass(src.tonic));
  return d > 5 ? d - 12 : d;
}

const meterValue = (abc: string) => {
  const m = /^M:\s*(\d+)\s*\/\s*(\d+)/m.exec(abc);
  return m ? Number(m[1]) / Number(m[2]) : 1;
};

export function planCover(srcAbc: string, fitted: string, planAbc: string) {
  const src = parseSections(srcAbc);
  const plan = parseSections(planAbc);
  if (!src || !plan || src.sections.length === 0 || plan.sections.length === 0) return null;
  const blocks = lyricSections(fitted);
  const byKind = new Map<string, number[]>();
  src.sections.forEach((s, i) => byKind.set(kind(s.label), [...(byKind.get(kind(s.label)) ?? []), i]));
  const instPool = [...(byKind.get("interlude") ?? []), ...(byKind.get("outro") ?? []), ...(byKind.get("intro") ?? [])];
  const ratio = meterValue(planAbc) / meterValue(srcAbc);
  const seen = new Map<string, number>();
  const chunks: string[] = [];
  const lyrics: string[] = [];
  const state = { meter: headerMeter(src.head) };
  for (const p of plan.sections) {
    const k = kind(p.label);
    const pick = byKind.get(k) ?? [];
    const j = seen.get(k) ?? 0;
    if (vocalKinds.includes(k)) {
      if (pick.length === 0 || (j >= pick.length && !repeatKinds.includes(k))) continue;
      seen.set(k, j + 1);
      const i = pick[Math.min(j, pick.length - 1)]!;
      const s = src.sections[i]!;
      chunks.push(emitSection(s.label, s.Vocal, s.Ins, state));
      lyrics.push([`[${titleCase(p.label)}]`, ...(blocks[i]?.slice(1) ?? [])].join("\n"));
      continue;
    }
    const outroFill = k === "outro" ? (byKind.get("interlude") ?? []) : [];
    const pool = pick.length > 0 ? pick : outroFill.length > 0 ? outroFill : instPool;
    if (pool.length === 0) continue;
    seen.set(k, j + 1);
    const s = src.sections[pool[Math.min(j, pool.length - 1)]!]!;
    const [v, ins] = fitLength(s, Math.max(1, roundEven(p.Vocal.length * ratio)), state.meter);
    chunks.push(emitSection(p.label, v, ins, state));
    lyrics.push(`[${titleCase(p.label)}]`);
  }
  if (chunks.length === 0) return null;
  let abc = [...src.head, ...chunks].join("\n");
  const srcKey = keyOf(srcAbc);
  const planKey = keyOf(planAbc);
  if (srcKey && planKey) abc = transpose(abc, keyShift(srcKey, planKey));
  const tempo = /^Q:\s*(?:1\/4=)?(\d+)/m.exec(planAbc);
  if (tempo) abc = setTempo(abc, Number(tempo[1]));
  return { abc, lyrics: lyrics.join("\n\n") };
}
