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

// rough length of the song a score describes, null when the header has no meter or tempo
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

function round(n: number) {
  return Math.round(n * 100) / 100;
}

function unitName(unit: number) {
  const d = Math.round(1 / unit);
  return d === 16 ? "sixteenths" : d === 8 ? "eighths" : d === 4 ? "quarters" : `1/${d} notes`;
}
