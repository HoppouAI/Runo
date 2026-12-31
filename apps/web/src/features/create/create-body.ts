import { joinLimits, mashupCuts, type CreateRequestInput } from "@runo/shared";
import { hasChords } from "@/features/score/use-score";
import type { CreateAudioMode } from "./audio-mode";
import type { CreateState } from "./create-store";

type Around = { engine: "ace" | "yue2" | "flash"; audioMode: CreateAudioMode | null; voicePick: boolean };

export function createBody(s: CreateState, { engine, audioMode, voicePick }: Around): CreateRequestInput {
  const flash = engine === "flash";
  const yue2 = engine === "yue2" || flash;
  const flashCover = flash && audioMode === "cover";
  const yue2Score = yue2 ? s.yue2Abc.trim() : "";
  return {
    mode: s.mode,
    description: s.description,
    styles: s.styles,
    lyrics: s.lyrics,
    instrumental: s.instrumental,
    title: s.title,
    workspaceId: s.workspaceId,
    voiceId: yue2 ? null : s.voiceId,
    referenceSongId: (flash ? !s.audio && voicePick : !yue2) ? (s.reference?.songId ?? null) : null,
    vocalGender: s.vocalGender,
    weirdness: s.weirdness,
    styleInfluence: s.styleInfluence,
    audioInfluence: !flash ? s.audioInfluence : audioMode === "extend" || audioMode === "sample" || !s.audio ? s.keepInfluence : s.flashInfluence,
    duration: s.duration,
    bpm: flashCover ? (s.coverBpm ?? 0) : s.bpm,
    keyscale: s.keyscale,
    timesignature: s.timesignature,
    excludeStyles: s.excludeStyles,
    lora: yue2 && !flash ? null : s.lora,
    ditLora: flash ? s.ditLora : null,
    clips: s.clips ?? undefined,
    seed: s.seed,
    maxMode: s.maxMode,
    guidance: s.audio || yue2 ? null : s.guidance,
    yue2: { cot: yue2Score ? (hasChords(yue2Score) ? "full" : "melody") : s.audio ? s.yue2Cover : s.yue2Cot, steps: s.yue2Steps, abc: yue2Score, stream: s.yue2Stream, writer: s.yue2Writer, scoreInfluence: s.yue2ScoreInfluence, arrange: s.yue2Arrange, lyricFit: s.yue2Fit, evenBars: s.yue2EvenBars, keepSections: s.yue2Keep, musicGuidance: s.yue2MusicGuidance, lyricsGuidance: s.yue2LyricsGuidance },
    flash: { sampler: null, score: s.flashScore, melodyOnly: s.flashMelodyOnly, keepStyle: s.flashKeepStyle, skipScore: s.flashSkipScore, remix: s.flashRemix, remixInfluence: s.flashRemixInfluence, remixLyrics: s.flashRemixLyrics, remixNoScore: audioMode === "mashup" ? !s.flashMashupScore : s.flashRemixNoScore, remixSinger: s.flashRemixSinger, originalBpm: flashCover && s.coverBpm === null, dehiss: s.flashDehiss },
    cover: !yue2 && (audioMode === "cover" || audioMode === "cover-v2") ? s.cover : undefined,
    audio:
      s.audio && audioMode
        ? { source: { songId: s.audio.songId, uploadId: null }, mode: audioMode, rangeStart: s.audio.rangeStart, rangeEnd: s.audio.rangeEnd, extendBy: s.audio.extendBy, placement: s.audio.placement ?? "loop", order: s.audio.order ?? "after", influence: s.audio.influence ?? 100, joinSongId: yue2 ? null : (s.audio.joinSongId ?? null), bridge: s.audio.bridge ?? joinLimits.bridgeDefault, parts: audioMode === "mashup" ? mashupCuts(s.audio.mashup ?? [], s.duration).map((c) => ({ songId: c.song.songId, start: c.start, end: c.end })) : [] }
        : null,
  };
}
