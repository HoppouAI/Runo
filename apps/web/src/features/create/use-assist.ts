import { useMutation } from "@tanstack/react-query";
import type { EnhanceRequestInput, EnhanceResult, LyricsRequestInput, LyricsResult } from "@opensuno/shared";
import { api } from "@/lib/api";

export function useEnhanceStyles() {
  return useMutation({ mutationFn: (body: EnhanceRequestInput) => api.post<EnhanceResult>("/assist/enhance", body) });
}

export function useWriteLyrics() {
  return useMutation({ mutationFn: (body: LyricsRequestInput) => api.post<LyricsResult>("/assist/lyrics", body) });
}
