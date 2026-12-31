import type { StudioDoc, StudioExportPart, StudioProject, StudioProjectSummary, StudioScale, StudioSplitRequest, StudioSplitStart, StudioSungNote } from "./studio";
import type { HeardTrack, StudioMidiRequest } from "./studio-midi";

export type StudioSource = { id: string; name: string; seconds: number };
export type StudioSongSource = StudioSource & { title: string; bpm: number; keyscale: string; timesignature: string; lyrics: string; instrumental: boolean };
export type StudioHistoryEntry = { id: number; label: string; source: string; undone: boolean; at: string };

export type StudioHeard = { seconds: number; peakDb: number; loudnessDb: number; bpm: number | null; key: { key: number; scale: StudioScale } | null };
export type StudioHeardVoice = { notes: StudioSungNote[]; loud: Record<string, number>; step: number; pitches: number[]; key: { key: number; scale: StudioScale } | null };

export type StudioMixPart = { name: string; lufs: number; peakDb: number; correlation: number; bands: Record<string, number>; bars: number[] };
export type StudioExported = { files: { name: string; link: string }[]; song?: { id: string; job: string } };

export type StudioExportWish = { doc: StudioDoc; parts: StudioExportPart[]; title: string; library: boolean };

export type StudioHost = {
  base: string;
  projects: () => StudioProjectSummary[];
  project: (id: string) => StudioProject;
  create: (title: string, doc: StudioDoc) => StudioProject;
  edit: (id: string, label: string, change: (doc: StudioDoc) => StudioDoc) => StudioProject;
  rename: (id: string, title: string) => void;
  duplicate: (id: string) => Promise<StudioProject>;
  remove: (id: string) => Promise<void>;
  history: (id: string) => StudioHistoryEntry[];
  undo: (id: string, steps: number) => { project: StudioProject; labels: string[] };
  page: (id: string) => string;
  asset: (id: string) => Promise<StudioSource>;
  song: (id: string) => Promise<StudioSongSource>;
  split: (assetId: string, wish: StudioSplitRequest) => Promise<StudioSplitStart>;
  settleSplit: (projectId: string, jobId: string, settle: (doc: StudioDoc, landed: boolean, ready: string[]) => StudioDoc) => void;
  settle: <T>(label: string, work: (host: StudioHost) => Promise<T>) => Promise<T | { task: string }>;
  export: (wish: StudioExportWish) => Promise<StudioExported>;
  hear: (assetId: string, from?: number, to?: number) => Promise<StudioHeard>;
  hearVoice: (assetId: string) => Promise<StudioHeardVoice>;
  hearNotes: (wish: StudioMidiRequest) => Promise<HeardTrack[]>;
  measure: (doc: StudioDoc, parts: StudioExportPart[]) => Promise<StudioMixPart[]>;
};
