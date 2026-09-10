import { voiceRefMaxParts, voiceRefMaxSeconds, voiceRefMinPart, voiceRefSeconds, type VoiceRange } from "@opensuno/shared";

export const snap = (t: number) => Math.round(t * 10) / 10;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function rangesTotal(ranges: VoiceRange[]) {
  return ranges.reduce((sum, r) => sum + (r.end - r.start), 0);
}

export function sortRanges(ranges: VoiceRange[]) {
  return [...ranges].sort((a, b) => a.start - b.start);
}

export function defaultVoiceRanges(duration: number): VoiceRange[] {
  const end = Math.floor(duration * 10) / 10;
  if (end <= voiceRefSeconds) return [{ start: 0, end }];
  const part = voiceRefSeconds / 3;
  const third = snap(end / 3);
  return [
    { start: 0, end: part },
    { start: third, end: third + part },
    { start: snap(end - part), end },
  ];
}

export function canAddPart(sorted: VoiceRange[]) {
  return sorted.length < voiceRefMaxParts && voiceRefMaxSeconds - rangesTotal(sorted) >= voiceRefMinPart;
}

export function createBounds(sorted: VoiceRange[], anchor: number, duration: number) {
  const lo = Math.max(0, ...sorted.filter((r) => r.end <= anchor).map((r) => r.end));
  const hi = Math.min(duration, ...sorted.filter((r) => r.start >= anchor).map((r) => r.start));
  return { lo, hi, remaining: Math.max(0, voiceRefMaxSeconds - rangesTotal(sorted)) };
}

export function draftFrom(sorted: VoiceRange[], anchor: number, t: number, duration: number): VoiceRange {
  const { lo, hi, remaining } = createBounds(sorted, anchor, duration);
  let start = clamp(Math.min(anchor, t), lo, hi);
  let end = clamp(Math.max(anchor, t), lo, hi);
  if (end - start > remaining) {
    if (t >= anchor) end = start + remaining;
    else start = end - remaining;
  }
  return { start, end };
}

export function trimRange(sorted: VoiceRange[], index: number, edge: "start" | "end", t: number, duration: number): VoiceRange[] {
  const r = sorted[index];
  if (!r) return sorted;
  const prevEnd = sorted[index - 1]?.end ?? 0;
  const nextStart = sorted[index + 1]?.start ?? duration;
  const maxLen = voiceRefMaxSeconds - (rangesTotal(sorted) - (r.end - r.start));
  const next = [...sorted];
  next[index] =
    edge === "start"
      ? { start: clamp(t, Math.max(prevEnd, r.end - maxLen), r.end - voiceRefMinPart), end: r.end }
      : { start: r.start, end: clamp(t, r.start + voiceRefMinPart, Math.min(nextStart, r.start + maxLen)) };
  return next;
}

export function moveRange(sorted: VoiceRange[], index: number, start: number, duration: number): VoiceRange[] {
  const r = sorted[index];
  if (!r) return sorted;
  const prevEnd = sorted[index - 1]?.end ?? 0;
  const nextStart = sorted[index + 1]?.start ?? duration;
  const len = r.end - r.start;
  const s = clamp(snap(start), prevEnd, nextStart - len);
  const next = [...sorted];
  next[index] = { start: s, end: s + len };
  return next;
}

export type View = { zoom: number; start: number };

export const minWindow = 8;

export function maxZoom(duration: number) {
  return Math.max(1, duration / minWindow);
}

export function windowOf(duration: number, zoom: number) {
  return duration / Math.max(1, zoom);
}

export function clampView(view: View, duration: number): View {
  const zoom = clamp(view.zoom, 1, maxZoom(duration));
  const window = windowOf(duration, zoom);
  return { zoom, start: clamp(view.start, 0, Math.max(0, duration - window)) };
}

export function zoomAround(view: View, factor: number, focus: number, duration: number): View {
  const zoom = clamp(view.zoom * factor, 1, maxZoom(duration));
  const before = windowOf(duration, view.zoom);
  const after = windowOf(duration, zoom);
  const start = focus - (focus - view.start) * (after / before);
  return clampView({ zoom, start }, duration);
}

const tickSteps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];

export function tickStep(windowSeconds: number, widthPx: number, minGapPx = 72) {
  const perPx = windowSeconds / Math.max(1, widthPx);
  return tickSteps.find((s) => s / perPx >= minGapPx) ?? tickSteps[tickSteps.length - 1]!;
}

export function formatClock(t: number, fine = false) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return fine ? `${m}:${s.toFixed(1).padStart(4, "0")}` : `${m}:${String(Math.floor(s)).padStart(2, "0")}`;
}
