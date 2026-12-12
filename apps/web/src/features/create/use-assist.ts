import { useMutation } from "@tanstack/react-query";
import { tierInfo, type AssistTarget, type EnhanceRequestInput, type EnhanceResult, type LyricsRequestInput, type LyricsResult } from "@runo/shared";
import { api } from "@/lib/api";
import { useSettings } from "@/features/setup/use-setup";

function useAssistTarget(): AssistTarget {
  const engine = tierInfo[useSettings().data?.modelTier ?? "fast"].engine;
  return engine === "yue2" ? "yue2" : engine === "flash" ? "flash" : "ace";
}

export function useEnhanceStyles() {
  const target = useAssistTarget();
  return useMutation({ mutationFn: (body: EnhanceRequestInput) => api.post<EnhanceResult>("/assist/enhance", { target, ...body }) });
}

export function useWriteLyrics() {
  const target = useAssistTarget();
  return useMutation({ mutationFn: (body: LyricsRequestInput) => api.post<LyricsResult>("/assist/lyrics", { target, ...body }) });
}
