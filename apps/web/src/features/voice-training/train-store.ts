import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultVoiceKind, defaultVoiceTrainSettings, isVocalStem, type CreateMode, type Song, type VoiceKind, type VoicePreset, type VoiceTrainClip, type VoiceTrainSettings } from "@runo/shared";
import { quietStorage } from "@/lib/quiet-storage";

export type TrainSource = { from: "song" | "clip"; id: string; name: string; seconds: number; music: boolean };

export type TrainBase = { voiceId: string; speaker: number; recordings: { id: string; seconds: number } | null };

type Fields = { kind: VoiceKind; mode: CreateMode; name: string; base: TrainBase | null; preset: VoicePreset; sources: TrainSource[]; settings: VoiceTrainSettings; open: boolean };

type TrainState = Fields & {
  set: (patch: Partial<Fields>) => void;
  tweak: (patch: Partial<VoiceTrainSettings>) => void;
  addSong: (song: Song) => void;
  addClip: (clip: VoiceTrainClip) => void;
  music: (id: string, music: boolean) => void;
  drop: (id: string) => void;
  further: (base: TrainBase, name: string) => void;
  fresh: () => void;
  clear: () => void;
};

const blank = { kind: defaultVoiceKind, name: "", base: null, preset: "balanced", sources: [], settings: defaultVoiceTrainSettings } satisfies Partial<Fields>;

const together = (list: TrainSource[], next: TrainSource) => (list.some((s) => s.id === next.id) ? list : [...list, next]);

export const useTrainStore = create<TrainState>()(
  persist(
    (set) => ({
      mode: "simple",
      open: true,
      ...blank,
      set: (patch) => set(patch),
      tweak: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      addSong: (song) => set((s) => ({ sources: together(s.sources, { from: "song", id: song.id, name: song.title, seconds: song.duration, music: !(song.kind === "stem" && isVocalStem(song.track)) && song.kind !== "upload" }) })),
      addClip: (clip) => set((s) => ({ sources: together(s.sources, { from: "clip", id: clip.id, name: clip.name, seconds: clip.seconds, music: false }) })),
      music: (id, music) => set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, music } : x)) })),
      drop: (id) => set((s) => ({ sources: s.sources.filter((x) => x.id !== id) })),
      further: (base, name) => set((s) => (s.base?.voiceId === base.voiceId ? { base: { ...base, speaker: s.base.speaker } } : { ...blank, base, name })),
      fresh: () => set((s) => (s.base ? blank : {})),
      clear: () => set(blank),
    }),
    {
      name: "runo-voice-training",
      version: 2,
      storage: quietStorage(),
      migrate: (old) => {
        const was = old as TrainState;
        return { ...was, settings: { ...was.settings, batch: was.settings?.batch === 6 ? 0 : (was.settings?.batch ?? 0) } };
      },
      merge: (saved, now) => {
        const was = (saved ?? {}) as Partial<TrainState>;
        return { ...now, ...was, settings: { ...now.settings, ...was.settings } };
      },
    },
  ),
);
