import type { StudioDoc, StudioTrack } from "@runo/shared";
import { useStudio } from "../studio-store";
import { gainNode } from "./fx-core";
import type { TrackStrip } from "./graph";
import { pluginNote } from "./plugin-stages";
import { pluginVoice } from "./plugins";
import { playNote, playSample, type Handle } from "./schedule";

export type PlayedNote = { trackId: string; pitch: number; velocity: number; time: number; on: boolean };
type Host = {
  prepare: () => Promise<AudioContext>;
  ctx: () => AudioContext | null;
  strip: (id: string) => TrackStrip | undefined;
  open: (track: StudioTrack, strip: TrackStrip, doc: StudioDoc) => number;
};

export class Keys {
  private live = new Map<string, Handle>();
  private down = new Set<string>();
  private listeners = new Set<(note: PlayedNote) => void>();

  constructor(private host: Host) {}

  holds(trackId: string) {
    return [...this.live.keys()].some((key) => key.startsWith(`${trackId}:`));
  }

  clear() {
    this.live.clear();
  }

  onNote(listener: (note: PlayedNote) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  async on(trackId: string, pitch: number, velocity: number) {
    const key = `${trackId}:${pitch}`;
    this.down.add(key);
    const ctx = await this.host.prepare();
    const { doc } = useStudio.getState();
    const track = doc.tracks.find((t) => t.id === trackId);
    const strip = this.host.strip(trackId);
    if (!track || !strip) return;
    for (const l of this.listeners) l({ trackId, pitch, velocity, time: ctx.currentTime, on: true });
    if (!this.down.has(key)) for (const l of this.listeners) l({ trackId, pitch, velocity: 0, time: ctx.currentTime + 0.05, on: false });
    this.live.get(key)?.stop(ctx.currentTime);
    const voice = pluginVoice(track);
    const sound = voice && (await pluginNote(voice, pitch, velocity));
    if (this.host.ctx() !== ctx) return;
    const time = this.host.open(track, strip, doc) + ctx.currentTime;
    const handle = sound ? playSample(ctx, strip.input, sound, time, { gain: 1 }) : playNote(ctx, strip.input, track, pitch, velocity, time);
    if (handle && this.down.has(key)) this.live.set(key, handle);
    else handle?.stop(time + 0.15);
  }

  off(trackId: string, pitch: number) {
    const key = `${trackId}:${pitch}`;
    const time = this.host.ctx()?.currentTime ?? 0;
    this.down.delete(key);
    this.live.get(key)?.stop(time);
    this.live.delete(key);
    for (const l of this.listeners) l({ trackId, pitch, velocity: 0, time, on: false });
  }
}

export function playPart(ctx: AudioContext, out: AudioNode, buffer: AudioBuffer, now: number, from: number, seconds: number, level: number) {
  const source = ctx.createBufferSource();
  const g = gainNode(ctx, 0);
  source.buffer = buffer;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(level, now + 0.01);
  g.gain.setValueAtTime(level, now + Math.max(0.011, seconds - 0.02));
  g.gain.linearRampToValueAtTime(0, now + Math.max(0.02, seconds));
  source.connect(g).connect(out);
  source.start(now, Math.max(0, from), seconds + 0.02);
  source.onended = () => g.disconnect();
  return source;
}
