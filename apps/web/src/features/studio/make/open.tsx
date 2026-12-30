import { Sparkles, WandSparkles } from "lucide-react";
import type { AuthState, StudioTrack } from "@runo/shared";
import type { MenuItemSpec } from "@/components/ui/menu";
import { authKeys } from "@/features/auth/use-auth";
import { useSees } from "@/features/auth/use-parts";
import { queryClient } from "@/lib/query-client";
import { isMobile } from "@/lib/use-mobile";
import { useStudio } from "../studio-store";
import { useMake } from "./make-store";
import { coverable, coverPart } from "./source";

function mayMake() {
  const parts = queryClient.getQueryData<AuthState>(authKeys.me)?.parts;
  return (!parts || parts.includes("create")) && useStudio.getState().rights.edit;
}

export function useMayMake() {
  const sees = useSees();
  return useStudio((s) => s.rights.edit) && sees("create");
}

export function openMake() {
  useMake.setState({ tab: "song" });
  useStudio.getState().set({ side: "make", ...(isMobile() ? { bottom: null } : {}) });
}

export const makeItems = (): MenuItemSpec[] => (mayMake() ? [{ label: "Generate a Song", icon: <Sparkles />, onClick: openMake }] : []);

export function coverItems(track: StudioTrack, regionId?: string): MenuItemSpec[] {
  if (!mayMake()) return [];
  const usable = coverable(track) && useStudio.getState().rights.export;
  return [{ label: regionId ? "Cover This Clip" : "Cover This Track", icon: <WandSparkles />, disabled: !usable, onClick: () => void coverPart(regionId ? "clip" : "track", regionId ?? track.id) }];
}
