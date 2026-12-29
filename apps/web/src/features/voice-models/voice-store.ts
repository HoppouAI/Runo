import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultVoiceSettings, isVocalStem, VoiceSettings, type CreateMode, type Song, type VoiceSource } from "@runo/shared";
import { quietStorage } from "@/lib/quiet-storage";

export type VoiceAudio = { songId: string; title: string; artSeed: string; duration: number };

type Fields = {
  mode: CreateMode;
  voiceId: string | null;
  audio: VoiceAudio | null;
  source: VoiceSource;
  music: boolean;
  leadOnly: boolean;
  dry: boolean;
  settings: VoiceSettings;
  title: string;
  open: boolean;
  panel: "songs" | "voices" | "training";
};

type VoiceState = Fields & {
  set: (patch: Partial<Fields>) => void;
  tweak: (patch: Partial<VoiceSettings>) => void;
  attach: (song: Song, source?: VoiceSource) => void;
  redo: (song: Song) => void;
  reset: () => void;
};

const blank = { audio: null, source: "song", music: true, leadOnly: false, dry: false, settings: defaultVoiceSettings, title: "" } satisfies Partial<Fields>;

export const sourceOf = (song: Pick<Song, "kind" | "track">): VoiceSource => (song.kind === "stem" && isVocalStem(song.track) ? "vocals" : "song");

const audioFrom = (song: Song): VoiceAudio => ({ songId: song.id, title: song.title, artSeed: song.artSeed, duration: song.duration });

type Saved = { voice?: { id?: string }; source?: VoiceSource; music?: boolean; leadOnly?: boolean; dry?: boolean; settings?: unknown };

function savedOn(song: Song): Saved {
  try {
    return JSON.parse(song.requestJson) as Saved;
  } catch {
    return {};
  }
}

export function keptSettings<T extends { settings: VoiceSettings }>(saved: unknown, now: T): T {
  const old = (saved ?? {}) as Partial<T>;
  return { ...now, ...old, settings: { ...defaultVoiceSettings, ...old.settings } };
}

export const useVoiceStore = create<VoiceState>()(
  persist(
    (set) => ({
      mode: "simple",
      voiceId: null,
      open: true,
      panel: "songs",
      ...blank,
      set: (patch) => set(patch),
      tweak: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      attach: (song, source = sourceOf(song)) => set({ audio: audioFrom(song), source }),
      redo: (song) => {
        const saved = savedOn(song);
        const settings = VoiceSettings.safeParse(saved.settings);
        if (!song.parentId) return;
        set((s) => ({
          audio: { songId: song.parentId as string, title: song.title, artSeed: song.artSeed, duration: song.duration },
          voiceId: saved.voice?.id ?? s.voiceId,
          source: saved.source === "vocals" ? "vocals" : "song",
          music: saved.music !== false,
          leadOnly: saved.leadOnly === true,
          dry: saved.dry === true,
          settings: settings.success ? settings.data : defaultVoiceSettings,
          mode: "advanced",
        }));
      },
      reset: () => set(blank),
    }),
    { name: "runo-voice", version: 1, storage: quietStorage(), merge: keptSettings },
  ),
);

export const voiceDirty = (s: Fields) => !!s.audio || !!s.title || !s.music || s.leadOnly || s.dry || (Object.keys(defaultVoiceSettings) as (keyof VoiceSettings)[]).some((k) => s.settings[k] !== defaultVoiceSettings[k]);
