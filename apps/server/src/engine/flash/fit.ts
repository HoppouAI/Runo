import { bpmLimits } from "@runo/shared";
import { setTempo } from "../yue2/arrange";
import { field, keyShift, majorKeys, minorKeys, parseKey, transposeLines } from "../yue2/scores";

export type Fitted = { score: string; plan: string; bpm?: number; keyscale?: string; timesignature?: string; changed: string[] };

const meters: Record<string, string[]> = { "2": ["2/2", "2/4"], "3": ["3/4", "3/8"], "4": ["4/4"], "6": ["6/8", "6/4"], "9": ["9/8"], "12": ["12/8"] };

const barLength = (meter: string) => {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(meter.trim());
  return m ? (Number(m[1]) / Number(m[2])) * 4 : 0;
};

const plainKey = (text: string) => text.replace(/\u266d/g, "b").replace(/\u266f/g, "#");

const setPlanField = (plan: string, key: string, value: string) => (new RegExp(`^${key}:.*$`, "m").test(plan) ? plan.replace(new RegExp(`^${key}:.*$`, "m"), `${key}: ${value}`) : plan);

const setHeader = (lines: string[], name: string, value: string) => lines.map((l) => (l.startsWith(`${name}:`) ? `${name}:${value}` : l));

export function fitScore(score: string, plan: string, meta: Record<string, string>): Fitted {
  let lines = score.replace(/\r/g, "").split("\n");
  const head = lines.slice(0, Math.max(0, lines.findIndex((l) => l.startsWith("K:")) + 1));
  const out: Fitted = { score, plan, changed: [] };

  const bpm = Number(meta.bpm);
  if (Number.isFinite(bpm) && bpm >= bpmLimits.min && bpm <= bpmLimits.max) {
    out.bpm = bpm;
    const before = /^Q:\s*1\/4\s*=\s*([\d.]+)/m.exec(score);
    if (!before || Number(before[1]) !== bpm) out.changed.push("tempo");
  }

  const from = parseKey(field(head, "K"));
  const to = meta.keyscale ? parseKey(plainKey(meta.keyscale)) : null;
  if (from && to) {
    out.keyscale = meta.keyscale;
    const semis = keyShift(from, to);
    const table = from.minor ? minorKeys : majorKeys;
    const tonic = Object.entries(table).find(([, f]) => f === to.fifths)?.[0];
    if (tonic && (semis !== 0 || tonic !== from.tonic)) {
      lines = setHeader(transposeLines(lines, from, semis, to.fifths), "K", `${tonic}${from.minor ? "m" : ""}`);
      out.changed.push("key");
    }
  }

  const meter = field(head, "M");
  const wanted = (meta.timesignature ?? "").trim();
  const now = meter.split("/")[0]?.trim() ?? "";
  if (wanted && meter && wanted !== now) {
    const same = (meters[wanted] ?? []).find((m) => barLength(m) === barLength(meter));
    if (same) {
      lines = setHeader(lines, "M", same);
      out.timesignature = wanted;
      out.changed.push("meter");
    } else {
      out.plan = setPlanField(out.plan, "timesignature", now);
      out.timesignature = now;
    }
  } else if (wanted) out.timesignature = wanted;

  out.score = out.bpm ? setTempo(lines.join("\n"), out.bpm) : lines.join("\n");
  return out;
}
