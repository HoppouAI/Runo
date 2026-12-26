import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthState, User, UserRole, UserStats } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api, authLostEvent } from "@/lib/api";

export const authKeys = { me: ["auth", "me"] as const, users: ["auth", "users"] as const, stats: ["auth", "stats"] as const };

export function useAuth() {
  const client = useQueryClient();
  useEffect(() => {
    const lost = () => void client.invalidateQueries({ queryKey: authKeys.me });
    window.addEventListener(authLostEvent, lost);
    return () => window.removeEventListener(authLostEvent, lost);
  }, [client]);
  return useQuery({ queryKey: authKeys.me, queryFn: () => api.get<AuthState>("/auth/me"), staleTime: 60_000 });
}

export function useMe() {
  return useAuth().data?.user ?? null;
}

export function useIsStaff() {
  return useMe()?.role === "staff";
}

export function useLogout() {
  return useMutation({
    mutationFn: () => api.post<{ ok: boolean }>("/auth/logout"),
    onSettled: () => window.location.assign("/"),
  });
}

export function useUsers(enabled: boolean) {
  return useQuery({ queryKey: authKeys.users, queryFn: () => api.get<User[]>("/users"), enabled });
}

export function useSetRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) => api.patch<User>(`/users/${id}`, { role }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: authKeys.users });
      void client.invalidateQueries({ queryKey: authKeys.stats });
    },
  });
}

export function usePromote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, promoted }: { id: string; promoted: boolean }) => api.patch<User>(`/users/${id}`, { promoted }),
    onSuccess: (user) => {
      toast.success(user.promoted ? `${user.displayName} has a full account now, they sign in the same way as before` : `${user.displayName} is back on their invite's song limit`);
      for (const queryKey of [authKeys.users, authKeys.stats, ["invites"]]) void client.invalidateQueries({ queryKey });
    },
    onError: (e) => toast.error(e.message),
  });
}

export function useUserStats() {
  return useQuery({ queryKey: authKeys.stats, queryFn: () => api.get<UserStats[]>("/users/stats"), refetchInterval: 30_000 });
}

export function useImpersonate() {
  return useMutation({
    mutationFn: (userId: string) => api.post<AuthState>("/auth/impersonate", { userId }),
    onSuccess: () => window.location.assign("/create"),
  });
}

export function useStopImpersonating() {
  return useMutation({
    mutationFn: () => api.del<{ ok: boolean }>("/auth/impersonate"),
    onSettled: () => window.location.assign("/staff"),
  });
}
