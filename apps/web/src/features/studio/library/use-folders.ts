import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { StudioBulk, StudioBulkDone, StudioFolder, StudioFolderCreate, StudioFolderPatch, StudioProjectSummary } from "@runo/shared";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";

const folderKey = ["studio", "folders"] as const;
const trashKey = ["studio", "trash"] as const;
const listKey = ["studio", "projects"] as const;

export const useFolders = () => useQuery({ queryKey: folderKey, queryFn: () => api.get<StudioFolder[]>("/studio/folders") });
export const useTrash = () => useQuery({ queryKey: trashKey, queryFn: () => api.get<StudioProjectSummary[]>("/studio/trash") });

export function useLibraryActions() {
  const client = useQueryClient();
  const refresh = () => {
    for (const queryKey of [folderKey, trashKey, listKey]) void client.invalidateQueries({ queryKey });
  };
  return {
    addFolder: useMutation({ mutationFn: (body: StudioFolderCreate) => api.post<StudioFolder>("/studio/folders", body), onSuccess: refresh }),
    changeFolder: useMutation({ mutationFn: ({ id, ...patch }: StudioFolderPatch & { id: string }) => api.patch<StudioFolder>(`/studio/folders/${id}`, patch), onSuccess: refresh }),
    removeFolder: useMutation({ mutationFn: (id: string) => api.del(`/studio/folders/${id}`), onSuccess: refresh }),
    place: useMutation({
      mutationFn: ({ id, folderId }: { id: string; folderId: string }) => api.put(`/studio/projects/${id}/place`, { folderId }),
      onMutate: ({ id, folderId }) => client.setQueryData<StudioProjectSummary[]>(listKey, (list) => list?.map((p) => (p.id === id ? { ...p, folderId } : p))),
      onSettled: refresh,
    }),
    bulk: useMutation({ mutationFn: (body: StudioBulk) => api.post<StudioBulkDone>("/studio/projects/bulk", body), onSettled: refresh }),
    restore: useMutation({ mutationFn: (id: string) => api.post(`/studio/projects/${id}/restore`), onSuccess: refresh }),
    purge: useMutation({ mutationFn: (id: string) => api.del(id ? `/studio/trash/${id}` : "/studio/trash"), onSuccess: refresh }),
    leave: useMutation({ mutationFn: (id: string) => api.del(`/studio/projects/${id}/people/me`), onSuccess: refresh }),
  };
}

export function useLibraryRefresh() {
  const client = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = onServerEvent((event) => {
      if (event.type !== "studio" || timer) return;
      timer = setTimeout(() => {
        timer = null;
        void client.invalidateQueries({ queryKey: listKey });
      }, 800);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [client]);
}

export function pathTo(folders: StudioFolder[], id: string) {
  const path: StudioFolder[] = [];
  for (let at = folders.find((f) => f.id === id); at && !path.includes(at); at = folders.find((f) => f.id === at?.parentId)) path.unshift(at);
  return path;
}

export function countIn(folders: StudioFolder[], projects: StudioProjectSummary[], id: string): number {
  return projects.filter((p) => p.folderId === id).length + folders.filter((f) => f.parentId === id).reduce((sum, f) => sum + countIn(folders, projects, f.id), 0);
}
