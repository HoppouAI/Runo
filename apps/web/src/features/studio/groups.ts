import { maxFolderDepth, StudioGroup, type StudioDoc, type StudioTrack } from "@runo/shared";
import { dbToGain, uid } from "./model";

export const maxFolders = 100;

type Folder = { group: StudioGroup; nodes: Node[] };
type Node = { track: StudioTrack } | Folder;
type Spot = { list: Node[]; at: number; parent: Folder | null };

export type Row = { group: StudioGroup; tracks: StudioTrack[]; depth: number; empty: boolean } | { track: StudioTrack; index: number; depth: number; quiet: boolean };
export type Drop = { parentId: string; beside?: string; after?: boolean };

const nodeId = (node: Node) => ("track" in node ? node.track.id : node.group.id);
const tracksIn = (nodes: Node[]): StudioTrack[] => nodes.flatMap((n) => ("track" in n ? [n.track] : tracksIn(n.nodes)));
const height = (node: Node): number => ("track" in node ? 0 : 1 + Math.max(0, ...node.nodes.map(height)));

function treeOf(doc: StudioDoc): Node[] {
  const root: Node[] = [];
  const folders = new Map(doc.groups.map((group): [string, Folder] => [group.id, { group, nodes: [] }]));
  const home = (group: StudioGroup) => {
    const seen = new Set<string>();
    for (let up = folders.get(group.parentId); up && !seen.has(up.group.id); up = folders.get(up.group.parentId)) {
      if (up.group.id === group.id) return "";
      seen.add(up.group.id);
    }
    return folders.has(group.parentId) ? group.parentId : "";
  };
  const inside = (id: string) => folders.get(id)?.nodes ?? root;
  const placed = new Set<Folder>();
  const put = (folder: Folder) => {
    if (placed.has(folder)) return;
    placed.add(folder);
    const up = folders.get(home(folder.group));
    if (up) put(up);
    (up?.nodes ?? root).push(folder);
  };
  for (const track of doc.tracks) {
    const folder = folders.get(track.groupId);
    if (folder) put(folder);
    inside(track.groupId).push({ track });
  }
  let bare = [...folders.values()].filter((f) => !placed.has(f));
  while (bare.length > 0) {
    const spot = ({ group }: Folder) => (group.before ? inside(home(group)).findIndex((n) => nodeId(n) === group.before) : -1);
    const next = bare.find((f) => spot(f) >= 0) ?? (bare[0] as Folder);
    const list = inside(home(next.group));
    const at = spot(next);
    list.splice(at < 0 ? list.length : at, 0, next);
    bare = bare.filter((f) => f !== next);
  }
  return root;
}

function flat(doc: StudioDoc, root: Node[]): StudioDoc {
  const tracks: StudioTrack[] = [];
  const groups = new Map<string, StudioGroup>();
  const walk = (nodes: Node[], parentId: string) =>
    nodes.forEach((node, i) => {
      if ("track" in node) return void tracks.push(node.track.groupId === parentId ? node.track : { ...node.track, groupId: parentId });
      const { group } = node;
      const next = nodes[i + 1];
      const before = next && tracksIn(node.nodes).length === 0 ? nodeId(next) : "";
      groups.set(group.id, group.parentId === parentId && group.before === before ? group : { ...group, parentId, before });
      walk(node.nodes, group.id);
    });
  walk(root, "");
  const known = new Set(doc.groups.map((g) => g.id));
  const all = [...doc.groups.flatMap((g) => groups.get(g.id) ?? []), ...[...groups.values()].filter((g) => !known.has(g.id))];
  const same = all.length === doc.groups.length && all.every((g, i) => g === doc.groups[i]) && tracks.length === doc.tracks.length && tracks.every((t, i) => t === doc.tracks[i]);
  return same ? doc : { ...doc, tracks, groups: all };
}

function spotOf(nodes: Node[], id: string, parent: Folder | null = null): Spot | null {
  const at = nodes.findIndex((n) => nodeId(n) === id);
  if (at >= 0) return { list: nodes, at, parent };
  for (const node of nodes) {
    const found = "track" in node ? null : spotOf(node.nodes, id, node);
    if (found) return found;
  }
  return null;
}

export function foldersAbove(doc: StudioDoc, groupId: string): StudioGroup[] {
  const found: StudioGroup[] = [];
  for (let id = groupId; id; ) {
    const group = doc.groups.find((g) => g.id === id);
    if (!group || found.includes(group)) break;
    found.push(group);
    id = group.parentId;
  }
  return found;
}

export const groupOf = (doc: StudioDoc, track: StudioTrack) => (track.groupId ? doc.groups.find((g) => g.id === track.groupId) : undefined);
export const folderGain = (doc: StudioDoc, track: StudioTrack) => foldersAbove(doc, track.groupId).reduce((gain, g) => gain * dbToGain(g.volume), 1);
export const folderPath = (doc: StudioDoc, id: string) => foldersAbove(doc, id).map((g) => g.name).reverse().join(" / ");

export type Leave = "none" | "closed" | "all";

export function folderToLeave(doc: StudioDoc, trackId: string | null, leave: Leave) {
  const above = leave === "none" ? [] : foldersAbove(doc, doc.tracks.find((t) => t.id === trackId)?.groupId ?? "");
  return above.findLast((g) => leave === "all" || g.collapsed)?.id ?? "";
}

export function addBelow(doc: StudioDoc, trackId: string | null, added: StudioTrack[], leaving: string): StudioDoc {
  const left = doc.groups.find((g) => g.id === leaving);
  const at = left ? doc.tracks.findLastIndex((t) => foldersAbove(doc, t.groupId).includes(left)) : doc.tracks.findIndex((t) => t.id === trackId);
  const groupId = left ? left.parentId : (doc.tracks[at]?.groupId ?? "");
  const tracks = [...doc.tracks];
  tracks.splice(at < 0 ? tracks.length : at + 1, 0, ...added.map((t) => (groupId ? { ...t, groupId } : t)));
  return { ...doc, tracks };
}

