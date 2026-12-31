import { create } from "zustand";
import type { StudioProjectSummary } from "@runo/shared";
import { newSelection } from "@/features/songs/selection-store";

export const usePicked = newSelection();
export const useSelecting = create<{ on: boolean }>()(() => ({ on: false }));

export function setSelecting(on: boolean) {
  usePicked.getState().clear();
  useSelecting.setState({ on });
}

export const isTheirs = (p: StudioProjectSummary) => p.owner !== null;
