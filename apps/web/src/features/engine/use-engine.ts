import { useQuery } from "@tanstack/react-query";
import type { EngineStatus } from "@opensuno/shared";
import { api } from "@/lib/api";

export const engineKeys = { status: ["engine", "status"] as const };

export function useEngineStatus() {
  return useQuery({
    queryKey: engineKeys.status,
    queryFn: () => api.get<EngineStatus>("/engine/status"),
    refetchInterval: (query) => (query.state.data?.state === "starting" ? 1500 : 15000),
    retry: false,
  });
}

