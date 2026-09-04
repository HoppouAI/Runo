import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SavedStyle, SavedStylePatch } from "@opensuno/shared";
import { api } from "@/lib/api";

export const styleKeys = { all: ["styles"] as const };

export function useSavedStyles() {
  return useQuery({
    queryKey: styleKeys.all,
    queryFn: () => api.get<SavedStyle[]>("/styles"),
  });
}

export function useSavedStyleMutations() {
  const client = useQueryClient();
  const invalidate = () => void client.invalidateQueries({ queryKey: styleKeys.all });
  const create = useMutation({ mutationFn: (body: { name: string; body: string }) => api.post<SavedStyle>("/styles", body), onSuccess: invalidate });
  const patch = useMutation({
    mutationFn: ({ id, ...body }: SavedStylePatch & { id: string }) => api.patch<SavedStyle>(`/styles/${id}`, body),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.del(`/styles/${id}`), onSuccess: invalidate });
  return { create, patch, remove };
}
