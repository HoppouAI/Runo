import { create } from "zustand";
import { persist } from "zustand/middleware";
import { quietStorage } from "@/lib/quiet-storage";
import { coverOptionsDefault, flashHearsInfluence, loraScaleDefault, yue2DualDefaults, loraScaleMax, sampleLimits, type AudioMode, type CoverGoal, type CoverOptions, type CoverV3Order, type CreateMode, type FlashDehiss, type LoraPick, type SamplePlacement, type Song, type TimedLine, type VocalGender, type Yue2Arrangement, type Yue2Cot, type Yue2LyricFit, type Yue2ScoreMode } from "@runo/shared";

export type MashupSong = { songId: string; title: string; artSeed: string; duration: number; bpm: number; lyrics: string; instrumental: boolean; sections?: number[]; timed?: TimedLine[] | null };

export function mashupSong(song: Song): MashupSong {
  return { songId: song.id, title: song.title, artSeed: song.artSeed, duration: song.duration, bpm: song.bpm, lyrics: song.lyrics, instrumental: song.instrumental };
}

export type AudioSelection = { songId: string; mode: AudioMode; goal?: CoverGoal; placement?: SamplePlacement; order?: CoverV3Order; influence?: number; title: string; duration: number; rangeStart: number; rangeEnd: number; extendBy: number; joinSongId?: string | null; joinTitle?: string; bridge?: number; mashup?: MashupSong[] } | null;

export type SoundReference = { songId: string; title: string; artSeed: string } | null;

export type CardKey = "lyrics" | "styles" | "description" | "more";

type Fields = {
  mode: CreateMode;
  description: string;
  styles: string;
  lyrics: string;
  instrumental: boolean;
  title: string;
  writtenTitle: string;
  workspaceId: string;
  voiceId: string | null;
  reference: SoundReference;
  vocalGender: VocalGender;
  weirdness: number;
  styleInfluence: number;
  audioInfluence: number;
  flashInfluence: number;
  keepInfluence: number;
  duration: number;
  bpm: number;
  coverBpm: number | null;
  keyscale: string;
  timesignature: string;
  excludeStyles: string;
  audio: AudioSelection;
  lora: LoraPick | null;
  ditLora: LoraPick | null;
  clips: number | null;
  seed: number;
  maxMode: boolean;
  guidance: number | null;
  yue2Cot: Yue2Cot | null;
  yue2Steps: number | null;
  yue2Abc: string;
  yue2Cover: Yue2ScoreMode;
  yue2Arrange: Yue2Arrangement;
  yue2Fit: Yue2LyricFit;
  yue2EvenBars: boolean;
  yue2Keep: number;
  yue2Stream: boolean;
  yue2Writer: boolean;
  yue2ScoreInfluence: number;
  yue2MusicGuidance: number;
  yue2LyricsGuidance: number;
  flashScore: boolean | null;
  flashMelodyOnly: boolean;
  flashKeepStyle: boolean;
  flashSkipScore: boolean;
  flashRemix: boolean;
  flashRemixInfluence: number;
  flashRemixLyrics: boolean;
  flashRemixNoScore: boolean;
  flashRemixSinger: boolean;
  flashMashupScore: boolean;
  flashDehiss: FlashDehiss | null;
  cover: CoverOptions;
};

export type OptionsView = "simple" | "advanced";

type Layout = {
  heights: Record<CardKey, number>;
  collapsed: Record<CardKey, boolean>;
  optionsView: OptionsView;
};

export type CreateState = Fields &
  Layout & {
    set: (patch: Partial<Fields>) => void;
    setHeight: (key: CardKey, height: number) => void;
    toggleCard: (key: CardKey) => void;
    setOptionsView: (view: OptionsView) => void;
    prefill: (song: Song) => void;
    attachAudio: (song: Song, mode: AudioMode, keepText?: boolean) => void;
    resetOptions: () => void;
    reset: () => void;
  };

