import type { StudioDoc, StudioRegion, StudioTake } from "@runo/shared";
import { newRegion, regionEnd, uid } from "./model";

const maxTakes = 100;

export const takeName = (take: StudioTake, index: number) => take.name || `Take ${index + 1}`;

const newTake = (region: StudioRegion): StudioTake => ({ id: uid(), name: "", assetId: region.assetId as string, offset: region.offset, sung: region.sung });

export function switchTake(region: StudioRegion, id: string): StudioRegion {
  const next = region.takes.find((t) => t.id === id);
  const old = region.takes.find((t) => t.id === region.take);
  if (!next || next === old) return region;
  const trimmed = old ? region.offset - old.offset : 0;
  return { ...region, take: id, assetId: next.assetId, offset: Math.max(0, next.offset + trimmed), sung: next.sung, takes: region.takes.map((t) => (t === old ? { ...t, sung: region.sung } : t)) };
}

export const onlyTake = (region: StudioRegion): StudioRegion => ({ ...region, takes: [], take: "" });

export function removeTake(region: StudioRegion, id: string): StudioRegion {
  const takes = region.takes.filter((t) => t.id !== id);
  const at = region.takes.findIndex((t) => t.id === id);
  const next = takes[Math.min(at, takes.length - 1)];
  const kept = id === region.take && next ? switchTake(region, next.id) : region;
  return takes.length > 1 ? { ...kept, takes: kept.takes.filter((t) => t.id !== id) } : onlyTake(kept);
}

const plain = (r: StudioRegion) => r.kind === "audio" && !!r.assetId && !r.loop && r.rate === 1 && r.semitones === 0 && !r.reversed;

export function stackTakes(old: StudioRegion[], made: StudioRegion, spb: number): StudioRegion {
  const under = old.find((r) => plain(r) && r.start <= made.start + 0.02 && regionEnd(r) > made.start + 0.1);
  if (!under) return made;
  const inUse = under.takes.find((t) => t.id === under.take);
  const earlier = inUse ? under.takes : [newTake(under)];
  const shift = Math.max(0, made.start - under.start) * spb + (inUse ? under.offset - inUse.offset : 0);
  const fresh = made.takes.length > 0 ? made.takes : [newTake(made)];
  const takes = [...earlier.map((t) => ({ ...t, offset: Math.max(0, t.offset + shift), sung: t === inUse ? under.sung : t.sung })), ...fresh].slice(-maxTakes);
  return { ...made, name: under.name, gain: under.gain, takes, take: made.take || (fresh[0]?.id ?? "") };
}

type Recorded = { name: string; assetId: string; start: number; length: number };

export function recordedRegion({ name, assetId, start, length }: Recorded, cycle: StudioDoc["cycle"], spb: number): StudioRegion {
  const whole = newRegion({ kind: "audio", name, start, length, assetId });
  const lap = cycle.end - cycle.start;
  const first = cycle.end - start;
  if (!cycle.on || lap <= 0.05 || first <= 0 || length <= first + 0.05) return whole;
  const laps = Math.ceil((length - first) / lap);
  const takes = Array.from({ length: laps }, (_, i) => newTake({ ...whole, offset: (first + i * lap) * spb }));
  const late = start > cycle.start + 0.02;
  if (late && length - first < lap * 0.95) return { ...whole, length: first };
  if (!late) takes.unshift(newTake({ ...whole, offset: Math.max(0, cycle.start - start) * spb }));
  const last = length - first - (laps - 1) * lap;
  if (last < lap * 0.25 && takes.length > 1) takes.pop();
  const kept = takes.slice(-maxTakes);
  const chosen = kept[kept.length - 1] as StudioTake;
  const region = { ...whole, start: cycle.start, length: lap, offset: chosen.offset };
  return kept.length > 1 ? { ...region, takes: kept, take: chosen.id } : region;
}
