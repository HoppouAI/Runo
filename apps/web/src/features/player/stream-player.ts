import { addVisualSource, removeVisualSource } from "./visualizer-tap";

type Piece = { offset: number; buffer: AudioBuffer };

export type StreamEvents = {
  time: (position: number, buffered: number, final: boolean) => void;
  waiting: (waiting: boolean) => void;
  ended: () => void;
};

let shared: AudioContext | null = null;

function makeContext() {
  try {
    return new AudioContext({ sampleRate: 48000, latencyHint: "playback" });
  } catch {
    return new AudioContext();
  }
}

export function audioContext() {
  if (!shared) {
    shared = makeContext();
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
  }
  return shared;
}

export function existingContext() {
  return shared;
}

export function unlockAudio() {
  if (shared && shared.state === "suspended") void shared.resume().catch(() => undefined);
}

const lead = 0.05;
const tickMs = 150;

export class StreamPlayer {
  private ctx = audioContext();
  private gain: GainNode;
  private pieces: Piece[] = [];
  private sources: AudioBufferSourceNode[] = [];
  private loaded = 0;
  private fetched = 0;
  private wanted = 0;
  private wantFinal = false;
  private final = false;
  private busy = false;
  private failures = 0;
  private playing = false;
  private stalled = false;
  private anchorCtx = 0;
  private anchorPos = 0;
  private pausedAt = 0;
  private timer: number;
  private disposed = false;

  constructor(
    readonly songId: string,
    private events: StreamEvents,
  ) {
    this.gain = this.ctx.createGain();
    this.gain.connect(this.ctx.destination);
    addVisualSource(this.gain);
    this.timer = window.setInterval(() => this.tick(), tickMs);
  }

  get active() {
    return this.playing;
  }

  get buffered() {
    return this.loaded;
  }

  update(chunks: number, final: boolean) {
    this.wanted = Math.max(this.wanted, chunks);
    this.wantFinal = this.wantFinal || final;
    void this.pump();
  }

  position() {
    if (!this.playing || this.stalled) return this.pausedAt;
    return Math.max(0, Math.min(this.loaded, this.anchorPos + (this.ctx.currentTime - this.anchorCtx)));
  }

  play() {
    if (this.disposed) return;
    unlockAudio();
    if (this.playing) return;
    if (this.final && this.pausedAt >= this.loaded - 0.05) this.pausedAt = 0;
    this.playing = true;
    this.begin(this.pausedAt);
  }

  pause() {
    if (!this.playing) return;
    this.pausedAt = this.position();
    this.playing = false;
    this.setStalled(false);
    this.stopSources();
    this.report();
  }

  seek(seconds: number) {
    const at = Math.max(0, Math.min(seconds, this.loaded));
    this.pausedAt = at;
    if (this.playing) this.begin(at);
    this.report();
  }

  setVolume(volume: number, muted: boolean) {
    this.gain.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.015);
  }

  dispose() {
    this.disposed = true;
    this.playing = false;
    window.clearInterval(this.timer);
    this.stopSources();
    removeVisualSource(this.gain);
    this.gain.disconnect();
    this.pieces = [];
  }

  private begin(at: number) {
    this.stopSources();
    this.pausedAt = at;
    if (at >= this.loaded - 0.05 && !this.final) {
      this.setStalled(true);
      return;
    }
    this.setStalled(false);
    this.anchorCtx = this.ctx.currentTime + lead;
    this.anchorPos = at;
    for (const piece of this.pieces) this.schedule(piece);
  }

  private schedule(piece: Piece) {
    const end = piece.offset + piece.buffer.duration;
    if (end <= this.anchorPos) return;
    const when = this.anchorCtx + (piece.offset - this.anchorPos);
    const skip = Math.max(0, this.anchorPos - piece.offset);
    const source = this.ctx.createBufferSource();
    source.buffer = piece.buffer;
    source.connect(this.gain);
    source.start(Math.max(when, this.anchorCtx), skip);
    source.onended = () => {
      this.sources = this.sources.filter((s) => s !== source);
    };
    this.sources.push(source);
  }

  private stopSources() {
    for (const source of this.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        continue;
      }
      source.disconnect();
    }
    this.sources = [];
  }

  private append(buffer: AudioBuffer) {
    const piece = { offset: this.loaded, buffer };
    this.pieces.push(piece);
    this.loaded += buffer.duration;
    if (!this.playing) return;
    const late = this.ctx.currentTime > this.anchorCtx + (piece.offset - this.anchorPos) - 0.01;
    if (this.stalled || late) this.begin(this.stalled ? this.pausedAt : piece.offset);
    else this.schedule(piece);
  }

  private async pump() {
    if (this.busy || this.disposed) return;
    this.busy = true;
    try {
      while (this.fetched < this.wanted && !this.disposed) {
        const res = await fetch(`/media/stream/${encodeURIComponent(this.songId)}/${this.fetched}.flac`);
        if (!res.ok) throw new Error(`chunk ${this.fetched} ${res.status}`);
        const buffer = await this.ctx.decodeAudioData(await res.arrayBuffer());
        if (this.disposed) return;
        this.fetched += 1;
        this.failures = 0;
        this.append(buffer);
      }
      if (this.wantFinal && this.fetched >= this.wanted) this.final = true;
    } catch {
      this.failures += 1;
      if (this.failures < 6) window.setTimeout(() => void this.pump(), 1000 * this.failures);
    } finally {
      this.busy = false;
    }
    if (!this.disposed && this.fetched < this.wanted && this.failures === 0) void this.pump();
    this.report();
  }

  private setStalled(stalled: boolean) {
    if (this.stalled === stalled) return;
    this.stalled = stalled;
    this.events.waiting(stalled);
  }

  private tick() {
    if (this.disposed) return;
    if (this.playing && !this.stalled) {
      const at = this.position();
      if (this.final && at >= this.loaded - 0.02) {
        this.playing = false;
        this.pausedAt = this.loaded;
        this.stopSources();
        this.report();
        this.events.ended();
        return;
      }
      if (!this.final && at >= this.loaded - 0.03) {
        this.pausedAt = at;
        this.stopSources();
        this.setStalled(true);
      }
    }
    this.report();
  }

  private report() {
    if (!this.disposed) this.events.time(this.position(), this.loaded, this.final);
  }
}
