import { abcSeconds, type FlashRequestInput, type Song } from "@runo/shared";

const wordCount = (text: string) => (text.replace(/\[[^\]]*\]/g, " ").match(/[\p{L}\p{N}']+/gu) ?? []).length;

export function shortestCover(source: Song, lyrics: string) {
  const before = wordCount(source.lyrics);
  const now = wordCount(lyrics);
  const kept = before > 0 && now > 0 ? Math.min(1, now / before) : 1;
  return source.duration * 0.5 * kept;
}

export function expectedLength(source: Song, request: Pick<FlashRequestInput, "lyrics" | "score">) {
  const scored = request.score ? abcSeconds(request.score) : null;
  if (scored) return scored;
  const before = wordCount(source.lyrics);
  const now = wordCount(request.lyrics);
  const words = before > 0 && now > 0 ? Math.min(1.6, Math.max(0.4, 1 + (now / before - 1) * 0.7)) : 1;
  return source.duration * words;
}

export function steerLength(planned: number, expected: number) {
  if (!(expected > 0) || !(planned > 0)) return planned;
  return Math.round(expected * Math.min(1.3, Math.max(0.75, (planned / expected) ** 0.3)));
}

export function steerPlan(plan: string, expected: number) {
  if (!plan.includes("</think>")) return "";
  return plan.replace(/^duration: *([\d.]+)/m, (_, planned: string) => `duration: ${steerLength(Number(planned), expected)}`);
}

export type PlanPins = Pick<FlashRequestInput, "bpm" | "duration" | "keyscale" | "timesignature">;

export function planPins(metadata: Record<string, string>): PlanPins | null {
  const duration = Number(metadata.duration);
  const bpm = Number(metadata.bpm);
  if (!(duration > 0) || !(bpm > 0 && bpm <= 300)) return null;
  return { bpm, duration, ...(metadata.keyscale ? { keyscale: metadata.keyscale } : {}), ...(metadata.timesignature ? { timesignature: metadata.timesignature } : {}) };
}

export async function planCover(write: (lora: boolean) => Promise<Record<string, string> | null>, shortest: number) {
  const own = planPins((await write(true)) ?? {});
  if (own && (own.duration ?? 0) >= shortest) return own;
  return planPins((await write(false)) ?? {}) ?? own;
}

export function planTogether(count: number) {
  const planned = new Set<number>();
  let open = () => {};
  const everyone = new Promise<void>((resolve) => {
    open = resolve;
  });
  return {
    arrive(clip: number) {
      planned.add(clip);
      if (planned.size >= count) open();
    },
    wait(stop: AbortSignal) {
      if (stop.aborted) return Promise.resolve();
      return Promise.race([everyone, new Promise<void>((resolve) => stop.addEventListener("abort", () => resolve(), { once: true }))]);
    },
  };
}
