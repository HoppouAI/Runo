import type { StudioDoc, StudioRegion, StudioTrack } from "@runo/shared";
import { dbToGain, regionEnd, secondsPerBeat } from "../model";
import { assetBuffer, regionBuffer } from "./assets";
import { drumBuffer, drumRows, type DrumKey } from "./drums";
import { gainNode } from "./fx-core";
import { startVoice, type Voice } from "./instruments";

export type NoteEvent = { beat: number; length: number; pitch: number; velocity: number; drum?: DrumKey };
export type Handle = Voice & { start: number; end: number };

export const padPitch = 36;
export const stepsPerBeat = 4;

export function patternBeats(track: StudioTrack, region: StudioRegion, beatsPerBar: number) {
  return (track.patterns[region.pattern]?.bars ?? 1) * beatsPerBar;
}

export function regionEvents(track: StudioTrack, region: StudioRegion, beatsPerBar: number, from: number, to: number, held = false): NoteEvent[] {
  const events: NoteEvent[] = [];
  const end = regionEnd(region);
  if (region.kind === "pattern") {
    const pattern = track.patterns[region.pattern];
    if (!pattern) return events;
    const span = pattern.bars * beatsPerBar;
    const origin = region.start - region.offset;
    const count = span * stepsPerBeat;
    for (let cycle = Math.max(0, Math.floor((from - origin) / span) - 1); origin + cycle * span < Math.min(to, end); cycle++) {
      for (const { key } of drumRows) {
        const steps = pattern.steps[key];
        if (!steps) continue;
        for (let i = 0; i < count; i++) {
          const velocity = steps[i] ?? 0;
          if (velocity <= 0) continue;
          const beat = origin + cycle * span + (i + (i % 2 ? track.swing / 3 : 0)) / stepsPerBeat;
          if (beat >= from && beat < to && beat >= region.start - 1e-6 && beat < end) events.push({ beat, length: 1 / stepsPerBeat, pitch: 0, velocity, drum: key });
        }
      }
    }
    return events;
  }
  const span = region.loop || region.length;
  const first = region.loop ? Math.max(0, Math.floor((from - region.start) / span) - 1) : 0;
  for (let k = first; region.start + k * span < Math.min(to, end); k++) {
    const base = region.start + k * span;
    const limit = Math.min(end, base + span);
    for (const note of region.notes) {
      if (note.start < region.offset - 1e-6 || note.start >= region.offset + span - 1e-6) continue;
      const beat = base + note.start - region.offset;
      const stop = Math.min(limit, beat + note.length);
      if (beat >= limit) continue;
      if (beat >= from && beat < to) events.push({ beat, length: stop - beat, pitch: note.pitch, velocity: note.velocity });
      else if (held && beat < from && stop > from + 0.1) events.push({ beat: from, length: stop - from, pitch: note.pitch, velocity: note.velocity });
    }
    if (!region.loop) break;
  }
  return events;
}

export function playSample(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, time: number, options: { gain: number; rate?: number; from?: number; length?: number }): Handle {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = options.rate ?? 1;
  const g = gainNode(ctx, options.gain);
  source.connect(g).connect(out);
  const from = options.from ?? 0;
  const length = options.length ?? buffer.duration - from;
  source.start(time, from, length);
  source.onended = () => g.disconnect();
  const end = time + length / (options.rate ?? 1);
  return {
    start: time,
    end,
    stop: (at) => {
      g.gain.setTargetAtTime(0, at, 0.008);
      source.stop(at + 0.05);
    },
    kill: () => {
      source.stop();
      g.disconnect();
    },
  };
}

export function playNote(ctx: BaseAudioContext, out: AudioNode, track: StudioTrack, pitch: number, velocity: number, time: number, drum?: DrumKey): Handle | null {
  if (track.type === "drums") {
    const key = drum ?? drumRows[drumRows.length - 1 - ((((pitch - padPitch) % drumRows.length) + drumRows.length) % drumRows.length)]?.key;
    return key ? playSample(ctx, out, drumBuffer(ctx, track.instrument, key), time, { gain: velocity * velocity * 0.85 }) : null;
  }
  if (track.type === "sampler") {
    const keys = track.samplerMode === "keys";
    const pad = track.pads[keys ? 0 : pitch - padPitch];
    const buffer = pad && assetBuffer(pad.assetId);
    if (!pad || !buffer) return null;
    const rate = Math.pow(2, (pad.semitones + (keys ? pitch - 60 : 0)) / 12);
    const from = Math.min(pad.start, pad.end) * buffer.duration;
    const length = Math.max(0.01, Math.abs(pad.end - pad.start) * buffer.duration);
    const handle = playSample(ctx, out, buffer, time, { gain: dbToGain(pad.gain) * (0.3 + 0.7 * velocity), rate, from, length });
    return pad.oneShot && !keys ? { ...handle, stop: () => undefined } : handle;
  }
  return { ...startVoice(ctx, out, track.instrument, pitch, velocity, time), start: time, end: Infinity };
}

