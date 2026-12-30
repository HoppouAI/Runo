export type TextEdit = { at: number; cut: number; add: string };
export type MergedText = { text: string; at: (spot: number) => number };

const mostSteps = 600;
const twinSize = 3;

const isHigh = (code: number) => code >= 0xd800 && code < 0xdc00;
const isLow = (code: number) => code >= 0xdc00 && code < 0xe000;

function backTrack(rounds: Int32Array[], x: number, y: number) {
  const steps: [number, number, number, number][] = [];
  for (let d = rounds.length - 1; d > 0; d--) {
    const far = (k: number) => rounds[d]![k + d + 1]!;
    const k = x - y;
    const down = k === -d || (k !== d && far(k - 1) < far(k + 1));
    const fromX = far(down ? k + 1 : k - 1);
    const fromY = fromX - (down ? k + 1 : k - 1);
    steps.push([fromX, fromX + (down ? 0 : 1), fromY, fromY + (down ? 1 : 0)]);
    [x, y] = [fromX, fromY];
  }
  return steps.reverse();
}

function findSteps(a: string[], b: string[]) {
  const most = Math.min(a.length + b.length, mostSteps);
  const mid = most + 1;
  const far = new Int32Array(2 * most + 3);
  const rounds: Int32Array[] = [];
  for (let d = 0; d <= most; d++) {
    rounds.push(far.slice(mid - d - 1, mid + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && far[mid + k - 1]! < far[mid + k + 1]!) ? far[mid + k + 1]! : far[mid + k - 1]! + 1;
      while (x < a.length && x - k < b.length && a[x] === b[x - k]) x++;
      far[mid + k] = x;
      if (x >= a.length && x - k >= b.length) return backTrack(rounds, a.length, b.length);
    }
  }
  return null;
}

export function textEdits(from: string, to: string): TextEdit[] {
  if (from === to) return [];
  const short = Math.min(from.length, to.length);
  let head = 0;
  while (head < short && from[head] === to[head]) head++;
  if (head > 0 && isHigh(from.charCodeAt(head - 1))) head--;
  let tail = 0;
  while (tail < short - head && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  if (tail > 0 && isLow(from.charCodeAt(from.length - tail))) tail--;
  const old = from.slice(head, from.length - tail);
  const next = to.slice(head, to.length - tail);
  const whole = [{ at: head, cut: old.length, add: next }];
  if (!old || !next) return whole;
  const [a, b] = [Array.from(old), Array.from(next)];
  const steps = findSteps(a, b);
  if (!steps) return whole;
  const hunks: [number, number, number, number][] = [];
  for (const [x0, x1, y0, y1] of steps) {
    const last = hunks[hunks.length - 1];
    if (last && x0 === last[1]) [last[1], last[3]] = [x1, y1];
    else hunks.push([x0, x1, y0, y1]);
  }
  const starts = [head];
  for (const letter of a) starts.push(starts[starts.length - 1]! + letter.length);
  return hunks.map(([x0, x1, y0, y1]) => ({ at: starts[x0]!, cut: starts[x1]! - starts[x0]!, add: b.slice(y0, y1).join("") }));
}

export function mergeText(base: string, mine: string, theirs: string, run = -1): MergedText {
  if (mine === theirs) return { text: mine, at: (spot) => spot };
  const [ours, others] = [textEdits(base, mine), textEdits(base, theirs)];
  const twin = (e: TextEdit) => e.add.length >= twinSize && ours.some((o) => o.at === e.at && o.cut === e.cut && o.add === e.add);
  const adds = [
    ...ours.map((e) => ({ ...e, own: true, turn: e.at === run ? 0 : 2 })),
    ...others.filter((e) => !twin(e)).map((e) => ({ ...e, own: false, turn: 1 })),
  ].sort((a, b) => a.at - b.at || a.turn - b.turn);
  const stops = [...new Set([0, base.length, ...[...ours, ...others].flatMap((e) => [e.at, e.at + e.cut])])].sort((a, b) => a - b);
  const cutIn = (edits: TextEdit[], spot: number) => edits.some((e) => e.at <= spot && spot < e.at + e.cut);
  const parts: { from: number; size: number; to: number; kept: boolean }[] = [];
  let text = "";
  let seen = 0;
  let nextAdd = 0;
  const own = (size: number, kept: boolean) => {
    parts.push({ from: seen, size, to: text.length, kept });
    seen += size;
  };
  stops.forEach((stop, i) => {
    for (; adds[nextAdd]?.at === stop; nextAdd++) {
      const { add, own: isOwn } = adds[nextAdd]!;
      if (isOwn) own(add.length, true);
      text += add;
    }
    const piece = base.slice(stop, stops[i + 1] ?? stop);
    const kept = !cutIn(others, stop);
    if (!piece || cutIn(ours, stop)) return;
    own(piece.length, kept);
    if (kept) text += piece;
  });
  const at = (spot: number) => {
    if (spot <= 0) return 0;
    const part = parts.find((p) => p.from < spot && spot <= p.from + p.size);
    if (!part) return text.length;
    return part.kept ? part.to + spot - part.from : part.to;
  };
  return { text, at };
}

const sizeOf = (edits: TextEdit[]) => edits.reduce((n, e) => n + e.cut + e.add.length, 0);

export function nearestText(options: string[], to: string) {
  const sizes = options.map((text) => sizeOf(textEdits(text, to)));
  return options[sizes.indexOf(Math.min(...sizes))] ?? to;
}
