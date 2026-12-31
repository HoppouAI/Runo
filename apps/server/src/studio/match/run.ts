import type { StudioMatchRequest, StudioMatchResult } from "@runo/shared";
import { availableParallelism } from "node:os";
import { toFloatWav } from "../../audio/ffmpeg";
import { parseFloatWav } from "../float-wav";
import { effectsOf } from "./chain";
import { average, clipSeconds, letGo, listenTo } from "./ears";
import { helpers } from "./hands";
import { bandCenters, measure, rate, usableBands, type Stereo } from "./measure";
import { busiest, cutOut, lagBetween, lowPass } from "./pieces";
import { quick } from "./quick";
import { scoreFor, search, type Vectors } from "./search";
import { tuningLike } from "./tuning";

type Piece = { path: string; from: number; seconds: number };
export type MatchFiles = Pick<StudioMatchRequest, "bpm" | "tune" | "notes"> & { reference: Piece[]; target: Piece[]; engine: string; models: string; rounds?: number };

const pieceSeconds = 5.5;
const shortest = 3;
const sameTake = 0.5;
const otherVoice = 0.3;
const wholeSeconds = 240;
const tunedSeconds = 60;
const mostLimited = 6;
const hands = Math.max(2, Math.min(24, Math.floor(availableParallelism() * 0.6)));
const highest = (sound: Stereo) => sound.reduce((top, d) => d.reduce((most, x) => Math.max(most, Math.abs(x)), top), 0);

async function read(pieces: Piece[]): Promise<Stereo> {
  const files = new Map<string, Stereo>();
  for (const path of new Set(pieces.map((p) => p.path))) {
    const { channels } = parseFloatWav(await toFloatWav(path));
    const left = channels[0] ?? new Float32Array(1);
    files.set(path, [left, channels[1] ?? left]);
  }
  const parts = pieces.map(({ path, from, seconds }) => (files.get(path) as Stereo).map((c) => c.subarray(Math.round(from * rate), seconds > 0 ? Math.round((from + seconds) * rate) : undefined)) as Stereo);
  if (parts.length === 1) return parts[0] as Stereo;
  const total = parts.reduce((sum, [left]) => sum + left.length, 0);
  const out: Stereo = [new Float32Array(total), new Float32Array(total)];
  let at = 0;
  for (const [left, right] of parts) {
    out[0].set(left, at);
    out[1].set(right, at);
    at += left.length;
  }
  return out;
}

type Crew = ReturnType<typeof helpers>;

async function tuningOf(crew: Crew, ref: Stereo, own: Stereo, notes: boolean[] | null, together: boolean) {
  const part = (sound: Stereo) => (clipSeconds(sound) > tunedSeconds ? cutOut(sound, busiest(sound, tunedSeconds / 5, 5)) : sound);
  const [heard, sung] = await Promise.all([crew.sung(part(ref)), crew.sung(part(own))]);
  return heard && sung ? tuningLike(heard, sung, notes, together) : null;
}

export async function match(files: MatchFiles, say: (doing: string, progress: number) => void) {
  const crew = helpers(hands);
  try {
    return await matchWith(crew, files, say);
  } finally {
    crew.stop();
    if (files.engine) await letGo(files.engine);
  }
}

async function matchWith(crew: Crew, { reference, target, bpm, tune, notes, engine, models, rounds }: MatchFiles, say: (doing: string, progress: number) => void) {
  say("Reading the audio", 0.01);
  const [ref, all] = await Promise.all([read(reference), read(target)]);
  if (clipSeconds(ref) < shortest) throw new Error("The reference is too short, use at least a few seconds of singing");
  if (clipSeconds(all) < shortest) throw new Error("That track is too short to match, it needs at least a few seconds of singing");
  const lag = lagBetween(all, ref);
  const together = lag.like > sameTake;
  const tuned = tune
    ? tuningOf(crew, ref, all, notes, together).catch((err: unknown) => {
        console.error("the tuning could not be read:", err);
        return null;
      })
    : null;
  const spans = busiest(all, pieceSeconds, 2);
  const source = cutOut(all, spans);
  const goal = cutOut(ref, together ? spans : busiest(ref, pieceSeconds, 4), together ? lag.seconds : 0);
  const [fullRef, fullOwn] = [measure(goal), measure(source)];
  if (Math.max(...fullRef.tone) < -80) throw new Error("The reference is silent");
  if (Math.max(...fullOwn.tone) < -80) throw new Error("That track is silent");

  const [bandsRef, bandsOwn] = [usableBands(fullRef), usableBands(fullOwn)];
  const bands = Math.min(bandsRef, bandsOwn);
  const top = bandCenters[bands - 1] as number;
  let vectors: Vectors | null = null;
  if (engine) {
    const length = Math.min(clipSeconds(source), clipSeconds(ref));
    const clips = together ? [goal] : busiest(ref, length, 3).map((s) => cutOut(ref, [s]));
    vectors = await listenTo(engine, models, clips.map((c) => (bandsOwn < bandsRef ? lowPass(c, top) : c)), true).then(average, () => null);
  }

  crew.ready({ source, bands, engine: vectors ? engine : "", models, clip: bandsRef < bandsOwn ? top : 0 });
  const dry = measure(source, bands);
  const heard = measure(goal, bands);
  const want = together ? heard : { ...heard, tone: heard.tone.map((t, i) => (dry.tone[i] as number) + (t - (dry.tone[i] as number)) * otherVoice) };
  const { start, best } = await search({ want, loud: dry.loud, together, bpm, vectors, ...(rounds === undefined ? {} : { rounds }) }, { attempt: crew.attempt, say });
  say("Setting the level", 0.97);
  const chain = (level: number, peaks = false) => effectsOf(best.settings, { loud: dry.loud, bpm, level, peaks });
  const peak = highest(quick(clipSeconds(all) > wholeSeconds ? cutOut(all, busiest(all, 30, wholeSeconds / 30)) : all, chain(0)));
  const room = -1.5 - 20 * Math.log10(Math.max(1e-4, peak));
  const level = Math.min(dry.loud - best.sound.loud, room + mostLimited);
  const result: StudioMatchResult = {
    effects: chain(level, level > room),
    tune: await tuned,
    before: scoreFor(start),
    after: scoreFor(best),
    together,
    listened: !!vectors,
    emptyAbove: bandsOwn < bandsRef - 1 ? Math.round(top / 100) * 100 : 0,
  };
  return { result, start, best, bands, lag };
}