const blankFields: Fields = {
  mode: "advanced",
  description: "",
  styles: "",
  lyrics: "",
  instrumental: false,
  title: "",
  writtenTitle: "",
  workspaceId: "default",
  voiceId: null,
  reference: null,
  vocalGender: "any",
  weirdness: 50,
  styleInfluence: 50,
  audioInfluence: 25,
  flashInfluence: flashHearsInfluence,
  keepInfluence: 0,
  duration: 0,
  bpm: 0,
  coverBpm: null,
  keyscale: "",
  timesignature: "",
  excludeStyles: "",
  audio: null,
  lora: null,
  ditLora: null,
  clips: null,
  seed: -1,
  maxMode: false,
  guidance: null,
  yue2Cot: null,
  yue2Steps: null,
  yue2Abc: "",
  yue2Cover: "full",
  yue2Arrange: "original",
  yue2Fit: "fit",
  yue2EvenBars: true,
  yue2Keep: 2,
  yue2Stream: true,
  yue2Writer: true,
  yue2ScoreInfluence: 100,
  yue2MusicGuidance: yue2DualDefaults.music,
  yue2LyricsGuidance: yue2DualDefaults.lyrics,
  flashScore: null,
  flashMelodyOnly: false,
  flashKeepStyle: false,
  flashSkipScore: false,
  flashRemix: false,
  flashRemixInfluence: 50,
  flashRemixLyrics: false,
  flashRemixNoScore: false,
  flashRemixSinger: false,
  flashMashupScore: false,
  flashDehiss: null,
  cover: coverOptionsDefault,
};

export function loraFromSong(song: Song): LoraPick | null {
  try {
    const request = JSON.parse(song.requestJson) as { adapter?: unknown; adapter_scale?: unknown; lora?: unknown; lora_scale?: unknown; reference_lora?: unknown };
    if (request.reference_lora === true) return null;
    const id = typeof request.adapter === "string" && request.adapter ? request.adapter : typeof request.lora === "string" ? request.lora : "";
    if (!id) return null;
    return pickOf(id, id === request.adapter ? request.adapter_scale : request.lora_scale);
  } catch {
    return null;
  }
}

export function ditLoraFromSong(song: Song): LoraPick | null {
  try {
    const request = JSON.parse(song.requestJson) as { dit_lora?: unknown; dit_lora_scale?: unknown };
    return typeof request.dit_lora === "string" && request.dit_lora ? pickOf(request.dit_lora, request.dit_lora_scale) : null;
  } catch {
    return null;
  }
}

function pickOf(id: string, scale: unknown): LoraPick {
  const raw = typeof scale === "number" ? Math.round(scale * 100) : loraScaleDefault;
  return { id, scale: Math.min(loraScaleMax, Math.max(0, raw)) };
}

export function typedTitle(s: Pick<Fields, "title" | "writtenTitle">) {
  return s.title === s.writtenTitle ? "" : s.title;
}

const defaultLayout: Layout = {
  heights: { lyrics: 360, styles: 100, description: 100, more: 0 },
  collapsed: { lyrics: false, styles: false, description: false, more: true },
  optionsView: "simple",
};

export const makeCreateStore = (name: string, heights: Partial<Layout["heights"]> = {}) => create<CreateState>()(
  persist(
    (set) => ({
      ...blankFields,
      ...defaultLayout,
      heights: { ...defaultLayout.heights, ...heights },
      set: (patch) => set(patch),
      setHeight: (key, height) => set((s) => ({ heights: { ...s.heights, [key]: height } })),
      toggleCard: (key) => set((s) => ({ collapsed: { ...s.collapsed, [key]: !s.collapsed[key] } })),
      setOptionsView: (optionsView) => set({ optionsView }),
      prefill: (song) =>
        set({
          mode: "advanced",
          styles: song.caption.slice(0, 1000),
          lyrics: song.instrumental ? "" : song.lyrics,
          instrumental: song.instrumental,
          title: "",
          workspaceId: song.workspaceId,
          lora: loraFromSong(song),
          ditLora: ditLoraFromSong(song),
        }),
      attachAudio: (song, mode, keepText = false) =>
        mode === "sample"
          ? set((s) => ({ title: typedTitle(s), audio: { songId: song.id, mode, placement: "loop", title: song.title, duration: song.duration, rangeStart: 0, rangeEnd: Math.min(song.duration, sampleLimits.pick), extendBy: 60 }, mode: "advanced", audioInfluence: 60, yue2Abc: "" }))
          : set((s) => ({
              title: typedTitle(s),
              audio: { songId: song.id, mode, goal: "restyle", title: song.title, duration: song.duration, rangeStart: 0, rangeEnd: song.duration, extendBy: 60, ...(mode === "mashup" ? { mashup: [mashupSong(song)] } : {}) },
              mode: "advanced",
              coverBpm: s.coverBpm === 0 || s.audio?.songId === song.id ? s.coverBpm : null,
              ...(keepText ? {} : { styles: song.caption.slice(0, 1000), lyrics: song.instrumental ? "" : song.lyrics, instrumental: song.instrumental }),
              yue2Abc: "",
            })),
      resetOptions: () => set({ vocalGender: "any", weirdness: 50, styleInfluence: 50, audioInfluence: 25, flashInfluence: flashHearsInfluence, keepInfluence: 0, duration: 0, bpm: 0, coverBpm: null, keyscale: "", timesignature: "", excludeStyles: "", lora: null, ditLora: null, clips: null, seed: -1, maxMode: false, guidance: null, yue2Cot: null, yue2Steps: null, yue2Stream: true, yue2Writer: true, yue2ScoreInfluence: 100, yue2MusicGuidance: yue2DualDefaults.music, yue2LyricsGuidance: yue2DualDefaults.lyrics, flashScore: null, flashMelodyOnly: false, flashKeepStyle: false, flashSkipScore: false, flashRemix: false, flashRemixInfluence: 50, flashRemixLyrics: false, flashRemixNoScore: false, flashRemixSinger: false, flashMashupScore: false, flashDehiss: null, cover: coverOptionsDefault }),
      reset: () => set((s) => ({ ...blankFields, mode: s.mode, workspaceId: s.workspaceId })),
    }),
    {
      name,
      storage: quietStorage(),
      version: 2,
      migrate: (saved, version) => (version < 1 ? { ...(saved as object), yue2Cover: "full" } : saved) as CreateState,
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<CreateState>;
        return { ...current, ...s, cover: { ...coverOptionsDefault, ...s.cover } };
      },
    },
  ),
);

