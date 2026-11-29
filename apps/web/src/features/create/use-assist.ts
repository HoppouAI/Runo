import { useMutation } from "@tanstack/react-query";
import { tierInfo, type AssistTarget, type EnhanceRequestInput, type EnhanceResult, type LyricsRequestInput, type LyricsResult } from "@runo/shared";
import { api } from "@/lib/api";
import { useSettings } from "@/features/setup/use-setup";

function useAssistTarget(): AssistTarget {
  const tier = useSettings().data?.modelTier ?? "fast";
  return tierInfo[tier].engine === "yue2" ? "yue2" : "ace";
}

export function useEnhanceStyles() {
  const target = useAssistTarget();
  return useMutation({ mutationFn: (body: EnhanceRequestInput) => api.post<EnhanceResult>("/assist/enhance", { target, ...body }) });
}

export function useWriteLyrics() {
  const target = useAssistTarget();
  return useMutation({ mutationFn: (body: LyricsRequestInput) => api.post<LyricsResult>("/assist/lyrics", { target, ...body }) });
}
