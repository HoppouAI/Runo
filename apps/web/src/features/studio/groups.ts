import { StudioGroup, type StudioDoc, type StudioTrack } from "@runo/shared";
import { uid } from "./model";

export type Row = { group: StudioGroup; tracks: StudioTrack[] } | { track: StudioTrack; index: number; group: StudioGroup | undefined };

export const groupOf = (doc: StudioDoc, track: StudioTrack) => (track.groupId ? doc.groups.find((g) => g.id === track.groupId) : undefined);

const anySolo = (doc: StudioDoc) => doc.tracks.some((t) => t.solo) || doc.groups.some((g) => g.solo);

export function isHeard(doc: StudioDoc, track: StudioTrack) {
  const group = groupOf(doc, track);
  return !track.mute && !group?.mute && (!anySolo(doc) || track.solo || !!group?.solo);
}

export function rowsOf(doc: StudioDoc): Row[] {
  const shown = new Set<string>();
  return doc.tracks.flatMap((track, index): Row[] => {
    const group = groupOf(doc, track);
    const row: Row = { track, index, group };
    if (!group) return [row];
    const rest = group.collapsed ? [] : [row];
    if (shown.has(group.id)) return rest;
    shown.add(group.id);
    return [{ group, tracks: doc.tracks.filter((t) => t.groupId === group.id) }, ...rest];
  });
}

export function tidyGroups(doc: StudioDoc): StudioDoc {
  if (doc.groups.length === 0 && doc.tracks.every((t) => !t.groupId)) return doc;
  const known = new Set(doc.groups.map((g) => g.id));
  const done = new Set<string>();
  const tracks = doc.tracks.flatMap((t) => {
    if (!t.groupId) return [t];
    if (!known.has(t.groupId)) return [{ ...t, groupId: "" }];
    if (done.has(t.groupId)) return [];
    done.add(t.groupId);
    return doc.tracks.filter((x) => x.groupId === t.groupId);
  });
  const groups = doc.groups.filter((g) => done.has(g.id));
  const same = groups.length === doc.groups.length && tracks.every((t, i) => t === doc.tracks[i]);
  return same ? doc : { ...doc, tracks, groups };
}

const changed = (doc: StudioDoc, id: string, patch: Partial<StudioTrack>) => doc.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t));

export function groupTrack(doc: StudioDoc, trackId: string, name = ""): StudioDoc {
  const names = new Set(doc.groups.map((g) => g.name));
  let count = 1;
  while (names.has(`Group ${count}`)) count++;
  const group = StudioGroup.parse({ id: uid(), name: name || `Group ${count}` });
  return { ...doc, groups: [...doc.groups, group], tracks: changed(doc, trackId, { groupId: group.id }) };
}

export const setGroup = (doc: StudioDoc, trackId: string, groupId: string): StudioDoc => {
  const [track] = changed(doc, trackId, { groupId }).filter((t) => t.id === trackId);
  if (!track) return doc;
  const rest = doc.tracks.filter((t) => t.id !== trackId);
  const old = doc.tracks.find((t) => t.id === trackId)?.groupId;
  const last = rest.findLastIndex((t) => t.groupId === (groupId || old));
  rest.splice(last < 0 ? doc.tracks.findIndex((t) => t.id === trackId) : last + 1, 0, track);
  return { ...doc, tracks: rest };
};

export const editGroup = (doc: StudioDoc, id: string, patch: Partial<StudioGroup>): StudioDoc => ({ ...doc, groups: doc.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) });

export const ungroup = (doc: StudioDoc, id: string): StudioDoc => ({ ...doc, groups: doc.groups.filter((g) => g.id !== id) });

function movedBlock(doc: StudioDoc, picked: (t: StudioTrack) => boolean, by: number): StudioDoc {
  const block = doc.tracks.filter(picked);
  const rest = doc.tracks.filter((t) => !picked(t));
  const at = doc.tracks.findIndex(picked);
  const next = by < 0 ? rest[at - 1] : rest[at];
  if (at < 0 || !next) return doc;
  const inWay = next.groupId && next.groupId !== block[0]?.groupId ? rest.filter((t) => t.groupId === next.groupId).length : 1;
  rest.splice(by < 0 ? at - inWay : at + inWay, 0, ...block);
  return { ...doc, tracks: rest };
}

export const moveGroup = (doc: StudioDoc, id: string, by: number) => movedBlock(doc, (t) => t.groupId === id, by);

export function moveTrack(doc: StudioDoc, id: string, by: number): StudioDoc {
  const at = doc.tracks.findIndex((t) => t.id === id);
  const track = doc.tracks[at];
  if (!track) return doc;
  const leaving = track.groupId && doc.tracks[at + Math.sign(by)]?.groupId !== track.groupId;
  return leaving ? { ...doc, tracks: changed(doc, id, { groupId: "" }) } : movedBlock(doc, (t) => t.id === id, by);
}
