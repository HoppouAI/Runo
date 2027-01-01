import { rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isTagLine, type Settings, type StudioHeardLine, type StudioLyricsResult, type StudioLyricsState, type SyncedLine } from "@runo/shared";
import type { LocalLlama } from "../assist/local";
import { toF32Mono16k } from "../audio/ffmpeg";
import { alignPcm, readyAligner } from "../audio/lyric-ctc";
import { paths } from "../config";
import { newId } from "../db/database";
import { formatLyrics, hasWords } from "../transcribe/gemini";
import { hearSlice } from "../transcribe/slice";

export type LyricsFiles = { clips: { path: string; from: number; seconds: number; gap: number }[]; title: string; lyrics: string; settings: Settings; local: LocalLlama };
type Work = StudioLyricsState & { userId: string; job: LyricsFiles | null; stop: AbortController; endedAt: number };
type Placed = { at: number; seconds: number; from: number };
type Say = (doing: string, progress: number) => void;

const rate = 16000;
const longestGap = 1.5;
const surest = 0.25;
const keepMs = 30 * 60 * 1000;
const maxMs = 15 * 60 * 1000;

async function join(clips: LyricsFiles["clips"]) {
  const sounds = new Map<string, Float32Array>();
  for (const path of new Set(clips.map((c) => c.path))) {
    const raw = await toF32Mono16k(path);
    sounds.set(path, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength - (raw.byteLength % 4))));
  }
  const parts: Float32Array[] = [];
  const placed: Placed[] = [];
  let length = 0;
  for (const { path, from, seconds, gap } of clips) {
    const quiet = Math.round(Math.min(gap, longestGap) * rate);
    const sound = (sounds.get(path) as Float32Array).subarray(Math.round(from * rate), Math.round((from + seconds) * rate));
    placed.push({ at: (length + quiet) / rate, seconds: sound.length / rate, from });
    parts.push(new Float32Array(quiet), sound);
    length += quiet + sound.length;
  }
  const all = new Float32Array(length);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return { all, placed };
}

function toWav(sound: Float32Array) {
  const wav = Buffer.alloc(44 + sound.length * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + sound.length * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return wav;
}

function backToClips(lines: SyncedLine[], placed: Placed[]): StudioHeardLine[] {
  return lines.flatMap((line) => {
    if (isTagLine(line.text)) return [];
    const clip = Math.max(0, placed.findLastIndex((p) => line.start >= p.at - 0.05));
    const { at, seconds, from } = placed[clip] as Placed;
    const inside = (time: number) => from + Math.max(0, Math.min(seconds, time - at));
    return [{ text: line.text.slice(0, 1000), clip, from: inside(line.start), to: inside(line.end) }];
  });
}

async function listen({ clips, title, lyrics, settings, local }: LyricsFiles, signal: AbortSignal, say: Say): Promise<StudioLyricsResult> {
  say("Reading the track", 0.05);
  const { all, placed } = await join(clips);
  signal.throwIfAborted();
  let text = lyrics.trim();
  if (!text) {
    say("Listening to the words", 0.15);
    const source = resolve(paths.tmp, `lyrics-${newId()}.wav`);
    await writeFile(source, toWav(all));
    try {
      const heard = await hearSlice({ settings, local, source, start: 0, end: all.length / rate, title, caption: "", signal });
      if (!heard) throw new Error("Nothing is set up to transcribe lyrics. Staff can pick it in Settings, under AI");
      if (!hasWords(heard)) throw new Error("No words were heard on that track");
      text = formatLyrics(heard);
    } finally {
      await rm(source, { force: true });
    }
  }
  signal.throwIfAborted();
  say("Timing every line", 0.75);
  if (!(await readyAligner())) return { text, lines: [], untimed: "missing" };
  const sync = await alignPcm(Buffer.from(all.buffer), text, signal);
  signal.throwIfAborted();
  const sure = sync !== null && sync.ditScore >= surest;
  return { text, lines: sure ? backToClips(sync.lines, placed) : [], untimed: sure ? "" : "unclear" };
}

let shared: StudioLyrics | null = null;
export const studioLyrics = () => (shared ??= new StudioLyrics());

class StudioLyrics {
  private items = new Map<string, Work>();
  private going = false;

  constructor() {
    setInterval(() => {
      for (const item of this.items.values()) if (item.endedAt && Date.now() - item.endedAt > keepMs) this.items.delete(item.id);
    }, 60 * 1000).unref();
  }

  busy(userId: string) {
    return [...this.items.values()].some((w) => w.userId === userId && !w.endedAt);
  }

  start(userId: string, job: LyricsFiles) {
    const item: Work = { id: newId(), userId, job, stop: new AbortController(), endedAt: 0, stage: "waiting", doing: "", progress: 0, error: "", result: null };
    this.items.set(item.id, item);
    void this.next();
    return this.stateOf(item);
  }

  private stateOf = ({ id, stage, doing, progress, error, result }: Work): StudioLyricsState => ({ id, stage, doing, progress, error, result });

  state(id: string, userId: string) {
    const item = this.items.get(id);
    return item?.userId === userId ? this.stateOf(item) : null;
  }

  drop(id: string, userId: string) {
    const item = this.items.get(id);
    if (item?.userId !== userId) return;
    this.items.delete(id);
    item.stop.abort();
  }

  private async next() {
    const item = [...this.items.values()].find((w) => w.stage === "waiting");
    if (!item?.job || this.going) return;
    this.going = true;
    item.stage = "running";
    const signal = AbortSignal.any([item.stop.signal, AbortSignal.timeout(maxMs)]);
    try {
      const result = await listen(item.job, signal, (doing, progress) => Object.assign(item, { doing, progress }));
      Object.assign(item, { stage: "done", progress: 1, result });
    } catch (err) {
      const error = signal.aborted ? "The transcription took too long" : err instanceof Error ? err.message : "The lyrics could not be transcribed";
      if (!item.stop.signal.aborted) console.error(`transcribing a studio track failed: ${error}`);
      Object.assign(item, { stage: "failed", error });
    } finally {
      Object.assign(item, { endedAt: Date.now(), job: null });
      this.going = false;
      void this.next();
    }
  }
}
