import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { allSiteParts, type AuthState, type SitePart } from "@runo/shared";
import { api } from "@/lib/api";
import { authKeys } from "./use-auth";

const homes: [SitePart, string][] = [
  ["create", "/create"],
  ["library", "/library"],
  ["studio", "/studio"],
  ["voice", "/voice"],
  ["notes", "/notes"],
  ["guide", "/guide"],
  ["connector", "/settings/connector"],
];

const everything = allSiteParts();

export const homeFor = (parts: readonly SitePart[]) => homes.find(([part]) => parts.includes(part))?.[1] ?? "/settings";

export function useParts() {
  return useQuery({ queryKey: authKeys.me, queryFn: () => api.get<AuthState>("/auth/me"), staleTime: 60_000, select: (state) => state.parts }).data ?? everything;
}

export function useSees() {
  const parts = useParts();
  return useCallback((part: SitePart) => parts.includes(part), [parts]);
}
