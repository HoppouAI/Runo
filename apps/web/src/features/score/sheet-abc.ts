const field = (line: string) => /^[A-Za-z]{1,2}:/.test(line);
const bareVoice = (line: string) => /^V:\s*[\w-]+\s*$/.test(line.trim());
const voiceId = (line: string) => line.trim().slice(2).trim();
const music = (line: string) => !!line.trim() && !field(line) && !line.startsWith("%") && /\|/.test(line);

const voiceNames: Record<string, [string, string]> = { Vocal: ["Voc.", "Voc."], Ins: ["Inst.", "Inst."] };

export type SheetFacts = { tempo: number | null; meter: string; key: string };

function pick(lines: string[], re: RegExp) {
  for (const line of lines) {
    const m = re.exec(line.trim());
    if (m?.[1]) return m[1].trim();
  }
  return "";
}

function barUnits(meter: string, unit: string) {
  const m = /^(\d+)\/(\d+)$/.exec(meter === "C" ? "4/4" : meter === "C|" ? "2/2" : meter);
  const l = /^1\/(\d+)$/.exec(unit);
  if (!m || !l) return 0;
  const units = (Number(m[1]) * Number(l[1])) / Number(m[2]);
  return Number.isInteger(units) && units > 0 ? units : 0;
}

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const token = /\s+|"[^"]*"|![^!]*!|\[[\^_=A-Ga-g,'\d/ ]+\][\d/]*|[\^_=]*[A-Ga-gzx][,']*[\d/]*|\(\d(?::\d*){0,2}|[()\-.~<>:[\]]+/y;

function validBar(bar: string) {
  token.lastIndex = 0;
  while (token.lastIndex < bar.length) {
    const at = token.lastIndex;
    if (!token.exec(bar) || token.lastIndex === at) return false;
  }
  return true;
}

function cleanBars(line: string, units: number) {
  return line
    .split("|")
    .map((bar, i, all) => {
      const z = /^\s*Z(\d*)\s*$/.exec(bar);
      if (z && units) return Array.from({ length: Number(z[1] || 1) }, () => `z${units}`).join("|");
      if (!bar.trim() || validBar(bar)) return bar;
      return units && i < all.length - 1 ? `z${units}` : "";
    })
    .join("|");
}

const voiceOrder = (id: string) => (id === "Vocal" ? 0 : id === "Ins" ? 1 : 2);

export function sheetFacts(abc: string): SheetFacts {
  const lines = abc.replace(/\r/g, "").split("\n");
  const tempo = Number(pick(lines, /^Q:\s*1\/4\s*=\s*([\d.]+)/));
  return { tempo: tempo > 0 ? Math.round(tempo) : null, meter: pick(lines, /^M:\s*(\d+\/\d+|C\|?)\s*$/), key: pick(lines, /^K:\s*([A-G][#b]?\s*(?:m|min|maj|major|minor|dor|mix|lyd|phr|loc|aeo|ion)?)\s*$/i) };
}

export function sheetAbc(abc: string): string {
  const lines = abc
    .replace(/\r/g, "")
    .split("\n")
    .flatMap((line) => (/^[^%].*\|\s*V:\s*[\w-]+\s*$/.test(line) ? line.replace(/(\|)\s*(V:\s*[\w-]+)\s*$/, "$1\n$2").split("\n") : [line]));
  const start = lines.findIndex((line) => /^%\s*\S/.test(line) || bareVoice(line));
  const voices = [...new Set(lines.slice(Math.max(0, start)).filter(bareVoice).map(voiceId))].sort((a, b) => voiceOrder(a) - voiceOrder(b));
  if (start < 0 || voices.length === 0) return abc.replace(/^V:\s+/gm, "V:");
  const head = lines.slice(0, start);
  const facts = sheetFacts(head.join("\n"));
  const meter = facts.meter || "4/4";
  const unit = pick(head, /^L:\s*(1\/\d+)\s*$/) || "1/16";
  const tempo = pick(head, /^Q:\s*(1\/4\s*=\s*[\d.]+)/);
  const units = barUnits(meter, unit);
  const out = ["X:1", "%%barnumbers 1", `M:${meter}`, `L:${unit}`, ...(tempo ? [`Q:${tempo}`] : [])];
  if (voices.length > 1) out.push(`%%score [${voices.join(" ")}]`);
  for (const id of voices) {
    const [name, short] = voiceNames[id] ?? [id, id];
    out.push(`V:${id} clef=treble name="${name}" snm="${short}"`);
  }
  out.push(`K:${facts.key || "C"}`);
  let label = "";
  let last = "";
  for (const line of lines.slice(start)) {
    const section = /^%\s*(\S.*)$/.exec(line);
    if (section?.[1]) {
      label = titleCase(section[1].trim());
      continue;
    }
    if (bareVoice(line)) {
      out.push(`V:${voiceId(line)}`);
      last = "voice";
      continue;
    }
    if (/^w:/.test(line) && last === "music") {
      out.push(line);
      continue;
    }
    if (!music(line)) continue;
    let text = cleanBars(line, units);
    if (!/[A-Ga-gzx]/.test(text)) continue;
    if (label) {
      text = `"^${label.replace(/"/g, "")}"${text}`;
      label = "";
    }
    out.push(text);
    last = "music";
  }
  return `${out.join("\n")}\n`;
}
