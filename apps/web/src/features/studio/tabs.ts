import type { StudioTrack } from "@runo/shared";
import type { BottomTab } from "./studio-store";

export const defaultTab = (track: StudioTrack | undefined, wanted: BottomTab | null): BottomTab | null => {
  if (!wanted || !track) return null;
  const tabs = tabsFor(track);
  return tabs.includes(wanted) ? wanted : (tabs[0] ?? null);
};

export function tabsFor(track: StudioTrack): BottomTab[] {
  if (track.type === "audio") return ["tune", "effects", "editor"];
  if (track.type === "drums") return track.regions.some((r) => r.kind === "midi") ? ["drums", "effects", "midi"] : ["drums", "effects"];
  if (track.type === "sampler") return ["sampler", "effects", "midi"];
  return ["instrument", "effects", "midi"];
}
