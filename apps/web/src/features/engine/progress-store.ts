import { create } from "zustand";
import type { Progress } from "@opensuno/shared";

type ProgressState = {
  progress: Progress | null;
  synced: boolean;
  set: (progress: Progress | null) => void;
  reset: () => void;
};

export const useProgress = create<ProgressState>((set) => ({
  progress: null,
  synced: false,
  set: (progress) => set({ progress, synced: true }),
  reset: () => set({ progress: null, synced: false }),
}));

export const phaseLabel: Record<Progress["phase"], string> = {
  queued: "Queued",
  compose: "Compose",
  encode: "Prepare",
  analyze: "Analyze",
  render: "Render",
  decode: "Decode",
  save: "Save",
};

export function progressFraction(p: Progress) {
  const index = Math.max(0, p.steps.indexOf(p.phase));
  const within = p.total > 0 ? Math.min(1, p.step / p.total) : 0;
  return Math.min(1, (index + within) / Math.max(1, p.steps.length));
}
