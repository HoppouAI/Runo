import { create } from "zustand";
import { allStudioRights, shareValue, studioRefusals, type StudioDoc, type StudioNote, type StudioRegion, type StudioRights, type StudioSungNote, type StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { copyTrack } from "./copy-track";
import { dropRow, moveRow, tidyGroups } from "./groups";
import { onBase, readOwn, viewChanges, withOwn, type OwnView } from "./own-view";
import { clamp, findRegion, regionEnd, retempo, secondsPerBeat, sliceRegion, uid, type GridSize } from "./model";
import { defaultTab } from "./tabs";

export type BottomTab = "tune" | "effects" | "editor" | "instrument" | "drums" | "sampler" | "midi";
export type SideTab = "make" | "library" | "notes" | "master";
export type SaveState = "saved" | "dirty" | "saving" | "error";
type Clip = { trackId: string; region: StudioRegion };

const historyLimit = 200;

type StudioState = {
  projectId: string;
  title: string;
  rights: StudioRights;
  doc: StudioDoc;
  base: StudioDoc;
  own: OwnView;
  shared: boolean;
  past: StudioDoc[];
  future: StudioDoc[];
  mergeKey: string;
  mergeAt: number;
  revision: number;
  saveState: SaveState;
  savedAt: string | null;
  trackId: string | null;
  regionIds: string[];
  noteIds: string[];
  clipboard: Clip[];
  noteClipboard: StudioNote[];
  sungClip: { region: StudioRegion; notes: StudioSungNote[] } | null;
  pxPerBeat: number;
  snap: boolean;
  grid: GridSize;
  follow: boolean;
  metronome: boolean;
  metronomeDb: number;
  countIn: 0 | 1 | 2;
  timeMode: "time" | "bars";
  typing: boolean;
  octave: number;
  automation: boolean;
  bottom: BottomTab | null;
  side: SideTab | null;
  playing: boolean;
  recording: boolean;
  busy: string;
  exporting: { label: string; ratio: number; stop: () => void } | null;
  open: (project: { id: string; title: string; doc: StudioDoc; updatedAt: string; rights: StudioRights; people: unknown[] }) => void;
  setShared: (shared: boolean) => void;
  setRights: (rights: StudioRights, doc?: StudioDoc) => void;
  set: (patch: Partial<Pick<StudioState, "title" | "pxPerBeat" | "snap" | "grid" | "follow" | "metronome" | "metronomeDb" | "countIn" | "timeMode" | "typing" | "octave" | "automation" | "bottom" | "side" | "playing" | "recording" | "busy" | "exporting" | "saveState" | "savedAt" | "regionIds" | "noteIds">>) => void;
  edit: (change: (doc: StudioDoc) => StudioDoc, mergeKey?: string) => void;
  look: (change: (doc: StudioDoc) => StudioDoc, mergeKey?: string) => void;
  lookTrack: (id: string, change: Partial<StudioTrack> | ((t: StudioTrack) => StudioTrack)) => void;
  wear: (values: OwnView, whole: boolean) => void;
  growFrom: (trackId: string, change: (doc: StudioDoc) => StudioDoc) => void;
  rewrite: (change: (doc: StudioDoc) => StudioDoc) => void;
  takeIn: (doc: StudioDoc, title: string, saved: boolean, carry?: (doc: StudioDoc) => StudioDoc) => void;
  undo: () => void;
  redo: () => void;
  selectTrack: (id: string | null) => void;
  selectRegion: (id: string, add?: boolean) => void;
  editTrack: (id: string, change: Partial<StudioTrack> | ((t: StudioTrack) => StudioTrack), mergeKey?: string) => void;
  editRegion: (id: string, change: Partial<StudioRegion> | ((r: StudioRegion) => StudioRegion), mergeKey?: string) => void;
  addTrack: (...added: StudioTrack[]) => void;
  addRegion: (trackId: string, region: StudioRegion) => void;
  removeTrack: (id: string) => void;
  duplicateTrack: (id: string) => void;
  moveTrack: (id: string, by: number) => void;
  removeRegions: (ids?: string[]) => void;
  copyRegions: () => void;
  pasteRegions: (beat: number) => void;
  slice: (beat: number) => void;
  setTempo: (bpm: number) => void;
};

const emptyDoc = { version: 1, bpm: 120, beatsPerBar: 4, key: null, scale: "major", tracks: [], groups: [], master: { volume: 0, preset: "", intensity: 0.5, eqOn: false, low: 0, mid: 0, high: 0 }, cycle: { on: false, start: 0, end: 4 }, notes: "", lyricTimes: [], splits: [] } satisfies StudioDoc;

const mapTrack = (doc: StudioDoc, id: string, fn: (t: StudioTrack) => StudioTrack): StudioDoc => ({ ...doc, tracks: doc.tracks.map((t) => (t.id === id ? fn(t) : t)) });

let refusedAt = 0;
function refuse() {
  if (Date.now() - refusedAt < 4000) return;
  refusedAt = Date.now();
  toast.error(studioRefusals.edit);
}

export function mayEdit() {
  const { edit } = useStudio.getState().rights;
  if (!edit) refuse();
  return edit;
}

export const useStudio = create<StudioState>((set, get) => ({
  projectId: "",
  title: "",
  rights: allStudioRights,
  doc: emptyDoc,
  base: emptyDoc,
  own: {},
  shared: false,
  past: [],
  future: [],
  mergeKey: "",
  mergeAt: 0,
  revision: 0,
  saveState: "saved",
  savedAt: null,
  trackId: null,
  regionIds: [],
  noteIds: [],
  clipboard: [],
  noteClipboard: [],
  sungClip: null,
  pxPerBeat: 19,
  snap: true,
  grid: "smart",
  follow: true,
  metronome: false,
  metronomeDb: 0,
  countIn: 1,
  timeMode: "time",
  typing: false,
  octave: 4,
  automation: false,
  bottom: null,
  side: null,
  playing: false,
  recording: false,
  busy: "",
  exporting: null,

  open: (project) => {
    const base = tidyGroups(project.doc);
    const shared = project.people.length > 0;
    set({
      ...(shared ? readOwn(project.id, base) : { base, own: {}, doc: base }),
      shared,
      projectId: project.id,
      title: project.title,
      rights: project.rights,
      past: [],
      future: [],
      sungClip: null,
      mergeKey: "",
      revision: 0,
      saveState: "saved",
      savedAt: project.updatedAt,
      trackId: project.doc.tracks[0]?.id ?? null,
      regionIds: [],
      noteIds: [],
      bottom: null,
      playing: false,
      recording: false,
      busy: "",
    });
  },

  setShared: (shared) =>
    set((s) => {
      if (shared === s.shared) return s;
      if (shared || Object.keys(s.own).length === 0) return { shared };
      return { shared, base: s.doc, own: {}, revision: s.revision + 1, saveState: s.rights.edit ? "dirty" : s.saveState };
    }),

  set: (patch) => set(patch),

  setRights: (rights, doc) =>
    set((s) => {
      if (!doc) return { rights };
      const now = onBase(s, tidyGroups(doc));
      return { rights, ...now, past: [], future: [], mergeKey: "", revision: s.revision + 1, saveState: "saved", ...keepSelection(s, now.doc) };
    }),

  edit: (change, mergeKey = "") =>
    set((s) => {
      const base = tidyGroups(change(s.base));
      if (base === s.base) return s;
      if (!s.rights.edit) return refuse(), s;
      const now = Date.now();
      const merge = mergeKey !== "" && mergeKey === s.mergeKey && (mergeKey.startsWith("!") || now - s.mergeAt < 1200);
      return { ...onBase(s, base), past: merge ? s.past : [...s.past.slice(-historyLimit), s.base], future: [], mergeKey, mergeAt: now, revision: s.revision + 1, saveState: "dirty" };
    }),

  look: (change, mergeKey) => {
    const s = get();
    const values = viewChanges(s.doc, change(s.doc));
    if (Object.keys(values).length === 0) return;
    if (s.shared) set(withOwn(s, values));
    else s.edit(change, mergeKey);
  },

  lookTrack: (id, change) => get().look((doc) => mapTrack(doc, id, (t) => (typeof change === "function" ? change(t) : { ...t, ...change }))),

  wear: (values, whole) =>
    set((s) => {
      if (!whole) return withOwn(s, values);
      const fresh = withOwn({ base: s.base, own: {}, doc: s.base }, values);
      return { ...fresh, doc: shareValue(s.doc, fresh.doc) };
    }),

  growFrom: (trackId, change) => {
    const { doc: before, edit, look } = get();
    const old = new Set(before.tracks.map((t) => t.id));
    edit(change);
    const source = before.tracks.find((t) => t.id === trackId);
    if (source) look((doc) => ({ ...doc, tracks: doc.tracks.map((t) => (old.has(t.id) ? t : { ...t, solo: source.solo })) }));
  },

  rewrite: (change) =>
    set((s) => {
      if (!s.rights.edit) return s;
      const base = change(s.base);
      const history = { past: s.past.map(change), future: s.future.map(change) };
      if (base === s.base) return history;
      return { ...onBase(s, base), ...history, revision: s.revision + 1, saveState: "dirty", ...keepSelection(s, base) };
    }),

  takeIn: (next, title, saved, carry) =>
    set((s) => {
      const base = tidyGroups(next);
      const saveState = saved || !s.rights.edit ? "saved" : "dirty";
      if (base === s.base && !carry) return { title, saveState };
      const history = carry ? { past: s.past.map(carry), future: s.future.map(carry) } : { past: [...s.past.slice(-historyLimit), s.base], future: [], mergeKey: "" };
      return { ...onBase(s, base), title, ...history, revision: s.revision + 1, saveState, ...keepSelection(s, base) };
    }),

  undo: () =>
    set((s) => {
      const base = s.past[s.past.length - 1];
      if (!base) return s;
      return { ...onBase(s, base), past: s.past.slice(0, -1), future: [s.base, ...s.future], mergeKey: "", revision: s.revision + 1, saveState: "dirty", ...keepSelection(s, base) };
    }),

  redo: () =>
    set((s) => {
      const base = s.future[0];
      if (!base) return s;
      return { ...onBase(s, base), past: [...s.past, s.base], future: s.future.slice(1), mergeKey: "", revision: s.revision + 1, saveState: "dirty", ...keepSelection(s, base) };
    }),

  selectTrack: (id) =>
    set((s) => {
      if (s.trackId === id) return s;
      return { trackId: id, noteIds: [], bottom: defaultTab(s.doc.tracks.find((t) => t.id === id), s.bottom) };
    }),

  selectRegion: (id, add) =>
    set((s) => {
      const found = findRegion(s.doc, id);
      if (!found) return s;
      const regionIds = add ? (s.regionIds.includes(id) ? s.regionIds.filter((r) => r !== id) : [...s.regionIds, id]) : s.regionIds.includes(id) ? s.regionIds : [id];
      return { regionIds, trackId: found.track.id, noteIds: [], bottom: defaultTab(found.track, s.bottom) };
    }),

  editTrack: (id, change, mergeKey) => get().edit((doc) => mapTrack(doc, id, (t) => (typeof change === "function" ? change(t) : { ...t, ...change })), mergeKey && `${mergeKey}:${id}`),

  editRegion: (id, change, mergeKey) =>
    get().edit((doc) => {
      const found = findRegion(doc, id);
      if (!found) return doc;
      return mapTrack(doc, found.track.id, (t) => ({ ...t, regions: t.regions.map((r) => (r.id === id ? (typeof change === "function" ? change(r) : { ...r, ...change }) : r)) }));
    }, mergeKey && `${mergeKey}:${id}`),

  addTrack: (...added) => {
    const { trackId } = get();
    get().edit((doc) => {
      const at = doc.tracks.findIndex((t) => t.id === trackId);
      const tracks = [...doc.tracks];
      const inside = doc.tracks[at]?.groupId;
      tracks.splice(at < 0 ? tracks.length : at + 1, 0, ...(inside ? added.map((t) => ({ ...t, groupId: inside })) : added));
      return { ...doc, tracks };
    });
    const last = added.at(-1);
    if (last) get().selectTrack(last.id);
  },

  addRegion: (trackId, region) => {
    get().edit((doc) => mapTrack(doc, trackId, (t) => ({ ...t, regions: [...t.regions, region] })));
    set({ regionIds: [region.id], trackId });
  },

  removeTrack: (id) => {
    const index = get().doc.tracks.findIndex((t) => t.id === id);
    get().edit((doc) => dropRow(doc, id));
    const tracks = get().doc.tracks;
    const next = tracks[Math.min(index, tracks.length - 1)];
    set((s) => ({ trackId: next?.id ?? null, regionIds: [], noteIds: [], bottom: defaultTab(next, s.bottom) }));
  },

  duplicateTrack: (id) => {
    const { base, doc, addTrack, lookTrack } = get();
    const track = base.tracks.find((t) => t.id === id);
    const shown = doc.tracks.find((t) => t.id === id);
    if (!track || !shown) return;
    set({ trackId: id });
    const copy = copyTrack(track);
    addTrack(copy);
    lookTrack(copy.id, { mute: shown.mute, solo: shown.solo, collapsed: shown.collapsed });
  },

  moveTrack: (id, by) => get().edit((doc) => moveRow(doc, id, by)),

  removeRegions: (ids = get().regionIds) => {
    if (ids.length === 0) return;
    const gone = new Set(ids);
    get().edit((doc) => ({ ...doc, tracks: doc.tracks.map((t) => (t.regions.some((r) => gone.has(r.id)) ? { ...t, regions: t.regions.filter((r) => !gone.has(r.id)) } : t)) }));
    set({ regionIds: [], noteIds: [] });
  },

  copyRegions: () => {
    const { doc, regionIds } = get();
    const clipboard = regionIds.flatMap((id) => {
      const found = findRegion(doc, id);
      return found ? [{ trackId: found.track.id, region: found.region }] : [];
    });
    if (clipboard.length > 0) set({ clipboard, sungClip: null });
  },

  pasteRegions: (beat) => {
    const { clipboard, doc, trackId } = get();
    if (clipboard.length === 0) return;
    const first = Math.min(...clipboard.map((c) => c.region.start));
    const single = new Set(clipboard.map((c) => c.trackId)).size === 1;
    const added: string[] = [];
    const byTrack = new Map<string, StudioRegion[]>();
    for (const clip of clipboard) {
      const source = doc.tracks.find((t) => t.id === clip.trackId);
      const chosen = doc.tracks.find((t) => t.id === trackId);
      const fits = chosen && (clip.region.kind === "audio" ? chosen.type === "audio" : clip.region.kind === "pattern" ? chosen.id === clip.trackId : chosen.type === "instrument" || chosen.type === "sampler");
      const target = single && fits ? chosen : source;
      if (!target) continue;
      const region = { ...clip.region, id: uid(), start: beat + clip.region.start - first };
      added.push(region.id);
      byTrack.set(target.id, [...(byTrack.get(target.id) ?? []), region]);
    }
    get().edit((d) => ({ ...d, tracks: d.tracks.map((t) => (byTrack.has(t.id) ? { ...t, regions: [...t.regions, ...(byTrack.get(t.id) ?? [])] } : t)) }));
    set({ regionIds: added });
  },

  slice: (beat) => {
    const { doc, regionIds, trackId } = get();
    const spb = secondsPerBeat(doc.bpm);
    const inside = (r: StudioRegion) => beat > r.start && beat < regionEnd(r);
    const picked = new Set(regionIds.filter((id) => {
      const found = findRegion(doc, id);
      return found && inside(found.region);
    }));
    if (picked.size === 0) doc.tracks.find((t) => t.id === trackId)?.regions.filter(inside).forEach((r) => picked.add(r.id));
    const selected: string[] = [];
    get().edit((d) => {
      let changed = false;
      const tracks = d.tracks.map((t) => {
        if (!t.regions.some((r) => picked.has(r.id))) return t;
        return {
          ...t,
          regions: t.regions.flatMap((r) => {
            const halves = picked.has(r.id) ? sliceRegion(r, beat, spb) : null;
            if (!halves) return [r];
            changed = true;
            selected.push(halves[1].id);
            return halves;
          }),
        };
      });
      return changed ? { ...d, tracks } : d;
    });
    if (selected.length > 0) set({ regionIds: selected });
  },

  setTempo: (bpm) => get().edit((doc) => (bpm === doc.bpm ? doc : retempo(doc, clamp(bpm, 20, 400))), "tempo"),
}));

function keepSelection(s: StudioState, doc: StudioDoc) {
  const trackId = doc.tracks.some((t) => t.id === s.trackId) ? s.trackId : (doc.tracks[0]?.id ?? null);
  return {
    trackId,
    regionIds: s.regionIds.filter((id) => findRegion(doc, id)),
    bottom: defaultTab(doc.tracks.find((t) => t.id === trackId), s.bottom),
  };
}

export const useSelectedTrack = () => useStudio((s) => s.doc.tracks.find((t) => t.id === s.trackId));

export function useSelectedRegion() {
  return useStudio((s) => {
    const id = s.regionIds[s.regionIds.length - 1];
    return s.doc.tracks.find((t) => t.id === s.trackId)?.regions.find((r) => r.id === id);
  });
}
