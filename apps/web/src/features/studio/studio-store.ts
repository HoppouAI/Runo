import { create } from "zustand";
import { allStudioRights, sameValue, studioRefusals, type StudioDoc, type StudioNote, type StudioRegion, type StudioRights, type StudioSungNote, type StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { copyTrack } from "./copy-track";
import { moveTrack, tidyGroups } from "./groups";
import { clamp, findRegion, regionEnd, retempo, secondsPerBeat, sliceRegion, uid, type GridSize } from "./model";

export type BottomTab = "tune" | "effects" | "editor" | "instrument" | "drums" | "sampler" | "midi";
export type SideTab = "library" | "notes" | "master";
export type SaveState = "saved" | "dirty" | "saving" | "error";
type Clip = { trackId: string; region: StudioRegion };

const historyLimit = 200;

type StudioState = {
  projectId: string;
  title: string;
  rights: StudioRights;
  doc: StudioDoc;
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
  open: (project: { id: string; title: string; doc: StudioDoc; updatedAt: string; rights: StudioRights }) => void;
  setRights: (rights: StudioRights, doc?: StudioDoc) => void;
  set: (patch: Partial<Pick<StudioState, "title" | "pxPerBeat" | "snap" | "grid" | "follow" | "metronome" | "metronomeDb" | "countIn" | "timeMode" | "typing" | "octave" | "automation" | "bottom" | "side" | "playing" | "recording" | "busy" | "exporting" | "saveState" | "savedAt" | "regionIds" | "noteIds">>) => void;
  edit: (change: (doc: StudioDoc) => StudioDoc, mergeKey?: string) => void;
  rewrite: (change: (doc: StudioDoc) => StudioDoc) => void;
  takeIn: (doc: StudioDoc, title: string, saved: boolean, carry?: (doc: StudioDoc) => StudioDoc) => void;
  undo: () => void;
  redo: () => void;
  selectTrack: (id: string | null) => void;
  selectRegion: (id: string, add?: boolean) => void;
  editTrack: (id: string, change: Partial<StudioTrack> | ((t: StudioTrack) => StudioTrack), mergeKey?: string) => void;
  editRegion: (id: string, change: Partial<StudioRegion> | ((r: StudioRegion) => StudioRegion), mergeKey?: string) => void;
  addTrack: (track: StudioTrack) => void;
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

const emptyDoc = { version: 1, bpm: 120, beatsPerBar: 4, key: null, scale: "major", tracks: [], groups: [], master: { volume: 0, preset: "", intensity: 0.5, eqOn: false, low: 0, mid: 0, high: 0 }, cycle: { on: false, start: 0, end: 4 }, notes: "", splits: [] } satisfies StudioDoc;

const mapTrack = (doc: StudioDoc, id: string, fn: (t: StudioTrack) => StudioTrack): StudioDoc => ({ ...doc, tracks: doc.tracks.map((t) => (t.id === id ? fn(t) : t)) });

const quiet = { mute: false, solo: false, collapsed: false };
const unheard = (doc: StudioDoc) => ({ ...doc, cycle: null, tracks: doc.tracks.map((t) => ({ ...t, ...quiet })), groups: doc.groups.map((g) => ({ ...g, ...quiet })) });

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

export const defaultTab = (track: StudioTrack | undefined, wanted: BottomTab | null): BottomTab | null => {
  if (!wanted || !track) return null;
  const tabs = tabsFor(track);
  return tabs.includes(wanted) ? wanted : (tabs[0] ?? null);
};

export function tabsFor(track: StudioTrack): BottomTab[] {
  if (track.type === "audio") return ["tune", "effects", "editor"];
  if (track.type === "drums") return track.regions.some((r) => r.kind === "midi") ? ["drums", "effects", "midi"] : ["drums", "effects"];
  if (track.type === "sampler") return ["sampler", "effects", "midi"];
  return ["instrument", "effects", "midi"];
}

export const useStudio = create<StudioState>((set, get) => ({
  projectId: "",
  title: "",
  rights: allStudioRights,
  doc: emptyDoc,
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

  open: (project) =>
    set({
      projectId: project.id,
      title: project.title,
      rights: project.rights,
      doc: tidyGroups(project.doc),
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
    }),

  set: (patch) => set(patch),

  setRights: (rights, doc) => set((s) => (doc ? { rights, doc: tidyGroups(doc), past: [], future: [], mergeKey: "", revision: s.revision + 1, saveState: "saved", ...keepSelection(s, doc) } : { rights })),

  edit: (change, mergeKey = "") =>
    set((s) => {
      const doc = tidyGroups(change(s.doc));
      if (doc === s.doc) return s;
      if (!s.rights.edit) return sameValue(unheard(doc), unheard(s.doc)) ? { doc } : (refuse(), s);
      const now = Date.now();
      const merge = mergeKey !== "" && mergeKey === s.mergeKey && (mergeKey.startsWith("!") || now - s.mergeAt < 1200);
      return { doc, past: merge ? s.past : [...s.past.slice(-historyLimit), s.doc], future: [], mergeKey, mergeAt: now, revision: s.revision + 1, saveState: "dirty" };
    }),

  rewrite: (change) =>
    set((s) => {
      if (!s.rights.edit) return s;
      const doc = change(s.doc);
      const history = { past: s.past.map(change), future: s.future.map(change) };
      if (doc === s.doc) return history;
      return { doc, ...history, revision: s.revision + 1, saveState: "dirty", ...keepSelection(s, doc) };
    }),

  takeIn: (next, title, saved, carry) =>
    set((s) => {
      const doc = tidyGroups(next);
      const saveState = saved || !s.rights.edit ? "saved" : "dirty";
      if (doc === s.doc && !carry) return { title, saveState };
      const history = carry ? { past: s.past.map(carry), future: s.future.map(carry) } : { past: [...s.past.slice(-historyLimit), s.doc], future: [], mergeKey: "" };
      return { doc, title, ...history, revision: s.revision + 1, saveState, ...keepSelection(s, doc) };
    }),

  undo: () =>
    set((s) => {
      const doc = s.past[s.past.length - 1];
      if (!doc) return s;
      return { doc, past: s.past.slice(0, -1), future: [s.doc, ...s.future], mergeKey: "", revision: s.revision + 1, saveState: "dirty", ...keepSelection(s, doc) };
    }),

  redo: () =>
    set((s) => {
      const doc = s.future[0];
      if (!doc) return s;
      return { doc, past: [...s.past, s.doc], future: s.future.slice(1), mergeKey: "", revision: s.revision + 1, saveState: "dirty", ...keepSelection(s, doc) };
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

  addTrack: (track) => {
    const { trackId } = get();
    get().edit((doc) => {
      const at = doc.tracks.findIndex((t) => t.id === trackId);
      const tracks = [...doc.tracks];
      const inside = doc.tracks[at]?.groupId;
      tracks.splice(at < 0 ? tracks.length : at + 1, 0, inside ? { ...track, groupId: inside } : track);
      return { ...doc, tracks };
    });
    get().selectTrack(track.id);
  },

  addRegion: (trackId, region) => {
    get().edit((doc) => mapTrack(doc, trackId, (t) => ({ ...t, regions: [...t.regions, region] })));
    set({ regionIds: [region.id], trackId });
  },

  removeTrack: (id) => {
    const index = get().doc.tracks.findIndex((t) => t.id === id);
    get().edit((doc) => ({ ...doc, tracks: doc.tracks.filter((t) => t.id !== id) }));
    const tracks = get().doc.tracks;
    const next = tracks[Math.min(index, tracks.length - 1)];
    set((s) => ({ trackId: next?.id ?? null, regionIds: [], noteIds: [], bottom: defaultTab(next, s.bottom) }));
  },

  duplicateTrack: (id) => {
    const track = get().doc.tracks.find((t) => t.id === id);
    if (!track) return;
    set({ trackId: id });
    get().addTrack(copyTrack(track));
  },

  moveTrack: (id, by) => get().edit((doc) => moveTrack(doc, id, by)),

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
