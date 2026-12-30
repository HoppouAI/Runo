import { useQuery } from "@tanstack/react-query";
import type { StudioProjectSummary } from "@runo/shared";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/query-client";

export const listKey = ["studio", "projects"] as const;

export const refreshProjects = () => void queryClient.invalidateQueries({ queryKey: listKey });

export const useProjects = (enabled = true) => useQuery({ queryKey: listKey, queryFn: () => api.get<StudioProjectSummary[]>("/studio/projects"), enabled });
