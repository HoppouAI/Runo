import type { StudioDoc, StudioTrack } from "@runo/shared";
import { dbToGain, docLength, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { almostReady, liveRegion, loadDoc, regionBuffer, splitOf, studioRate, useAssets } from "./assets";
import { Clicks } from "./clicks";
import { sameTimed } from "./automation";
import { divide, focusOn, lightEnough, liveOnly, mustWait, newChoice, onArrival, outdated, playPieces, stayLive, type Choice } from "./freeze";
import { gainNode } from "./fx-core";
import { loadWorklets, masterLag, MasterStrip, TrackStrip } from "./graph";
import { pluginNote } from "./plugin-stages";
import { hasPlugin, pluginVoice } from "./plugins";
import { playNote, playSample, scheduleTrack, type Handle } from "./schedule";
import { canSleep, quietSeconds, silent, soundsIn } from "./sleep";
import "./worklet-files";

type Anchor = { time: number; beat: number };
export type PlayedNote = { trackId: string; pitch: number; velocity: number; time: number; on: boolean };

const sounding = (t: StudioTrack) => [t.regions, t.patterns, t.pads, t.instrument, t.swing, t.samplerMode] as const;

class Player {
  ctx: AudioContext | null = null;
  private master: MasterStrip | null = null;
  private strips = new Map<string, TrackStrip>();
  private handles = new Map<string, Handle[]>();
  private choices = new Map<string, Choice>();
  private live = new Map<string, Handle>();
  private down = new Set<string>();
  private clicks: Clicks | null = null;
  private anchors: Anchor[] = [];
  private cursor: Anchor = { time: 0, beat: 0 };
  private fresh = true;
  private timer: ReturnType<typeof setInterval> | null = null;
  private applied: StudioDoc | null = null;
  private restarting: ReturnType<typeof setTimeout> | null = null;
  private stale = new Set<string>();
  private missing = new Set<string>();
  private sample: AudioBufferSourceNode | null = null;
  private starting = 0;
  private parked = 0;
  private origin = 0;
  seeks = 0;
  private listeners = new Set<(note: PlayedNote) => void>();
  private stopWatching: (() => void)[] = [];

  async prepare() {
    if (!this.ctx) {
      if (typeof AudioWorkletNode === "undefined" || !window.isSecureContext) throw new Error("Studio needs a secure page. Open Runo with https or on this computer.");
      this.ctx = new AudioContext({ sampleRate: studioRate, latencyHint: "interactive" });
    }
    const ctx = this.ctx;
    if (ctx.state !== "running") void ctx.resume();
    await loadWorklets(ctx);
    if (this.ctx !== ctx) throw new Error("Studio was closed");
    if (!this.master) {
      this.master = new MasterStrip(ctx, ctx.destination);
      const wait = ctx.createDelay(0.1);
      wait.delayTime.value = masterLag();
      wait.connect(ctx.destination);
      this.clicks = new Clicks(ctx, wait);
      this.applied = null;
      this.apply(useStudio.getState().doc);
      this.stopWatching.push(
        useStudio.subscribe((s, p) => {
          if (s.doc !== p.doc) this.apply(s.doc);
        }),
        useAssets.subscribe((s, p) => {
          if (s.version !== p.version && this.playing) this.refreshMissing();
        }),
      );
      this.stopWatching.push(onArrival((id) => this.renew(id)));
      const settling = setInterval(() => this.settle(), 400);
      this.stopWatching.push(() => clearInterval(settling));
    }
    return ctx;
  }

  get playing() {
    return this.timer !== null;
  }

  get output() {
    return this.ctx?.destination ?? null;
  }

  private spb() {
    return secondsPerBeat(useStudio.getState().doc.bpm);
  }

  private apply(doc: StudioDoc) {
    const { ctx, master } = this;
    if (!ctx || !master || this.applied === doc) return;
    const before = this.applied;
    this.applied = doc;
    master.update(doc.master, true);
    const ids = new Set(doc.tracks.map((t) => t.id));
    for (const [id, strip] of this.strips) {
      if (ids.has(id)) continue;
      this.killTrack(id);
      strip.dispose();
      this.strips.delete(id);
    }
    for (const track of doc.tracks) {
      let strip = this.strips.get(track.id);
      if (!strip) {
        strip = new TrackStrip(ctx, () => useStudio.getState().doc.bpm, master.input, master.reverb);
        strip.sleep();
        strip.update(track, doc, false);
        this.strips.set(track.id, strip);
        if (this.playing) strip.sync(ctx.currentTime, this.position());
      } else {
        const { delay } = strip;
        strip.update(track, doc, true);
        if (this.playing && delay !== strip.delay) this.stale.add(track.id);
      }
      if (!this.playing) {
        strip.park(track, this.parked);
        continue;
      }
      const old = before?.tracks.find((t) => t.id === track.id);
      const parts = old && sounding(old);
      if (outdated(track, doc, this.choice(track.id), this.position())) this.stale.add(track.id);
      else if (!parts || sounding(track).some((x, i) => x !== parts[i])) this.stale.add(track.id);
      else if (!sameTimed(old, track)) this.stale.add(track.id);
    }
    if (!this.playing) return;
    if (before && (before.bpm !== doc.bpm || before.beatsPerBar !== doc.beatsPerBar)) this.jump(this.position());
    else if (before && before.cycle !== doc.cycle && (before.cycle.on || doc.cycle.on)) this.jump(this.position());
    else if (this.stale.size > 0 && !this.restarting) this.restarting = setTimeout(() => this.refreshStale(), 60);
  }

  private rouse(track: StudioTrack, strip: TrackStrip, doc: StudioDoc, from: number, to: number) {
    const lead = (document.hidden ? 3 : 1.2) / secondsPerBeat(doc.bpm);
    const past = doc.cycle.on && from >= doc.cycle.end && !hasPlugin(track);
    if (soundsIn(past ? track : liveOnly(track, doc, this.choice(track.id)), doc, from, to + lead)) this.open(track, strip, doc, from);
  }

  private open(track: StudioTrack, strip: TrackStrip, doc: StudioDoc, beat: number) {
    const slept = strip.asleep;
    strip.busyAt = this.ctx?.currentTime ?? 0;
    strip.wake(track, doc, beat);
    return slept && canSleep(track) ? 0.06 : 0;
  }

  private wanted(track: StudioTrack, strip: TrackStrip) {
    const { trackId } = useStudio.getState();
    return strip.monitored || (track.id === trackId && track.type !== "audio") || [...this.live.keys()].some((key) => key.startsWith(`${track.id}:`));
  }

  private choice(id: string, fresh = false) {
    const hit = fresh ? undefined : this.choices.get(id);
    const choice = hit ?? newChoice();
    if (!hit) this.choices.set(id, choice);
    return choice;
  }

  private renew(id: string) {
    const { doc } = useStudio.getState();
    const track = this.playing && doc.tracks.find((t) => t.id === id);
    if (!track || !outdated(track, doc, this.choice(id), this.position())) return;
    this.stale.add(id);
    this.restarting ??= setTimeout(() => this.refreshStale(), 5);
  }

  private settle() {
    const { ctx } = this;
    const { doc } = useStudio.getState();
    if (!ctx) return;
    if (this.playing) focusOn(this.position());
    for (const track of doc.tracks) {
      const strip = this.strips.get(track.id);
      if (!strip) continue;
      this.renew(track.id);
      const rendered = this.playing && this.choice(track.id).until > ctx.currentTime;
      if (this.wanted(track, strip)) this.open(track, strip, doc, this.position());
      else if (!rendered && !strip.asleep && strip.level() > silent) strip.busyAt = ctx.currentTime;
      else if (!strip.asleep && canSleep(track) && ctx.currentTime - strip.busyAt > quietSeconds(track, doc) + (rendered ? 2 : 0)) strip.sleep();
    }
  }

  private refreshMissing() {
    if (this.missing.size === 0) return;
    for (const id of this.missing) this.stale.add(id);
    this.restarting ??= setTimeout(() => this.refreshStale(), 5);
  }

  private refreshStale() {
    this.restarting = null;
    const { ctx } = this;
    if (!ctx || !this.playing) return this.stale.clear();
    const doc = useStudio.getState().doc;
    const anchor = this.anchors[this.anchors.length - 1];
    const now = ctx.currentTime + 0.01;
    if (!anchor || anchor.time > now) {
      this.stale.clear();
      return this.jump(this.position());
    }
    for (const id of this.stale) {
      const track = doc.tracks.find((t) => t.id === id);
      const strip = this.strips.get(id);
      this.missing.delete(id);
      if (!track || !strip) continue;
      if (this.handles.has(id) && track.regions.some((r) => r.kind === "audio" && almostReady(r))) {
        this.missing.add(id);
        continue;
      }
      const from = anchor.beat + (now + strip.delay - anchor.time) / this.spb();
      this.killTrack(id);
      if (this.cursor.beat > from) this.play1(track, strip, doc, from, this.cursor.beat, anchor, true);
    }
    this.stale.clear();
  }

  private play1(track: StudioTrack, strip: TrackStrip, doc: StudioDoc, from: number, to: number, anchor: Anchor, fresh: boolean) {
    const { ctx } = this;
    if (!ctx) return;
    const spb = secondsPerBeat(doc.bpm);
    const timeOf = (beat: number) => anchor.time + (beat - anchor.beat) * spb;
    const { cycle } = doc;
    const until = cycle.on && from < cycle.end ? cycle.end : Infinity;
    const choice = this.choice(track.id, fresh);
    const { pieces, track: live } = cycle.on && from >= cycle.end && !hasPlugin(track) ? { pieces: [], track } : divide(track, doc, choice, from, to);
    this.rouse(track, strip, doc, from, to);
    strip.automate(track, from, to, timeOf, fresh || strip.woke);
    strip.woke = false;
    if (track.regions.some((r) => r.kind === "audio" && !regionBuffer(r) && !liveRegion(r))) this.missing.add(track.id);
    const rendered = playPieces(ctx, strip.wet, pieces, spb, from, to, fresh, timeOf);
    choice.until = Math.max(choice.until, ...rendered.map((h) => h.end));
    const made = [...rendered, ...scheduleTrack(ctx, strip.input, pluginVoice(live) ? { ...live, regions: [] } : live, doc, { from, to, until, fresh, timeOf: (beat) => timeOf(beat) - strip.delay })];
    if (made.length > 0) this.handles.set(track.id, [...(this.handles.get(track.id) ?? []).filter((h) => h.end > ctx.currentTime), ...made]);
  }

  private killTrack(id: string) {
    const now = this.ctx?.currentTime ?? 0;
    for (const handle of this.handles.get(id) ?? []) {
      if (handle.start > now) handle.kill();
      else handle.stop(now);
    }
    this.handles.delete(id);
  }

  private tick() {
    const { ctx } = this;
    if (!ctx) return;
    const state = useStudio.getState();
    const { doc } = state;
    const spb = this.spb();
    const ahead = document.hidden ? 2.2 : 0.22;
    this.clicks?.level(dbToGain(state.metronomeDb));
    while (this.cursor.time < ctx.currentTime + ahead) {
      const { cycle } = doc;
      const looping = cycle.on && cycle.end - cycle.start > 0.05 && this.cursor.beat < cycle.end;
      const from = this.cursor.beat;
      const to = Math.min(from + 0.12 / spb, looping ? cycle.end : Infinity);
      const anchor = this.anchors[this.anchors.length - 1] as Anchor;
      for (const track of doc.tracks) {
        const strip = this.strips.get(track.id);
        if (strip) this.play1(track, strip, doc, from, to, anchor, this.fresh);
      }
      if (state.metronome) for (let beat = Math.ceil(from - 1e-6); beat < to; beat++) this.clicks?.add(anchor.time + (beat - anchor.beat) * spb, beat % doc.beatsPerBar === 0);
      this.fresh = false;
      const time = anchor.time + (to - anchor.beat) * spb;
      if (looping && to >= cycle.end - 1e-9) {
        this.cursor = { time, beat: cycle.start };
        this.anchors.push({ time, beat: cycle.start });
        if (this.anchors.length > 8) this.anchors.shift();
        for (const strip of this.strips.values()) strip.sync(time, cycle.start);
        this.fresh = true;
      } else this.cursor = { time, beat: to };
    }
    const heard = this.beatAt(ctx.currentTime);
    for (const track of doc.tracks) this.strips.get(track.id)?.ride(track, heard, ctx.currentTime);
    const end = docLength(doc);
    if (!state.recording && !doc.cycle.on && end > 0 && this.position() > end + doc.beatsPerBar * 2) {
      this.stop();
      this.seek(0);
    }
  }

  async play(countInBars = 0) {
    const token = ++this.starting;
    await this.prepare();
    const doc = useStudio.getState().doc;
    const missing = doc.tracks.some((t) => t.regions.some((r) => r.kind === "audio" && !regionBuffer(r) && !splitOf(r)));
    if (missing) {
      useStudio.getState().set({ busy: "Loading audio" });
      await loadDoc(doc);
      useStudio.getState().set({ busy: "" });
    }
    focusOn(this.parked - countInBars * doc.beatsPerBar);
    if (token === this.starting && mustWait()) {
      useStudio.getState().set({ busy: "Getting effects ready" });
      await lightEnough();
      useStudio.getState().set({ busy: "" });
    }
    if (token !== this.starting) return null;
    this.origin = this.parked;
    return this.begin(this.parked, countInBars);
  }

  private begin(beat: number, countInBars: number) {
    const { ctx } = this;
    if (!ctx) return null;
    this.silence();
    const { doc, set, metronome } = useStudio.getState();
    const { cycle, beatsPerBar } = doc;
    const spb = this.spb();
    const lead = countInBars * beatsPerBar;
    const from = Math.max(0, beat - lead, cycle.on && beat >= cycle.end ? cycle.end : 0);
    for (const track of doc.tracks) {
      const strip = this.strips.get(track.id);
      if (!strip) continue;
      this.choice(track.id, true);
      this.rouse(track, strip, doc, from, from);
    }
    const time = ctx.currentTime + 0.06 + Math.max(0, ...[...this.strips.values()].map((s) => s.delay)) + lead * spb;
    for (let b = Math.ceil(beat - lead - 1e-6); b < beat - 1e-6; b++) if (b < from || !metronome) this.clicks?.add(time + (b - beat) * spb, b % beatsPerBar === 0);
    const begins = { time: time - (beat - from) * spb, beat: from };
    this.anchors = [begins];
    focusOn(from);
    this.cursor = begins;
    this.fresh = true;
    for (const strip of this.strips.values()) strip.sync(begins.time, from);
    this.timer = setInterval(() => this.tick(), 40);
    this.tick();
    set({ playing: true });
    return { time, beat };
  }

  private silence() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.restarting) clearTimeout(this.restarting);
    this.restarting = null;
    this.stale.clear();
    for (const id of [...this.handles.keys()]) this.killTrack(id);
    this.clicks?.clear();
    for (const strip of this.strips.values()) strip.unsync();
  }

  stop() {
    this.starting++;
    if (this.playing) this.parked = Math.max(0, this.position());
    this.silence();
    this.parkAll();
    useStudio.getState().set({ playing: false });
  }

  pause() {
    if (!this.playing) return;
    this.stop();
    this.seek(this.origin);
  }

  private parkAll() {
    for (const track of useStudio.getState().doc.tracks) this.strips.get(track.id)?.park(track, this.parked);
  }

  private jump(beat: number) {
    this.begin(beat, 0);
  }

  seek(beat: number) {
    this.seeks++;
    this.parked = Math.max(0, beat);
    this.origin = this.parked;
    if (this.playing) this.jump(this.parked);
    else this.parkAll();
  }

  position() {
    const { ctx } = this;
    if (!this.playing || !ctx) return this.parked;
    const now = ctx.currentTime - masterLag() - (ctx.outputLatency || ctx.baseLatency || 0);
    let anchor = this.anchors[0] as Anchor;
    for (const a of this.anchors) if (a.time <= now) anchor = a;
    return Math.max(0, anchor.beat + (now - anchor.time) / this.spb());
  }

  beatAt(time: number) {
    let anchor = this.anchors[0] ?? { time, beat: this.parked };
    for (const a of this.anchors) if (a.time <= time) anchor = a;
    return anchor.beat + (time - anchor.time) / this.spb();
  }

  strip(id: string) {
    return this.strips.get(id);
  }

  monitor(id: string) {
    const { doc } = useStudio.getState();
    for (const [key, strip] of this.strips) {
      const track = doc.tracks.find((t) => t.id === key);
      if (!track || strip.monitored === (key === id)) continue;
      const { delay } = strip;
      strip.monitored = key === id;
      if (strip.monitored) this.open(track, strip, doc, this.position());
      strip.update(track, doc, true);
      if (this.playing && delay !== strip.delay) this.stale.add(key);
    }
    if (this.stale.size > 0 && this.playing) this.restarting ??= setTimeout(() => this.refreshStale(), 60);
  }

  watch(id: string) {
    stayLive(id);
    if (!this.playing || !this.choices.get(id)?.cold.size) return;
    this.stale.add(id);
    this.restarting ??= setTimeout(() => this.refreshStale(), 60);
  }

  sung(id: string) {
    const { ctx } = this;
    const strip = this.strips.get(id);
    if (!ctx || !strip || (!this.playing && !strip.monitored)) return null;
    return strip.sung(ctx.currentTime - masterLag() - (ctx.outputLatency || ctx.baseLatency || 0));
  }

  levels(): [number, number] {
    return this.master?.levels() ?? [0, 0];
  }

  onNote(listener: (note: PlayedNote) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  async noteOn(trackId: string, pitch: number, velocity = 0.8) {
    const key = `${trackId}:${pitch}`;
    this.down.add(key);
    const ctx = await this.prepare();
    const { doc } = useStudio.getState();
    const track = doc.tracks.find((t) => t.id === trackId);
    const strip = this.strips.get(trackId);
    if (!track || !strip) return;
    for (const l of this.listeners) l({ trackId, pitch, velocity, time: ctx.currentTime, on: true });
    if (!this.down.has(key)) for (const l of this.listeners) l({ trackId, pitch, velocity: 0, time: ctx.currentTime + 0.05, on: false });
    this.live.get(key)?.stop(ctx.currentTime);
    const voice = pluginVoice(track);
    const sound = voice && (await pluginNote(voice, pitch, velocity));
    if (this.ctx !== ctx) return;
    const time = this.open(track, strip, doc, this.position()) + ctx.currentTime;
    const handle = sound ? playSample(ctx, strip.input, sound, time, { gain: 1 }) : playNote(ctx, strip.input, track, pitch, velocity, time);
    if (handle && this.down.has(key)) this.live.set(key, handle);
    else handle?.stop(time + 0.15);
  }

  noteOff(trackId: string, pitch: number) {
    const key = `${trackId}:${pitch}`;
    const time = this.ctx?.currentTime ?? 0;
    this.down.delete(key);
    this.live.get(key)?.stop(time);
    this.live.delete(key);
    for (const l of this.listeners) l({ trackId, pitch, velocity: 0, time, on: false });
  }

  async tap(trackId: string, pitch: number, velocity = 0.8, seconds = 0.25) {
    await this.noteOn(trackId, pitch, velocity);
    setTimeout(() => this.noteOff(trackId, pitch), seconds * 1000);
  }

  async listen(trackId: string, buffer: AudioBuffer, from: number, seconds: number, level: number) {
    const ctx = await this.prepare();
    const { doc } = useStudio.getState();
    const track = doc.tracks.find((t) => t.id === trackId);
    const strip = this.strips.get(trackId);
    if (!track || !strip || this.playing) return;
    this.sample?.stop();
    const source = ctx.createBufferSource();
    const g = gainNode(ctx, 0);
    const now = this.open(track, strip, doc, this.parked) + ctx.currentTime + 0.005;
    source.buffer = buffer;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(level, now + 0.01);
    g.gain.setValueAtTime(level, now + Math.max(0.011, seconds - 0.02));
    g.gain.linearRampToValueAtTime(0, now + Math.max(0.02, seconds));
    source.connect(g).connect(strip.input);
    source.start(now, Math.max(0, from), seconds + 0.02);
    source.onended = () => g.disconnect();
    this.sample = source;
  }

  close() {
    this.stop();
    for (const off of this.stopWatching) off();
    this.stopWatching = [];
    for (const strip of this.strips.values()) strip.dispose();
    this.strips.clear();
    this.live.clear();
    this.choices.clear();
    this.master = null;
    this.applied = null;
    this.parked = 0;
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const player = new Player();
