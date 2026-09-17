import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Voice, VoiceCreateInput, VoicePatch } from "@opensuno/shared";
import { api } from "@/lib/api";
import { songKeys } from "@/features/songs/use-songs";

export const voiceKeys = { all: ["voices"] as const };

export function useVoices() {
  return useQuery({
    queryKey: voiceKeys.all,
    queryFn: () => api.get<Voice[]>("/voices"),
  });
}

export function useVoice(id: string | null) {
  const voices = useVoices();
  return { ...voices, voice: id ? (voices.data ?? []).find((v) => v.id === id) ?? null : null };
}

export function useVoiceMutations() {
  const client = useQueryClient();
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: voiceKeys.all });
    void client.invalidateQueries({ queryKey: songKeys.all });
  };
  const create = useMutation({ mutationFn: (body: VoiceCreateInput) => api.post<Voice>("/voices", body), onSuccess: invalidate });
  const patch = useMutation({
    mutationFn: ({ id, ...body }: VoicePatch & { id: string }) => api.patch<Voice>(`/voices/${id}`, body),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.del(`/voices/${id}`), onSuccess: invalidate });
  return { create, patch, remove };
}