const anySolo = (doc: StudioDoc) => doc.tracks.some((t) => t.solo) || doc.groups.some((g) => g.solo);

export function isHeard(doc: StudioDoc, track: StudioTrack) {
  const above = foldersAbove(doc, track.groupId);
  return !track.mute && !above.some((g) => g.mute) && (!anySolo(doc) || track.solo || above.some((g) => g.solo));
}

export function rowsOf(doc: StudioDoc): Row[] {
  const order = new Map(doc.tracks.map((t, i) => [t.id, i]));
  const walk = (nodes: Node[], depth: number, quiet: boolean): Row[] =>
    nodes.flatMap((node): Row[] => {
      if ("track" in node) return [{ track: node.track, index: order.get(node.track.id) ?? 0, depth, quiet }];
      const { group } = node;
      return [{ group, tracks: tracksIn(node.nodes), depth, empty: node.nodes.length === 0 }, ...(group.collapsed ? [] : walk(node.nodes, depth + 1, quiet || group.mute))];
    });
  return walk(treeOf(doc), 0, false);
}

export function tidyGroups(doc: StudioDoc): StudioDoc {
  return doc.groups.length === 0 && doc.tracks.every((t) => !t.groupId) ? doc : flat(doc, treeOf(doc));
}

export function canPlace(doc: StudioDoc, id: string, parentId: string) {
  const spot = spotOf(treeOf(doc), id);
  const node = spot?.list[spot.at];
  const above = foldersAbove(doc, parentId);
  return !!node && !above.some((g) => g.id === id) && above.length + height(node) <= maxFolderDepth;
}

export function canWrap(doc: StudioDoc, id: string) {
  const spot = spotOf(treeOf(doc), id);
  const node = spot?.list[spot.at];
  return !!spot && !!node && doc.groups.length < maxFolders && foldersAbove(doc, spot.parent?.group.id ?? "").length + 1 + height(node) <= maxFolderDepth;
}

export function foldersFor(doc: StudioDoc, id: string): { group: StudioGroup; path: string }[] {
  const root = treeOf(doc);
  const spot = spotOf(root, id);
  const node = spot?.list[spot.at];
  if (!spot || !node) return [];
  const room = maxFolderDepth - height(node);
  const walk = (nodes: Node[], depth: number, path: string): { group: StudioGroup; path: string }[] =>
    nodes.flatMap((n) => {
      if ("track" in n || n === node || depth > room) return [];
      const here = `${path}${n.group.name}`;
      return [...(n === spot.parent ? [] : [{ group: n.group, path: here }]), ...walk(n.nodes, depth + 1, `${here} / `)];
    });
  return walk(root, 1, "");
}

export function place(doc: StudioDoc, id: string, { parentId, beside = "", after = false }: Drop): StudioDoc {
  if (beside === id || !canPlace(doc, id, parentId)) return doc;
  const root = treeOf(doc);
  const from = spotOf(root, id);
  const [node] = from?.list.splice(from.at, 1) ?? [];
  if (!node) return doc;
  const next = beside ? spotOf(root, beside) : null;
  if (next) next.list.splice(next.at + (after ? 1 : 0), 0, node);
  else {
    const folder = parentId ? spotOf(root, parentId) : null;
    const into = folder?.list[folder.at];
    (into && !("track" in into) ? into.nodes : root).push(node);
  }
  return flat(doc, root);
}

export function moveRow(doc: StudioDoc, id: string, by: number): StudioDoc {
  const spot = spotOf(treeOf(doc), id);
  if (!spot) return doc;
  const next = spot.list[spot.at + Math.sign(by)];
  if (next) return place(doc, id, { parentId: spot.parent?.group.id ?? "", beside: nodeId(next), after: by > 0 });
  return spot.parent ? place(doc, id, { parentId: spot.parent.group.parentId, beside: spot.parent.group.id, after: by > 0 }) : doc;
}

export const takeOut = (doc: StudioDoc, id: string): StudioDoc => {
  const parent = spotOf(treeOf(doc), id)?.parent?.group;
  return parent ? place(doc, id, { parentId: parent.parentId, beside: parent.id, after: true }) : doc;
};

export function newFolder(doc: StudioDoc, { id = uid(), name = "", parentId = "", around = "" }: { id?: string; name?: string; parentId?: string; around?: string }): StudioDoc {
  const names = new Set(doc.groups.map((g) => g.name));
  let count = 1;
  while (names.has(`Folder ${count}`)) count++;
  const root = treeOf(doc);
  if (doc.groups.length >= maxFolders) return doc;
  const spot = around ? spotOf(root, around) : null;
  const group = StudioGroup.parse({ id, name: name || `Folder ${count}`, parentId: spot ? (spot.parent?.group.id ?? "") : parentId });
  if (!spot) return tidyGroups({ ...doc, groups: [...doc.groups, group] });
  spot.list.splice(spot.at, 1, { group, nodes: spot.list.slice(spot.at, spot.at + 1) });
  return flat(doc, root);
}

export const editGroup = (doc: StudioDoc, id: string, patch: Partial<StudioGroup>): StudioDoc => ({ ...doc, groups: doc.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) });

export function dropRow(doc: StudioDoc, id: string): StudioDoc {
  const root = treeOf(doc);
  const spot = spotOf(root, id);
  const node = spot?.list[spot.at];
  if (!spot || !node) return doc;
  spot.list.splice(spot.at, 1, ...("track" in node ? [] : node.nodes));
  return flat(doc, root);
}
