import { maxStudioNotes, type StudioDoc } from "./studio";
import { mergeText } from "./text-merge";

type Plain = Record<string, unknown>;
type Item = Plain & { id?: string; jobId?: string };

const isPlain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v);
const nameOf = (v: unknown) => (isPlain(v) ? ((v as Item).id ?? (v as Item).jobId) : undefined);

function named(list: unknown): Map<string, unknown> | null {
  if (!Array.isArray(list)) return null;
  const map = new Map<string, unknown>();
  for (const item of list) {
    const id = nameOf(item);
    if (typeof id !== "string" || map.has(id)) return null;
    map.set(id, item);
  }
  return map;
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  if (!isPlain(a) || !isPlain(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => sameValue(a[k], b[k]));
}

export function shareValue<T>(old: unknown, next: T): T {
  if (Object.is(old, next)) return next;
  if (Array.isArray(next)) {
    if (!Array.isArray(old)) return next;
    const byName = named(old);
    const list = next.map((x, i) => shareValue(byName?.get(nameOf(x) ?? "") ?? old[i], x));
    return (list.length === old.length && list.every((x, i) => Object.is(x, old[i])) ? old : list) as T;
  }
  if (!isPlain(next) || !isPlain(old)) return next;
  const out: Plain = {};
  for (const key of Object.keys(next)) out[key] = shareValue(old[key], next[key]);
  const same = Object.keys(old).length === Object.keys(out).length && Object.keys(out).every((k) => Object.is(out[k], old[k]));
  return (same ? old : out) as T;
}

const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function mergeLists(base: Map<string, unknown>, mine: Map<string, unknown>, theirs: Map<string, unknown>) {
  const kept = new Map<string, unknown>();
  for (const id of new Set([...mine.keys(), ...theirs.keys()])) {
    const [b, m, t] = [base.get(id), mine.get(id), theirs.get(id)];
    if (m === undefined || t === undefined) {
      const left = m ?? t;
      if (b === undefined || !sameValue(left, b)) kept.set(id, left);
    } else kept.set(id, merge(b, m, t));
  }
  const shared = (from: Map<string, unknown>) => [...from.keys()].filter((id) => base.has(id) && mine.has(id) && theirs.has(id));
  const [lead, other] = sameOrder(shared(mine), shared(base)) ? [theirs, mine] : [mine, theirs];
  const order = [...lead.keys()].filter((id) => kept.has(id));
  let before = "";
  for (const id of other.keys()) {
    if (kept.has(id) && !lead.has(id)) order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
    if (kept.has(id)) before = id;
  }
  return order.map((id) => kept.get(id));
}

function merge(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (sameValue(mine, theirs) || sameValue(theirs, base)) return mine;
  if (sameValue(mine, base)) return theirs;
  const lists = [named(base ?? []), named(mine), named(theirs)] as const;
  if (lists[0] && lists[1] && lists[2]) return mergeLists(lists[0], lists[1], lists[2]);
  if (!isPlain(mine) || !isPlain(theirs)) return mine;
  const from = isPlain(base) ? base : {};
  const out: Plain = {};
  for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const value = merge(from[key], mine[key], theirs[key]);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

export function mergeStudioDocs(base: StudioDoc, mine: StudioDoc, theirs: StudioDoc, run = -1) {
  const doc = merge(base, mine, theirs) as StudioDoc;
  const notes = mergeText(base.notes ?? "", mine.notes ?? "", theirs.notes ?? "", run).text.slice(0, maxStudioNotes);
  return notes === (doc.notes ?? "") ? doc : { ...doc, notes };
}
