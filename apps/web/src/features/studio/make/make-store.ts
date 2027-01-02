import { create } from "zustand";
import { persist } from "zustand/middleware";
import { makeCreateStore, type CreateState } from "@/features/create/create-store";
import type { FormStore } from "@/features/create/form-scope";
import { quietStorage } from "@/lib/quiet-storage";

export type MakeKind = "song" | "cover";
export type MakeTab = MakeKind | "results";

export type Run = { jobId: string; projectId: string; songIds: string[]; kind: MakeKind; start: number | null; muteTrack: string; at: number };

const heights = { lyrics: 170 };

export const forms: Record<MakeKind, FormStore> = { song: makeCreateStore("runo-studio-song", heights), cover: makeCreateStore("runo-studio-cover", heights) };

const mostRuns = 60;
const notesFollow: Follow = { flashInfluence: 0, flashRemixInfluence: 100, flashRemix: false, flashSkipScore: false };

export function followNotes(on: boolean) {
  const form = forms.cover.getState();
  const { beforeNotes } = useMake.getState();
  if (on) {
    const { flashInfluence, flashRemixInfluence, flashRemix, flashSkipScore } = form;
    if (!beforeNotes) useMake.setState({ beforeNotes: { flashInfluence, flashRemixInfluence, flashRemix, flashSkipScore } });
    form.set(notesFollow);
  } else if (beforeNotes) {
    form.set(beforeNotes);
    useMake.setState({ beforeNotes: null });
  }
}

type Follow = Pick<CreateState, "flashInfluence" | "flashRemixInfluence" | "flashRemix" | "flashSkipScore">;
type Kept = { runs: Run[]; match: Record<MakeKind, boolean | null>; muteOld: boolean; beforeNotes: Follow | null };

type MakeState = Kept & {
  tab: MakeTab;
  filledWords: string;
  filledStyle: string;
  setMatch: (kind: MakeKind, on: boolean) => void;
  addRun: (run: Run) => void;
  dropSong: (songId: string) => void;
};

export const useMake = create<MakeState>()(
  persist(
    (set) => ({
      tab: "song",
      runs: [],
      match: { song: null, cover: null },
      muteOld: true,
      beforeNotes: null,
      filledWords: "",
      filledStyle: "",
      setMatch: (kind, on) => set((s) => ({ match: { ...s.match, [kind]: on } })),
      addRun: (run) => set((s) => ({ runs: [run, ...s.runs].slice(0, mostRuns) })),
      dropSong: (songId) => set((s) => ({ runs: s.runs.map((r) => ({ ...r, songIds: r.songIds.filter((id) => id !== songId) })).filter((r) => r.songIds.length > 0) })),
    }),
    {
      name: "runo-studio-make",
      version: 2,
      storage: quietStorage(),
      migrate: (kept) => ({ runs: (kept as Partial<Kept> | null)?.runs ?? [] }) as MakeState,
    },
  ),
);