export const useCreateStore = makeCreateStore("runo-create");

export const modeTabs: { value: CreateMode; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
];

export function isDirty(s: Fields) {
  return (
    s.description !== "" ||
    s.styles !== "" ||
    s.lyrics !== "" ||
    s.instrumental ||
    s.title !== "" ||
    s.audio !== null ||
    s.voiceId !== null ||
    s.reference !== null ||
    s.yue2Abc !== "" ||
    optionsDirty(s)
  );
}

export function coverDirty(c: CoverOptions) {
  return c.melody !== null || c.detail || c.pitch !== 0 || c.tempo !== null || c.guidance !== null || c.styleBoost !== null || c.blend !== null;
}

export function optionsDirty(s: Fields) {
  return (
    s.vocalGender !== "any" ||
    s.weirdness !== 50 ||
    s.styleInfluence !== 50 ||
    s.audioInfluence !== 25 ||
    s.flashInfluence !== flashHearsInfluence ||
    s.keepInfluence !== 0 ||
    s.duration !== 0 ||
    s.bpm !== 0 ||
    s.coverBpm !== null ||
    s.keyscale !== "" ||
    s.timesignature !== "" ||
    s.excludeStyles !== "" ||
    s.lora !== null ||
    s.ditLora !== null ||
    s.clips !== null ||
    s.seed >= 0 ||
    s.maxMode ||
    !s.yue2Stream ||
    !s.yue2Writer ||
    s.yue2ScoreInfluence !== 100 ||
    s.yue2MusicGuidance !== yue2DualDefaults.music ||
    s.yue2LyricsGuidance !== yue2DualDefaults.lyrics ||
    s.guidance !== null ||
    s.yue2Cot !== null ||
    s.yue2Steps !== null ||
    s.flashScore !== null ||
    s.flashMelodyOnly ||
    s.flashKeepStyle ||
    s.flashSkipScore ||
    s.flashRemix ||
    s.flashRemixLyrics ||
    s.flashRemixNoScore ||
    s.flashRemixSinger ||
    s.flashMashupScore ||
    s.flashDehiss !== null ||
    coverDirty(s.cover)
  );
}

export function advancedDirty(s: Fields, retentionShown = false) {
  const cover = retentionShown ? { ...s.cover, melody: null } : s.cover;
  return s.vocalGender !== "any" || s.bpm !== 0 || s.coverBpm !== null || s.keyscale !== "" || s.timesignature !== "" || s.lora !== null || s.ditLora !== null || s.clips !== null || s.seed >= 0 || s.guidance !== null || s.yue2Cot !== null || s.yue2Steps !== null || s.flashScore !== null || s.flashMelodyOnly || s.flashKeepStyle || s.flashSkipScore || s.flashRemix || s.flashRemixLyrics || s.flashRemixNoScore || s.flashRemixSinger || s.flashMashupScore || s.flashDehiss !== null || coverDirty(cover);
}
