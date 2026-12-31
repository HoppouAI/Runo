import type { StudioDoc } from "@runo/shared";
import { useStudio } from "../studio-store";
import { loadDoc, regionBuffer, splitOf, studioRate } from "./assets";
import { focusOn, lightEnough, mustWait } from "./freeze";
import { masterLag } from "./master";
import { museReady } from "./muse";

export type Mark = { beat: number; at: number };
export type Anchor = { time: number; beat: number };

export function openContext() {
  if (typeof AudioWorkletNode === "undefined" || !window.isSecureContext) throw new Error("Studio needs a secure page. Open Runo with https or on this computer.");
  return new AudioContext({ sampleRate: studioRate, latencyHint: "interactive" });
}

export const heardLate = (ctx: AudioContext) => masterLag() + (ctx.outputLatency || ctx.baseLatency || 0);

export function along({ cycle }: StudioDoc, beat: number, by: number) {
  const to = beat + by;
  const length = cycle.end - cycle.start;
  if (!cycle.on || length <= 0.05 || beat >= cycle.end || to < cycle.end) return to;
  return cycle.start + ((to - cycle.end) % length);
}

export function anchorAt(anchors: Anchor[], time: number) {
  let found = anchors[0];
  for (const a of anchors) if (a.time <= time) found = a;
  return found;
}

export async function soundsReady(from: number, wanted: () => boolean) {
  const { doc, set } = useStudio.getState();
  if (!museReady(doc) || doc.tracks.some((t) => t.regions.some((r) => r.kind === "audio" && !regionBuffer(r) && !splitOf(r)))) {
    set({ busy: "Loading audio" });
    await loadDoc(doc);
    set({ busy: "" });
  }
  focusOn(from);
  if (!wanted() || !mustWait()) return;
  set({ busy: "Getting effects ready" });
  await lightEnough();
  set({ busy: "" });
}
