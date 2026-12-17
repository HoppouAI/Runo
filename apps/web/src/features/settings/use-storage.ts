import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LocationKey, LocationsPatch, StorageFolderKey, StorageDrives, StorageLocation, StorageReport } from "@runo/shared";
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

export const locationKeys = { all: ["storage", "locations"] as const };

export function useDrives() {
  return useQuery({ queryKey: ["storage", "drives"], queryFn: () => api.get<StorageDrives>("/storage/drives"), staleTime: 10000 });
}

export function useLocations() {
  return useQuery({ queryKey: locationKeys.all, queryFn: () => api.get<StorageLocation[]>("/storage/locations") });
}

export function useSaveLocations() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: LocationsPatch) => api.put<{ locations: StorageLocation[]; changed: LocationKey[] }>("/storage/locations", patch),
    onSuccess: (res) => {
      client.setQueryData(locationKeys.all, res.locations);
      for (const key of [["storage"], ["setup"], ["loras"], ["engine"]]) void client.invalidateQueries({ queryKey: key });
    },
  });
}
