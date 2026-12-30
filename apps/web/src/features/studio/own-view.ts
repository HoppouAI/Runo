import { sameValue, shareValue, type StudioDoc, type StudioViewValue } from "@runo/shared";

export type OwnView = Record<string, StudioViewValue>;
type Looks = { mute: boolean; solo: boolean; collapsed: boolean };

const storageKey = "runo-studio-view";
const projectsKept = 60;
const parts = ["mute", "solo", "collapsed"] as const;
const loopKey = "loop";
const keyOf = (kind: "track" | "folder" | "effect", id: string, part: string) => `${kind} ${id} ${part}`;

export function viewOf(doc: StudioDoc): OwnView {
  const view: OwnView = { [loopKey]: doc.cycle };
  const note = (kind: "track" | "folder", item: Looks & { id: string }) => parts.forEach((part) => (view[keyOf(kind, item.id, part)] = item[part]));
  for (const g of doc.groups) note("folder", g);
  for (const t of doc.tracks) {
    note("track", t);
    for (const e of t.effects) view[keyOf("effect", e.id, "collapsed")] = e.collapsed;
  }
  return view;
}

export function viewChanges(from: StudioDoc, to: StudioDoc): OwnView {
  if (from === to) return {};
  const old = viewOf(from);
  return Object.fromEntries(Object.entries(viewOf(to)).filter(([key, value]) => key in old && !sameValue(old[key], value)));
}

function dressed(doc: StudioDoc, own: OwnView): StudioDoc {
  const look = <T extends Looks & { id: string }>(kind: "track" | "folder", item: T): T => {
    const next = { ...item };
    for (const part of parts) {
      const mine = own[keyOf(kind, item.id, part)];
      if (typeof mine === "boolean") next[part] = mine;
    }
    return next;
  };
  const loop = own[loopKey];
  return {
    ...doc,
    cycle: typeof loop === "object" ? loop : doc.cycle,
    groups: doc.groups.map((g) => look("folder", g)),
    tracks: doc.tracks.map((t) => {
      const effects = t.effects.map((e) => {
        const mine = own[keyOf("effect", e.id, "collapsed")];
        return typeof mine === "boolean" ? { ...e, collapsed: mine } : e;
      });
      return { ...look("track", t), effects };
    }),
  };
}

export type Layers = { base: StudioDoc; own: OwnView; doc: StudioDoc };
const isPlain = (own: OwnView) => Object.keys(own).length === 0;
const layered = (base: StudioDoc, own: OwnView, shown: StudioDoc): Layers => ({ base, own, doc: isPlain(own) ? base : shareValue(shown, shareValue(base, dressed(base, own))) });

function mutedBySplit(old: StudioDoc, base: StudioDoc) {
  const waiting = new Set(base.splits.filter((s) => !s.muted).map((s) => s.jobId));
  const done = new Set(old.splits.filter((s) => s.muteTrack && !s.muted && !waiting.has(s.jobId)).map((s) => s.muteTrack));
  return new Set(base.tracks.filter((t) => t.mute && done.has(t.id)).flatMap((t) => [keyOf("track", t.id, "mute"), keyOf("track", t.id, "solo")]));
}

export function onBase({ base: old, own, doc }: Layers, base: StudioDoc): Layers {
  if (isPlain(own)) return { base, own, doc: base };
  const was = viewOf(old);
  const now = viewOf(base);
  const settled = mutedBySplit(old, base);
  const kept: OwnView = {};
  for (const [key, mine] of Object.entries(own)) {
    const muted = key.endsWith(" solo") ? key.replace(/ solo$/, " mute") : "";
    if (settled.has(key)) continue;
    if (muted && muted in was && was[muted] === false && now[muted] === true) continue;
    if (key in now && (sameValue(now[key], mine) || (key in was && !sameValue(was[key], now[key])))) continue;
    kept[key] = mine;
  }
  return layered(base, kept, doc);
}

export function withOwn({ base, own, doc }: Layers, values: OwnView): Layers {
  const plain = viewOf(base);
  const next = Object.fromEntries(Object.entries({ ...own, ...values }).filter(([key, value]) => !sameValue(plain[key], value)));
  return sameValue(next, own) ? { base, own, doc } : layered(base, next, doc);
}

type Stored = Record<string, Record<string, [mine: StudioViewValue, project: StudioViewValue]>>;

function stored(): Stored {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Stored;
  } catch {
    return {};
  }
}

export function keepOwn(projectId: string, { base, own }: Layers) {
  const plain = viewOf(base);
  const { [projectId]: _, ...others } = stored();
  const mine = Object.fromEntries(Object.entries(own).flatMap(([key, value]) => (plain[key] === undefined ? [] : [[key, [value, plain[key]] as [StudioViewValue, StudioViewValue]]])));
  const all = Object.entries(others).slice(1 - projectsKept);
  if (Object.keys(mine).length > 0) all.push([projectId, mine]);
  try {
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(all)));
  } catch {
    return;
  }
}

export function readOwn(projectId: string, base: StudioDoc): Layers {
  const plain = viewOf(base);
  const own = Object.fromEntries(Object.entries(stored()[projectId] ?? {}).flatMap(([key, [mine, project]]) => (sameValue(plain[key], project) ? [[key, mine]] : [])));
  return withOwn({ base, own: {}, doc: base }, own);
}
