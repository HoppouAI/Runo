import { toF32Mono16k } from "../audio/ffmpeg";
import { alignText, alignTexts, readyAligner } from "../audio/lyric-ctc";
import type { WhisperSegment } from "./whisper";

const leastLine = 0.01;
const leastSong = 0.03;

export async function withoutMadeUp(segments: WhisperSegment[], audioPath: string, signal?: AbortSignal): Promise<WhisperSegment[]> {
  const worded = segments.filter((s) => alignText(s.text));
  if (worded.length === 0 || !(await readyAligner())) return segments;
  const found = await alignTexts(await toF32Mono16k(audioPath), worded.map((s) => s.text), signal);
  signal?.throwIfAborted();
  const matches = (found?.lines ?? []).map((hit) => (hit ? Math.exp(hit.score) : null));
  const scored = matches.filter((m) => m !== null);
  if (scored.length === 0) return segments;
  if (scored.reduce((sum, m) => sum + m, 0) / scored.length < leastSong) return [];
  return worded.filter((_, i) => (matches[i] ?? 1) >= leastLine);
}
