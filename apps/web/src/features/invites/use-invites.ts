import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthState, CreateInvite, GuestJoined, Invite, InvitePatch, InvitePreview, JoinInvite } from "@runo/shared";
import { api } from "@/lib/api";
import { useSettings } from "@/features/setup/use-setup";
import { authKeys } from "@/features/auth/use-auth";

const invitesKey = (all: boolean) => ["invites", all ? "all" : "mine"] as const;

export function useInvites(all = false) {
  return useQuery({ queryKey: invitesKey(all), queryFn: () => api.get<Invite[]>(`/invites${all ? "?all=1" : ""}`) });
}

export function useCreateInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateInvite) => api.post<Invite>("/invites", body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["invites"] }),
  });
}

export function usePatchInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: InvitePatch }) => api.patch<Invite>(`/invites/${id}`, patch),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["invites"] }),
  });
}

export function useDeleteInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/invites/${id}`),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["invites"] }),
  });
}

export function useInvitePreview(code: string) {
  return useQuery({ queryKey: ["invite-preview", code], queryFn: () => api.get<InvitePreview>(`/auth/invite/${encodeURIComponent(code)}`), retry: false });
}

export function useJoinAsGuest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: JoinInvite) => api.post<GuestJoined>("/auth/invite/guest", body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: authKeys.me }),
  });
}

export function useJoinWithDiscord() {
  return useMutation({
    mutationFn: (body: JoinInvite) => api.post<{ url: string }>("/auth/invite/discord", body),
    onSuccess: ({ url }) => window.location.assign(url),
  });
}

export const connectPath = () => (window.location.pathname === "/connect" ? `/connect${window.location.search}` : "");
export const nextPath = () => connectPath() || (/^\/studio\/(join|preset)\//.test(window.location.pathname) ? window.location.pathname : "");

export function useGuestKeyLogin() {
  return useMutation({
    mutationFn: (key: string) => api.post<AuthState>("/auth/guest", { key }),
    onSuccess: () => window.location.assign(nextPath() || "/create"),
  });
}

export function useNewGuestKey() {
  return useMutation({ mutationFn: () => api.post<GuestJoined>("/auth/guest/key") });
}

export function formatInviteCode(code: string) {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export function useInviteUrl() {
  const base = (useSettings().data?.publicUrl.trim() || window.location.origin).replace(/\/+$/, "");
  return (code: string) => `${base}/invite/${formatInviteCode(code)}`;
}
