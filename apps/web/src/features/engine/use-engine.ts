import { useQuery } from "@tanstack/react-query";
import type { EngineStatus, FlashStatus, RunoStatus, Yue2Status } from "@runo/shared";
import { api } from "@/lib/api";

export const engineKeys = { status: ["engine", "status"] as const, yue2: ["engine", "yue2"] as const, flash: ["engine", "flash"] as const, runo: ["engine", "runo"] as const };

export function useRunoStatus() {
  return useQuery({
    queryKey: engineKeys.runo,
    queryFn: () => api.get<RunoStatus>("/engine/runo"),
    refetchInterval: (query) => (query.state.data?.state === "starting" || query.state.data?.engines.some((e) => e.state === "starting") ? 1500 : 5000),
    retry: false,
  });
}

export function useFlashStatus() {
  return useQuery({
    queryKey: engineKeys.flash,
    queryFn: () => api.get<FlashStatus>("/engine/flash/status"),
    refetchInterval: (query) => (query.state.data?.state === "starting" ? 1500 : 30000),
    retry: false,
  });
}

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