function runsOn(a: StudioRegion, b: StudioRegion, spb: number) {
  if (a.kind !== "audio" || b.kind !== "audio" || a.assetId !== b.assetId || a.gain !== b.gain || a.loop || b.loop || a.fadeOut || b.fadeIn) return false;
  return Math.abs(regionEnd(a) - b.start) * spb < 0.0001 && Math.abs(a.offset + a.length * spb - b.offset) < 0.0001 && regionBuffer(a) === regionBuffer(b);
}

function playRegion(ctx: BaseAudioContext, out: AudioNode, region: StudioRegion, joined: { before: boolean; after: boolean }, spb: number, from: number, until: number, timeOf: (beat: number) => number): Handle | null {
  const buffer = regionBuffer(region);
  if (!buffer) return null;
  const begin = Math.max(from, region.start);
  const end = Math.min(regionEnd(region), until);
  if (end - begin < 0.001) return null;
  const time = timeOf(begin);
  const stopTime = time + (end - begin) * spb;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const into = (begin - region.start) * spb;
  let startAt = region.offset + into;
  if (region.loop) {
    const span = region.loop * spb;
    source.loop = true;
    source.loopStart = region.offset;
    source.loopEnd = Math.min(buffer.duration, region.offset + span);
    startAt = region.offset + (into % span);
  }
  if (startAt >= buffer.duration) return null;
  const level = dbToGain(region.gain);
  const g = gainNode(ctx, 0);
  const curve = (beat: number) => {
    const fadeIn = region.fadeIn > 0 ? Math.min(1, (beat - region.start) / region.fadeIn) : 1;
    const fadeOut = region.fadeOut > 0 ? Math.min(1, (regionEnd(region) - beat) / region.fadeOut) : 1;
    return level * Math.max(0, Math.min(fadeIn, fadeOut));
  };
  const edgeIn = begin > region.start ? 0.003 : joined.before || region.offset < 0.0001 ? 0 : 0.001;
  const edge = end < regionEnd(region) || !joined.after ? 0.003 : 0;
  g.gain.setValueAtTime(edgeIn ? 0 : curve(begin), time);
  if (edgeIn) g.gain.linearRampToValueAtTime(curve(begin + edgeIn / spb), time + edgeIn);
  const fadeInEnd = region.start + region.fadeIn;
  if (region.fadeIn > 0 && fadeInEnd > begin && fadeInEnd < end) g.gain.linearRampToValueAtTime(curve(fadeInEnd), time + Math.max(edgeIn, (fadeInEnd - begin) * spb));
  const fadeOutStart = regionEnd(region) - region.fadeOut;
  if (region.fadeOut > 0 && fadeOutStart > begin && fadeOutStart < end) g.gain.linearRampToValueAtTime(curve(fadeOutStart), time + (fadeOutStart - begin) * spb);
  g.gain.linearRampToValueAtTime(curve(end - edge / spb), Math.max(time + edgeIn, stopTime - edge));
  if (edge) g.gain.linearRampToValueAtTime(0, stopTime);
  else g.gain.setValueAtTime(0, stopTime);
  source.connect(g).connect(out);
  source.start(time, startAt);
  source.stop(stopTime + 0.01);
  source.onended = () => g.disconnect();
  return {
    start: time,
    end: stopTime,
    stop: (at) => {
      g.gain.cancelAndHoldAtTime?.(at);
      g.gain.setTargetAtTime(0, at, 0.004);
      source.stop(at + 0.03);
    },
    kill: () => {
      source.stop();
      g.disconnect();
    },
  };
}

export type Span = { from: number; to: number; until: number; fresh: boolean; timeOf: (beat: number) => number };

export function scheduleTrack(ctx: BaseAudioContext, out: AudioNode, track: StudioTrack, doc: StudioDoc, span: Span): Handle[] {
  const spb = secondsPerBeat(doc.bpm);
  const handles: Handle[] = [];
  for (const region of track.regions) {
    if (region.start >= span.to || regionEnd(region) <= span.from) continue;
    if (region.kind === "audio") {
      if (region.start < span.from && !span.fresh) continue;
      const joined = { before: track.regions.some((r) => runsOn(r, region, spb)), after: track.regions.some((r) => runsOn(region, r, spb)) };
      const handle = playRegion(ctx, out, region, joined, spb, span.from, span.until, span.timeOf);
      if (handle) handles.push(handle);
      continue;
    }
    for (const event of regionEvents(track, region, doc.beatsPerBar, span.from, span.to, span.fresh)) {
      const time = span.timeOf(event.beat);
      const handle = playNote(ctx, out, track, event.pitch, event.velocity, time, event.drum);
      if (!handle) continue;
      const release = time + (Math.min(span.until, event.beat + event.length) - event.beat) * spb;
      if (track.type !== "drums") handle.stop(release);
      handles.push({ ...handle, end: Math.max(release + 4, Number.isFinite(handle.end) ? handle.end : 0) });
    }
  }
  return handles;
}
