import type { Handle } from "./schedule";

export class Sounding {
  private handles = new Map<string, Handle[]>();

  has(id: string) {
    return this.handles.has(id);
  }

  add(id: string, made: Handle[], now: number) {
    if (made.length > 0) this.handles.set(id, [...(this.handles.get(id) ?? []).filter((h) => h.end > now), ...made]);
  }

  stop(id: string, now: number) {
    for (const handle of this.handles.get(id) ?? []) {
      if (handle.start > now) handle.kill();
      else handle.stop(now);
    }
    this.handles.delete(id);
  }

  cutLive(id: string, now: number) {
    const all = this.handles.get(id) ?? [];
    const cut = all.filter((h) => !h.rendered && h.end > now);
    for (const handle of cut) handle.kill();
    if (cut.length > 0) this.handles.set(id, all.filter((h) => !cut.includes(h)));
    return cut.length > 0;
  }

  stopAll(now: number) {
    for (const id of [...this.handles.keys()]) this.stop(id, now);
  }
}
