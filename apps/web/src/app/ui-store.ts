import { create } from "zustand";
import { persist } from "zustand/middleware";

type UiState = {
  sidebarCollapsed: boolean;
  workspacesCollapsed: boolean;
  queueOpen: boolean;
  createFormWidth: number;
  toggleSidebar: () => void;
  toggleWorkspaces: () => void;
  toggleQueue: () => void;
  setQueueOpen: (open: boolean) => void;
  setCreateFormWidth: (width: number) => void;
};

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      workspacesCollapsed: false,
      queueOpen: false,
      createFormWidth: 450,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleWorkspaces: () => set((s) => ({ workspacesCollapsed: !s.workspacesCollapsed })),
      toggleQueue: () => set((s) => ({ queueOpen: !s.queueOpen })),
      setQueueOpen: (queueOpen) => set({ queueOpen }),
      setCreateFormWidth: (createFormWidth) => set({ createFormWidth }),
    }),
    { name: "opensuno-ui", partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, workspacesCollapsed: s.workspacesCollapsed, createFormWidth: s.createFormWidth }) },
  ),
);
