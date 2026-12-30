import type { StudioView } from "@runo/shared";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";
import { viewOf, type OwnView } from "../own-view";
import { useStudio } from "../studio-store";
import { clientId } from "./use-people";

const gatherMs = 60;

export class SameView {
  private waiting: OwnView = {};
  private timer: ReturnType<typeof setTimeout> | null = null;
  private hearing = false;
  private stops: (() => void)[];

  constructor(
    private projectId: string,
    private since: number,
    private others: () => number,
  ) {
    this.stops = [
      useStudio.subscribe((s, p) => {
        if (this.hearing || s.own === p.own || s.base !== p.base || s.projectId !== projectId) return;
        const now = viewOf(s.doc);
        for (const key of new Set([...Object.keys(s.own), ...Object.keys(p.own)])) {
          const value = now[key];
          if (s.own[key] !== p.own[key] && value !== undefined) this.waiting[key] = value;
        }
        this.timer ??= setTimeout(() => this.flush(), gatherMs);
      }),
      onServerEvent((event) => {
        if (event.type === "studioView" && event.projectId === projectId && event.clientId !== clientId) this.hear(event);
      }),
    ];
  }

  tellAll() {
    this.send(true, useStudio.getState().own);
  }

  close() {
    this.flush();
    for (const stop of this.stops) stop();
  }

  private flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const values = this.waiting;
    this.waiting = {};
    if (Object.keys(values).length > 0) this.send(false, values);
  }

  private send(whole: boolean, values: OwnView) {
    if (this.others() === 0) return;
    void api.post(`/studio/projects/${this.projectId}/view`, { clientId, since: this.since, whole, values } satisfies StudioView).catch(() => undefined);
  }

  private hear({ clientId: from, since, whole, values }: StudioView) {
    const later = since > this.since || (since === this.since && from > clientId);
    if (whole && later) return this.tellAll();
    this.hearing = true;
    useStudio.getState().wear(values, whole);
    this.hearing = false;
  }
}
