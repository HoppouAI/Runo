import { create } from "zustand";
import { persist } from "zustand/middleware";
import { flashHearsInfluence, type LoraPick, type VocalGender } from "@runo/shared";
import { quietStorage } from "@/lib/quiet-storage";

export type MakeKind = "song" | "cover";
export type MakeTab = MakeKind | "results";
export type Follow = "score" | "remix" | "free";

export type Draft = {
  easy: boolean;
  idea: string;
  styles: string;
  lyrics: string;
  instrumental: boolean;
  gender: VocalGender;
  duration: number;
  match: boolean | null;
  follow: Follow;
  close: number;
  singer: boolean;
  melodyOnly: boolean;
  hears: number;
  weird: number;
  push: number;
  exclude: string;
  keepStyle: boolean;
  clips: number;
  seed: number;
  muteOld: boolean;
  lora: LoraPick | null;
  ditLora: LoraPick | null;
};

export type Run = { jobId: string; projectId: string; songIds: string[]; kind: MakeKind; start: number | null; muteTrack: string; at: number };

export const blankDraft: Draft = {
  easy: false,
  idea: "",
  styles: "",
  lyrics: "",
  instrumental: false,
  gender: "any",
  duration: 0,
  match: null,
  follow: "score",
  close: 50,
  singer: false,
  melodyOnly: false,
  hears: flashHearsInfluence,
  weird: 50,
  push: 50,
  exclude: "",
  keepStyle: false,
  clips: 0,
  seed: -1,
  muteOld: true,
  lora: null,
  ditLora: null,
};

const mostRuns = 60;

type MakeState = {
  tab: MakeTab;
  more: boolean;
  song: Draft;
  cover: Draft;
  runs: Run[];
  filledWords: string;
  change: (kind: MakeKind, patch: Partial<Draft>) => void;
  addRun: (run: Run) => void;
  dropSong: (songId: string) => void;
};

export const useMake = create<MakeState>()(
  persist(
    (set) => ({
      tab: "song",
      more: false,
      song: blankDraft,
      cover: blankDraft,
      runs: [],
      filledWords: "",
      change: (kind, patch) => set((s) => ({ [kind]: { ...s[kind], ...patch } })),
      addRun: (run) => set((s) => ({ runs: [run, ...s.runs].slice(0, mostRuns) })),
      dropSong: (songId) => set((s) => ({ runs: s.runs.map((r) => ({ ...r, songIds: r.songIds.filter((id) => id !== songId) })).filter((r) => r.songIds.length > 0) })),
    }),
    {
      name: "runo-studio-make",
      version: 1,
      storage: quietStorage(),
      merge: (kept, now) => {
        const old = (kept ?? {}) as Partial<MakeState>;
        return { ...now, ...old, song: { ...now.song, ...old.song }, cover: { ...now.cover, ...old.cover } };
      },
    },
  ),
);
