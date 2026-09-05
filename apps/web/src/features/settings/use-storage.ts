import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { StorageFolderKey, StorageReport } from "@opensuno/shared";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/toaster";

export const storageKeys = { all: ["storage"] as const };

export function useStorage() {
  return useQuery({
    queryKey: storageKeys.all,
    queryFn: () => api.get<StorageReport>("/storage"),
    staleTime: 10000,
  });
}

export function useClearStorage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ key }: { key: StorageFolderKey; label: string }) => api.post<{ ok: boolean; removed: number }>("/storage/clear", { key }),
    onSuccess: (_data, vars) => {
      void client.invalidateQueries({ queryKey: storageKeys.all });
      toast.success(`Cleared ${vars.label}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });
}
