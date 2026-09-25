import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthState, User, UserRole } from "@opensuno/shared";
import { api, authLostEvent } from "@/lib/api";

export const authKeys = { me: ["auth", "me"] as const, users: ["auth", "users"] as const };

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
    onSuccess: () => void client.invalidateQueries({ queryKey: authKeys.users }),
  });
}
