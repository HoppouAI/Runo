import { useEffect } from "react";
import type { StudioPlay } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";
import { say } from "../actions";
import { along } from "../engine/mark";
import { player } from "../engine/player";
import { secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { SharedClock } from "./clock";
import { SameView } from "./same-view";
import { clientId, useHere, useSync } from "./use-people";

const headStart = 0.35;
const rollingMs = 1000;
const stillMs = 5000;
const near = 0.035;
const far = 0.25;
const tooFarMs = 120_000;

const synced = () => useHere.getState().here.filter((h) => h.sync);

class Together {
  private stamp = 0;
  private by = "";
  private heard: StudioPlay | null = null;
  private joining = false;
  private misses = 0;
  private sentAt = 0;
  private known: Set<string> | null = null;
  private view: SameView | null = null;
  private clock = new SharedClock(() => this.start());
  private stops: (() => void)[] = [];

  constructor(private projectId: string) {}

  private start() {
    player.moved = () => this.claim();
    this.view = new SameView(this.projectId, this.clock.shared(performance.now()), () => synced().length);
    this.meet();
    this.view.tellAll();
    this.stops.push(
      useHere.subscribe(() => this.meet()),
      onServerEvent((event) => {
        if (event.type === "studioPlay" && event.projectId === this.projectId && event.clientId !== clientId) this.hear(event);
      }),
    );
    const beat = setInterval(() => {
      if (this.leads() && performance.now() - this.sentAt >= (player.playing ? rollingMs : stillMs) - 50) this.tell();
    }, 250);
    this.stops.push(() => clearInterval(beat));
    if (player.playing && !synced().some((h) => h.playing)) this.claim();
  }

  private meet() {
    const now = synced().map((h) => h.clientId);
    const fresh = now.some((id) => !this.known?.has(id));
    if (fresh && this.known) this.view?.tellAll();
    this.known = new Set(now);
    player.headStart = now.length > 0 ? headStart : 0;
    if (fresh && this.leads()) this.tell();
  }

  private leads() {
    if (this.stamp === 0) return false;
    if (this.by === clientId) return true;
    const ids = synced().map((h) => h.clientId);
    if (ids.includes(this.by) || ids.some((id) => id < clientId)) return false;
    this.by = clientId;
    return true;
  }

  private claim() {
    if (this.by !== clientId && useStudio.getState().recording && !player.playing) return;
    this.stamp = Math.max(this.clock.shared(performance.now()), this.stamp + 1);
    this.by = clientId;
    this.tell();
  }

  private tell() {
    if (synced().length === 0) return;
    this.sentAt = performance.now();
    const { beat, at } = player.mark();
    void api.post(`/studio/projects/${this.projectId}/play`, { clientId, stamp: this.stamp, playing: player.playing, beat, at: this.clock.shared(at) } satisfies StudioPlay).catch(() => undefined);
  }

  private hear(play: StudioPlay) {
    if (play.stamp < this.stamp || play.at > this.clock.shared(performance.now()) + tooFarMs) return;
    const fresh = play.stamp > this.stamp;
    this.stamp = play.stamp;
    this.by = play.clientId;
    this.heard = play;
    if (useStudio.getState().recording) return;
    if (!play.playing) {
      if (!player.playing && !this.joining) return;
      player.halt();
      player.place(play.beat);
      return;
    }
    if (this.joining) return;
    const off = player.playing ? Math.abs(this.drift(play)) : Infinity;
    this.misses = off > near ? this.misses + 1 : 0;
    if (off > far || this.misses > 1 || (fresh && this.misses > 0)) this.join();
  }

  private drift({ beat, at }: StudioPlay) {
    const { doc } = useStudio.getState();
    const spb = secondsPerBeat(doc.bpm);
    const { cycle } = doc;
    const length = cycle.end - cycle.start;
    const gone = (performance.now() - this.clock.local(at)) / 1000;
    const off = player.position() - along(doc, beat, Math.max(0, gone) / spb);
    const wraps = cycle.on && length > 0.05 && Math.abs(off) > length / 2 && Math.abs(off) <= length;
    return (wraps ? off - Math.sign(off) * length : off) * spb;
  }

  private join() {
    this.joining = true;
    this.misses = 0;
    const target = () => (this.heard?.playing ? { beat: this.heard.beat, at: this.clock.local(this.heard.at) } : null);
    void player
      .follow(target)
      .catch(say)
      .finally(() => (this.joining = false));
  }

  close() {
    this.clock.close();
    this.view?.close();
    for (const stop of this.stops) stop();
    player.moved = null;
    player.headStart = 0;
  }
}

export function useSyncPlayback(id: string) {
  const on = useSync((s) => s.on);
  useEffect(() => {
    if (!on) return;
    const together = new Together(id);
    return () => together.close();
  }, [id, on]);
  useEffect(() => {
    const told = new Set<string>();
    const look = () => {
      for (const h of synced()) {
        if (told.has(h.clientId)) continue;
        told.add(h.clientId);
        if (!useSync.getState().on) toast.info(`${h.name} turned on Sync. Turn yours on too and you hear the same thing at the same time`);
      }
    };
    look();
    return useHere.subscribe(look);
  }, [id]);
}
