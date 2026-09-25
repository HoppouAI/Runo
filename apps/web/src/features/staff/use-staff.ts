import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ServerMonitor, StaffJobs } from "@opensuno/shared";
import { api } from "@/lib/api";

export const staffKeys = { jobs: ["staff", "jobs"] as const, monitor: (hours: number) => ["staff", "monitor", hours] as const };

export function useStaffJobs() {
  return useQuery({ queryKey: staffKeys.jobs, queryFn: () => api.get<StaffJobs>("/staff/jobs"), refetchInterval: 2000 });
}

export function useStaffCancel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: boolean }>(`/staff/jobs/${id}/cancel`),
    onSettled: () => void client.invalidateQueries({ queryKey: staffKeys.jobs }),
  });
}

export function useServerMonitor(hours: number) {
  return useQuery({ queryKey: staffKeys.monitor(hours), queryFn: () => api.get<ServerMonitor>(`/staff/monitor?hours=${hours}`), refetchInterval: 10_000 });
}

export function useClearIncidents() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.del<{ ok: boolean }>("/staff/incidents"),
    onSettled: () => void client.invalidateQueries({ queryKey: ["staff", "monitor"] }),
  });
}
