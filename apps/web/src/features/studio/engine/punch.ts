import type { Anchor } from "./mark";
import type { Handle } from "./schedule";

export class Punch {
  private start: Anchor | null = null;

  constructor(private id: string) {}

  land(start: Anchor) {
    this.start ??= start;
  }

  until(id: string, time: number) {
    if (id !== this.id || !this.start) return Infinity;
    return time >= this.start.time - 0.0001 ? -Infinity : this.start.beat;
  }

  cut(id: string, made: Handle[]) {
    const { start } = this;
    if (id !== this.id || !start) return made;
    for (const handle of made) {
      if (handle.start >= start.time) handle.kill();
      else if (handle.end > start.time) handle.stop(start.time);
    }
    return made.filter((h) => h.start < start.time).map((h) => ({ ...h, end: Math.min(h.end, start.time + 0.05) }));
  }
}
