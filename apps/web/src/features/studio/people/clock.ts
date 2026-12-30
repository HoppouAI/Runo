import { api } from "@/lib/api";

type Sample = { at: number; trip: number; gap: number };
const pings = 6;
const againMs = 30_000;
const retryMs = 3000;
const keptMs = 150_000;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export class SharedClock {
  private samples: Sample[] = [];
  private gap: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private onReady: () => void) {
    void this.measure();
  }

  get ready() {
    return this.gap !== null;
  }

  shared(local: number) {
    return local + (this.gap ?? 0);
  }

  local(shared: number) {
    return shared - (this.gap ?? 0);
  }

  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private async measure() {
    for (let i = 0; i < pings && !this.closed; i++) {
      const sent = performance.now();
      const now = await api.get<{ now: number }>("/studio/clock").then((r) => r.now, () => null);
      const at = performance.now();
      if (now !== null) this.samples.push({ at, trip: at - sent, gap: now - (sent + at) / 2 });
      await pause(40);
    }
    if (this.closed) return;
    this.samples = this.samples.filter((s) => performance.now() - s.at < keptMs);
    const best = this.samples.reduce<Sample | null>((a, b) => (a && a.trip <= b.trip ? a : b), null);
    const first = this.gap === null;
    if (best) this.gap = best.gap;
    this.timer = setTimeout(() => void this.measure(), best ? againMs : retryMs);
    if (first && best) this.onReady();
  }
}
