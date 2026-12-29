import type { EventBus } from "../events";
import { currentUserId } from "../auth/scope";
import { toFlac } from "../audio/ffmpeg";
import type { AceClient } from "./client";
import type { StreamCache } from "./yue2/streams";

const rate = 48000;
const frameBytes = 4;
const roundMs = 900;

function wavOf(pcm: Buffer) {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVEfmt ", 8, "latin1");
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * frameBytes, 28);
  head.writeUInt16LE(frameBytes, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36, "latin1");
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

export const wavFrames = (wav: Buffer) => Math.max(0, Math.floor((wav.length - 44) / frameBytes));

export class StemFeed {
  private at: number[];
  private live: number[] = [];
  private chain: Promise<void> = Promise.resolve();
  private waiting = false;
  private closing = false;
  private wake: () => void = () => undefined;

  constructor(
    private client: AceClient,
    private job: string,
    private ids: string[],
    private frames: number,
    private streams: StreamCache,
    private events: EventBus,
  ) {
    this.at = ids.map(() => 0);
    for (const id of ids) this.streams.start(id, currentUserId(), frames / rate);
  }

  pull(live: number[] = []) {
    this.live = live;
    if (this.waiting || !live.some((n, i) => n > (this.at[i] ?? n))) return;
    this.waiting = true;
    this.chain = this.chain
      .then(async () => {
        this.waiting = false;
        await this.round();
        if (!this.closing) await this.rest();
      })
      .catch(() => {
        this.waiting = false;
      });
  }

  async close(done: boolean) {
    this.closing = true;
    this.wake();
    await this.chain;
    if (!done) return this.drop();
    const state = await this.client.state(this.job).catch(() => null);
    this.live = state?.live ?? [];
    await this.round().catch(() => undefined);
    for (const [i, id] of this.ids.entries()) {
      if (this.at[i] !== this.frames) this.streams.drop(id);
      const stream = this.streams.finish(id);
      if (stream) this.events.emit({ type: "songStream", stream });
    }
  }

  drop() {
    for (const id of this.ids) this.streams.drop(id);
  }

  private rest() {
    return new Promise<void>((done) => {
      const timer = setTimeout(done, roundMs);
      this.wake = () => {
        clearTimeout(timer);
        done();
      };
    });
  }

  private async round() {
    await Promise.all(
      this.ids.map(async (id, i) => {
        const from = this.at[i] ?? 0;
        if ((this.live[i] ?? 0) <= from) return;
        const pcm = await this.client.liveStem(this.job, i, from);
        if (pcm.length < frameBytes) return;
        const flac = await toFlac(wavOf(pcm));
        const upto = from + pcm.length / frameBytes;
        this.at[i] = upto;
        const stream = this.streams.add(id, flac, Math.round((upto / rate) * 100) / 100);
        if (stream) this.events.emit({ type: "songStream", stream });
      }),
    );
  }
}
