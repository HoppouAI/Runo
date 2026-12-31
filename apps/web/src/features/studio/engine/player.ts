import type { StudioDoc, StudioTrack } from "@runo/shared";
import { dbToGain, docLength, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { almostReady, liveRegion, regionBuffer, useAssets } from "./assets";
import { Clicks } from "./clicks";
import { sameTimed } from "./automation";
import { divide, focusOn, liveOnly, newChoice, onArrival, outdated, playPieces, stayLive, type Choice } from "./freeze";
import { loadWorklets, TrackStrip } from "./graph";
import { Keys, playPart, type PlayedNote } from "./keys";
import { along, anchorAt, heardLate, openContext, soundsReady, type Anchor, type Mark } from "./mark";
import { masterLag, MasterStrip } from "./master";
import { hasPlugin, pluginVoice } from "./plugins";
import { Punch } from "./punch";
import { scheduleTrack } from "./schedule";
import { canSleep, quietSeconds, silent, soundsIn } from "./sleep";
import { Sounding } from "./sounding";
import "./worklet-files";

const sounding = (t: StudioTrack) => [t.regions, t.patterns, t.pads, t.instrument, t.swing, t.samplerMode] as const;

class Player {
  ctx: AudioContext | null = null;
  private master: MasterStrip | null = null;
  private strips = new Map<string, TrackStrip>();
  private sounding = new Sounding();
  private choices = new Map<string, Choice>();
  private keys = new Keys({ prepare: () => this.prepare(), ctx: () => this.ctx, strip: (id) => this.strips.get(id), open: (track, strip, doc) => this.open(track, strip, doc, this.position()) });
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
  private punch: Punch | null = null;
  origin = 0;
  seeks = 0;
  headStart = 0;
  moved: (() => void) | null = null;
  private stopWatching: (() => void)[] = [];

  async prepare() {
    const ctx = (this.ctx ??= openContext());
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
      this.sounding.stop(id, ctx.currentTime);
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
        if (this.playing && strip.asleep) this.rouse(track, strip, doc, this.position(), this.position());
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
    if (slept && this.playing && this.sounding.cutLive(track.id, strip.busyAt)) this.renewSoon(track.id, 0);
    strip.wake(track, doc, beat);
    return slept && canSleep(track) ? 0.06 : 0;
  }

  private wanted(track: StudioTrack, strip: TrackStrip) {
    const { trackId } = useStudio.getState();
    return strip.monitored || (track.id === trackId && track.type !== "audio") || this.keys.holds(track.id);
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
    this.renewSoon(id, 5);
  }

  private renewSoon(id: string, wait: number) {
    this.stale.add(id);
    this.restarting ??= setTimeout(() => this.refreshStale(), wait);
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
    for (const strip of this.strips.values()) strip.hear();
    if (this.missing.size === 0) return;
    for (const id of this.missing) this.renewSoon(id, 5);
  }

  private refreshStale() {
    this.restarting = null;
    const { ctx } = this;
    if (!ctx || !this.playing) return this.stale.clear();
    const doc = useStudio.getState().doc;
    const anchor = this.anchors[this.anchors.length - 1];
    const now = ctx.currentTime + 0.01;
    if (anchor && this.anchors.length === 1 && anchor.time > now) return void (this.restarting = setTimeout(() => this.refreshStale(), (anchor.time - now) * 1000 + 5));
    if (!anchor || anchor.time > now) {
      this.stale.clear();
      return this.jump(this.position());
    }
    for (const id of this.stale) {
      const track = doc.tracks.find((t) => t.id === id);
      const strip = this.strips.get(id);
      this.missing.delete(id);
      if (!track || !strip) continue;
      if (this.sounding.has(id) && track.regions.some((r) => r.kind === "audio" && almostReady(r))) {
        this.missing.add(id);
        continue;
      }
      const from = anchor.beat + (now + strip.delay - anchor.time) / this.spb();
      this.sounding.stop(id, ctx.currentTime);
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
    const quiet = this.punch?.until(track.id, timeOf(from)) ?? Infinity;
    const until = Math.min(quiet, cycle.on && from < cycle.end ? cycle.end : Infinity);
    const choice = this.choice(track.id, fresh);
    const { pieces, track: live } = cycle.on && from >= cycle.end && !hasPlugin(track) ? { pieces: [], track } : divide(track, doc, choice, from, to);
    this.rouse(track, strip, doc, from, to);
    strip.automate(track, from, to, timeOf, fresh || strip.woke);
    strip.woke = false;
    if (track.regions.some((r) => r.kind === "audio" && !regionBuffer(r) && !liveRegion(r))) this.missing.add(track.id);
    const wet = quiet > from ? playPieces(ctx, strip.wet, pieces, spb, from, to, fresh, timeOf) : [];
    const rendered = this.punch?.cut(track.id, wet) ?? wet;
    choice.until = Math.max(choice.until, ...rendered.map((h) => h.end));
    const made = [...rendered, ...scheduleTrack(ctx, strip.input, pluginVoice(live) ? { ...live, regions: [] } : live, doc, { from, to, until, fresh, timeOf: (beat) => timeOf(beat) - strip.delay })];
    this.sounding.add(track.id, made, ctx.currentTime);
  }

  private tick() {
    const { ctx } = this;
    if (!ctx) return;
    const state = useStudio.getState();
    const { doc } = state;
    const spb = this.spb();
    const ahead = (document.hidden ? 2.2 : 0.22) + this.longestDelay();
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
      this.halt();
      this.place(0);
    }
  }

  async play(countInBars = 0, over = "") {
    const token = ++this.starting;
    await this.prepare();
    await soundsReady(this.parked - countInBars * useStudio.getState().doc.beatsPerBar, () => token === this.starting);
    if (token !== this.starting) return null;
    this.origin = this.parked;
    this.punch = over ? new Punch(over) : null;
    const started = this.begin(this.parked, countInBars, this.headStart);
    this.moved?.();
    return started;
  }

  async follow(target: () => Mark | null) {
    const token = ++this.starting;
    await this.prepare();
    await soundsReady(target()?.beat ?? 0, () => token === this.starting);
    const mark = token === this.starting && target();
    if (!mark) return;
    this.origin = mark.beat;
    this.begin(this.meet(mark).beat, 0, 0, mark);
  }

  mark(): Mark {
    const { ctx } = this;
    const anchor = this.playing && ctx ? anchorAt(this.anchors, ctx.currentTime - heardLate(ctx)) : undefined;
    if (!ctx || !anchor) return { beat: this.parked, at: performance.now() };
    return { beat: anchor.beat, at: performance.now() + (anchor.time + heardLate(ctx) - ctx.currentTime) * 1000 };
  }

  private longestDelay() {
    return Math.max(0, ...[...this.strips.values()].map((s) => s.delay));
  }

  private soonest() {
    return (this.ctx?.currentTime ?? 0) + 0.06 + this.longestDelay();
  }

  private meet({ beat, at }: Mark): Anchor {
    const { ctx } = this;
    const soon = this.soonest();
    const time = ctx ? ctx.currentTime + (at - performance.now()) / 1000 - heardLate(ctx) : soon;
    return time >= soon ? { time, beat } : { time: soon, beat: along(useStudio.getState().doc, beat, (soon - time) / this.spb()) };
  }

  private begin(at: number, countInBars: number, wait = 0, mark?: Mark) {
    const { ctx } = this;
    if (!ctx) return null;
    let beat = at;
    this.silence();
    const { doc, set, metronome } = useStudio.getState();
    const { cycle, beatsPerBar } = doc;
    const spb = this.spb();
    const lead = countInBars * beatsPerBar;
    let from = Math.max(0, beat - lead, cycle.on && beat >= cycle.end ? cycle.end : 0);
    for (const track of doc.tracks) {
      const strip = this.strips.get(track.id);
      if (!strip) continue;
      this.choice(track.id, true);
      this.rouse(track, strip, doc, from, from);
    }
    let time = this.soonest() + wait + lead * spb;
    if (mark) {
      ({ time, beat } = this.meet(mark));
      from = beat;
    }
    for (let b = Math.ceil(beat - lead - 1e-6); b < beat - 1e-6; b++) if (b < from || !metronome) this.clicks?.add(time + (b - beat) * spb, b % beatsPerBar === 0);
    this.punch?.land({ time, beat });
    const begins = { time: time - (beat - from) * spb, beat: from };
    this.anchors = [begins];
    focusOn(from);
    this.cursor = begins;
    this.fresh = true;
    for (const strip of this.strips.values()) strip.sync(begins.time, from);
    this.timer = setInterval(() => this.tick(), 40);
    set({ playing: true });
    this.tick();
    return { time, beat };
  }

  private silence() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.restarting) clearTimeout(this.restarting);
    this.restarting = null;
    this.stale.clear();
    this.sounding.stopAll(this.ctx?.currentTime ?? 0);
    this.clicks?.clear();
    for (const strip of this.strips.values()) strip.unsync();
  }

  stop() {
    const { playing } = this;
    this.halt();
    if (playing) this.moved?.();
  }

  halt() {
    this.starting++;
    this.punch = null;
    if (this.playing) this.parked = Math.max(0, this.position());
    this.silence();
    this.parkAll();
    useStudio.getState().set({ playing: false });
  }

  pause() {
    if (!this.playing) return;
    this.halt();
    this.place(this.origin);
    this.moved?.();
  }

  private parkAll() {
    for (const track of useStudio.getState().doc.tracks) this.strips.get(track.id)?.park(track, this.parked);
  }

  private jump(beat: number) {
    this.begin(beat, 0);
  }

  seek(beat: number) {
    this.place(beat);
    if (this.playing) this.moved?.();
  }

  place(beat: number) {
    this.seeks++;
    this.parked = Math.max(0, beat);
    this.origin = this.parked;
    if (this.playing) this.jump(this.parked);
    else this.parkAll();
  }

  position() {
    const { ctx } = this;
    if (!this.playing || !ctx) return this.parked;
    const now = ctx.currentTime - heardLate(ctx);
    const anchor = anchorAt(this.anchors, now) as Anchor;
    return anchor.beat + Math.max(0, now - anchor.time) / this.spb();
  }

  beatAt(time: number) {
    const anchor = anchorAt(this.anchors, time) ?? { time, beat: this.parked };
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
    this.renewSoon(id, 60);
  }

  sung(id: string) {
    const { ctx } = this;
    const strip = this.strips.get(id);
    if (!ctx || !strip || (!this.playing && !strip.monitored)) return null;
    return strip.sung(ctx.currentTime - heardLate(ctx));
  }

  levels(): [number, number] {
    return this.master?.levels() ?? [0, 0];
  }

  onNote(listener: (note: PlayedNote) => void) {
    return this.keys.onNote(listener);
  }

  noteOn(trackId: string, pitch: number, velocity = 0.8) {
    return this.keys.on(trackId, pitch, velocity);
  }

  noteOff(trackId: string, pitch: number) {
    this.keys.off(trackId, pitch);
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
    const now = this.open(track, strip, doc, this.parked) + ctx.currentTime + 0.005;
    this.sample = playPart(ctx, strip.input, buffer, now, from, seconds, level);
  }

  close() {
    this.halt();
    for (const off of this.stopWatching) off();
    this.stopWatching = [];
    for (const strip of this.strips.values()) strip.dispose();
    this.strips.clear();
    this.keys.clear();
    this.choices.clear();
    this.master = null;
    this.applied = null;
    this.parked = 0;
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const player = new Player();
