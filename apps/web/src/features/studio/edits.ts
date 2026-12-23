import type { StudioDoc, StudioRegion, StudioTrack } from "@runo/shared";
import { bufferPeak, regionBuffer } from "./engine/assets";
import { clamp, findRegion, gainToDb, secondsPerBeat } from "./model";

const minLength = 0.0625;

export function accepts(track: StudioTrack, region: StudioRegion, from: StudioTrack) {
  if (track.id === from.id) return true;
  if (region.kind === "audio") return track.type === "audio";
  if (region.kind === "pattern") return false;
  return track.type === "instrument" || track.type === "sampler";
}

export function moveRegions(doc: StudioDoc, ids: string[], by: number, rows: number): StudioDoc {
  const picked = ids.flatMap((id) => findRegion(doc, id) ?? []);
  if (picked.length === 0) return doc;
  const shift = Math.max(by, -Math.min(...picked.map((p) => p.region.start)));
  const targets = new Map<string, string>();
  const fits = picked.every(({ track, region }) => {
    const to = doc.tracks[doc.tracks.indexOf(track) + rows];
    if (!to || !accepts(to, region, track)) return false;
    targets.set(region.id, to.id);
    return true;
  });
  const gone = new Set(ids);
  const placed = picked.map(({ track, region }) => ({ to: fits ? (targets.get(region.id) as string) : track.id, region: { ...region, start: region.start + shift } }));
  return {
    ...doc,
    tracks: doc.tracks.map((t) => {
      const added = placed.filter((p) => p.to === t.id).map((p) => p.region);
      if (added.length === 0 && !t.regions.some((r) => gone.has(r.id))) return t;
      return { ...t, regions: [...t.regions.filter((r) => !gone.has(r.id)), ...added] };
    }),
  };
}

const unit = (region: StudioRegion, spb: number) => (region.kind === "audio" ? spb : 1);

export function contentLimit(region: StudioRegion, spb: number) {
  if (region.kind !== "audio") return Infinity;
  const buffer = regionBuffer(region);
  return buffer ? Math.max(minLength, (buffer.duration - region.offset) / spb) : region.loop || region.length;
}

export function trimStart(region: StudioRegion, to: number, spb: number): StudioRegion {
  if (region.loop) return region;
  const k = unit(region, spb);
  const lowest = region.kind === "audio" ? Math.max(0, region.start - region.offset / k) : 0;
  const start = clamp(to, lowest, region.start + region.length - minLength);
  const by = start - region.start;
  const offset = region.offset + by * k;
  const next = { ...region, start, length: region.length - by, fadeIn: Math.min(region.fadeIn, region.length - by) };
  if (offset >= 0) return { ...next, offset };
  if (region.kind === "pattern") return { ...next, offset: 0 };
  return { ...next, offset: 0, notes: region.notes.map((n) => ({ ...n, start: n.start - offset })) };
}

export function trimEnd(region: StudioRegion, to: number, spb: number): StudioRegion {
  const wanted = Math.max(minLength, to - region.start);
  if (region.loop) return wanted <= region.loop ? { ...region, length: wanted, loop: 0 } : { ...region, length: wanted };
  const length = Math.min(wanted, contentLimit(region, spb));
  return { ...region, length, fadeOut: Math.min(region.fadeOut, length) };
}

export function loopTo(region: StudioRegion, to: number): StudioRegion {
  const span = region.loop || region.length;
  const length = Math.max(minLength, to - region.start);
  return { ...region, length, loop: region.kind === "pattern" || length <= span + 1e-6 ? 0 : span };
}

export function withSpeed(region: StudioRegion, rate: number): StudioRegion {
  const next = clamp(rate, 0.25, 4);
  const k = region.rate / next;
  return { ...region, rate: next, offset: region.offset * k, length: region.length * k, loop: region.loop * k, fadeIn: region.fadeIn * k, fadeOut: region.fadeOut * k };
}

export function withPitch(region: StudioRegion, semitones: number): StudioRegion {
  if (region.kind === "audio") return { ...region, semitones: clamp(semitones, -24, 24) };
  return region;
}

export function transposed(region: StudioRegion, by: number, only?: Set<string>): StudioRegion {
  return { ...region, notes: region.notes.map((n) => (!only || only.has(n.id) ? { ...n, pitch: clamp(n.pitch + by, 0, 127) } : n)) };
}

export function flipped(region: StudioRegion, spb: number): StudioRegion {
  const buffer = regionBuffer(region);
  if (!buffer) return region;
  const used = (region.loop || region.length) * spb;
  return { ...region, reversed: !region.reversed, offset: Math.max(0, buffer.duration - region.offset - used) };
}

export function normalized(region: StudioRegion, spb: number): StudioRegion {
  const buffer = regionBuffer(region);
  if (!buffer) return region;
  const peak = bufferPeak(buffer, region.offset, region.offset + (region.loop || region.length) * spb);
  return peak > 0.0001 ? { ...region, gain: clamp(-1 - gainToDb(peak), -24, 24) } : region;
}

export function guessTempo(region: StudioRegion) {
  const buffer = regionBuffer(region);
  if (!buffer) return null;
  const data = buffer.getChannelData(0);
  const hop = 512;
  const rate = buffer.sampleRate / hop;
  const flux: number[] = [];
  let previous = 0;
  let low = 0;
  for (let i = 0; i + hop <= Math.min(data.length, buffer.sampleRate * 120); i += hop) {
    let energy = 0;
    for (let k = 0; k < hop; k++) {
      const x = data[i + k] as number;
      low += 0.03 * (x - low);
      energy += low * low * 6 + (x - low) * (x - low);
    }
    const level = Math.log(1e-6 + energy);
    flux.push(Math.max(0, level - previous));
    previous = level;
  }
  const mean = flux.reduce((a, b) => a + b, 0) / Math.max(1, flux.length);
  const centered = flux.map((x) => x - mean);
  let best = 0;
  let bestBpm = 0;
  for (let bpm = 60; bpm <= 190; bpm += 0.25) {
    const lag = (60 / bpm) * rate;
    let score = 0;
    for (const m of [1, 2, 4]) {
      const at = lag * m;
      const whole = Math.floor(at);
      const f = at - whole;
      let sum = 0;
      for (let i = 0; i + whole + 1 < centered.length; i++) sum += (centered[i] as number) * ((centered[i + whole] as number) * (1 - f) + (centered[i + whole + 1] as number) * f);
      score += sum / Math.max(1, centered.length - whole);
    }
    score *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 118) / 0.7, 2));
    if (score > best) {
      best = score;
      bestBpm = bpm;
    }
  }
  if (!bestBpm) return null;
  const whole = Math.round(bestBpm);
  return Math.abs(whole - bestBpm) <= 0.5 ? whole : bestBpm;
}

export const beatSpan = (region: StudioRegion, doc: StudioDoc) => (region.kind === "audio" ? region.length * secondsPerBeat(doc.bpm) : region.length);
