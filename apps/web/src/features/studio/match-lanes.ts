import { atStrength, inSound, type StudioMatchRequest, type StudioMatchResult, type StudioPoint, type StudioRegion, type StudioTrack } from "@runo/shared";
import { assetBuffer } from "./engine/assets";
import { knobKey } from "./engine/automation";
import { secondsPerBeat, uid } from "./model";

type Piece = StudioMatchRequest["target"][number];
export type Recording = { region: StudioRegion; piece: Piece };
export type MatchPoint = { id: string; lane: string; effect: number; key: string; sound: number };

const rampSeconds = 0.08;

export function recorded(track: StudioTrack | undefined, bpm: number): Recording[] {
  const spb = secondsPerBeat(bpm);
  const clips = [...(track?.regions ?? [])].filter((r) => r.kind === "audio" && r.assetId).sort((a, b) => a.start - b.start);
  return clips.slice(0, 200).flatMap((region) => {
    const from = region.offset * region.rate;
    const whole = assetBuffer(region.assetId)?.duration ?? Infinity;
    const seconds = Math.min(region.length * spb * region.rate, whole - from);
    const assetId = region.assetId as string;
    if (region.reversed) return [{ region, piece: { assetId, from: 0, seconds: 0 } }];
    return seconds > 0.05 ? [{ region, piece: { assetId, from, seconds } }] : [];
  });
}

function beatOf(seconds: number, clips: Recording[], spb: number) {
  let past = 0;
  for (const { region, piece } of clips) {
    if (seconds < past + piece.seconds) return region.start + (seconds - past) / region.rate / spb;
    past += piece.seconds;
  }
  return null;
}

const valueOf = ({ effects }: StudioMatchResult, { effect, key, sound }: Omit<MatchPoint, "id" | "lane">, strength: number) => {
  const made = effects[effect];
  return made ? (atStrength({ params: inSound(made, sound), rest: made.rest }, strength)[key] ?? 0) : 0;
};

export function lanesOf(result: StudioMatchResult, ids: string[], clips: Recording[], bpm: number) {
  const lanes: Record<string, StudioPoint[]> = {};
  const points: MatchPoint[] = [];
  if (clips.some((c) => c.region.reversed)) return { lanes, points };
  const spb = secondsPerBeat(bpm);
  const half = rampSeconds / 2 / spb;
  result.effects.forEach((made, effect) => {
    for (const key of Object.keys(made.moves ?? {})) {
      const lane = knobKey(ids[effect] as string, key);
      result.parts.slice(1).forEach((part, i) => {
        const before = result.parts[i]?.sound ?? 0;
        const beat = beatOf(part.from, clips, spb);
        const pair = [before, part.sound].map((sound, side) => ({ beat: Math.max(0, (beat ?? 0) + (side ? half : -half)), sound, value: valueOf(result, { effect, key, sound }, 1) }));
        if (beat === null || pair[0]?.value === pair[1]?.value) return;
        for (const p of pair) {
          const id = uid();
          (lanes[lane] ??= []).push({ id, beat: p.beat, value: p.value });
          points.push({ id, lane, effect, key, sound: p.sound });
        }
      });
    }
  });
  return { lanes, points };
}

export function lanesAt(automation: StudioTrack["automation"], result: StudioMatchResult, points: MatchPoint[], strength: number) {
  const values = new Map(points.map((p) => [p.id, valueOf(result, p, strength)]));
  const touched = new Set(points.map((p) => p.lane));
  return Object.fromEntries(Object.entries(automation).map(([lane, list]) => [lane, touched.has(lane) ? list.map((p) => ({ ...p, value: values.get(p.id) ?? p.value })) : list]));
}

export function lanesFit(automation: StudioTrack["automation"], result: StudioMatchResult, points: MatchPoint[]) {
  const now = new Map([...new Set(points.map((p) => p.lane))].flatMap((lane) => (automation[lane] ?? []).map((p) => [p.id, p.value] as const)));
  if (now.size !== points.length) return () => false;
  return (strength: number) => points.every((p) => Math.abs((now.get(p.id) ?? NaN) - valueOf(result, p, strength)) < 0.051);
}
