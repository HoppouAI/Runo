import { useQuery } from "@tanstack/react-query";
import type { EngineStatus, Yue2Status } from "@opensuno/shared";
import { api } from "@/lib/api";

export const engineKeys = { status: ["engine", "status"] as const, yue2: ["engine", "yue2"] as const };

export function useEngineStatus() {
  return useQuery({
    queryKey: engineKeys.status,
    queryFn: () => api.get<EngineStatus>("/engine/status"),
    refetchInterval: (query) => (query.state.data?.state === "starting" ? 1500 : 15000),
    retry: false,
  });
}

export function useYue2Status() {
  return useQuery({
    queryKey: engineKeys.yue2,
    queryFn: () => api.get<Yue2Status>("/engine/yue2/status"),
    refetchInterval: (query) => (query.state.data?.state === "starting" ? 1500 : 30000),
    retry: false,
  });
}
