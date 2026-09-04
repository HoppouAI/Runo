import { create } from "zustand";
import { persist } from "zustand/middleware";

type UiState = {
  sidebarCollapsed: boolean;
  workspacesCollapsed: boolean;
  queueOpen: boolean;
  detailsOpen: boolean;
  createFormWidth: number;
  detailsWidth: number;
  toggleSidebar: () => void;
  toggleWorkspaces: () => void;
  toggleQueue: () => void;
  setQueueOpen: (open: boolean) => void;
  toggleDetails: () => void;
  setDetailsOpen: (open: boolean) => void;
  setCreateFormWidth: (width: number) => void;
  setDetailsWidth: (width: number) => void;
};

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      workspacesCollapsed: false,
      queueOpen: false,
      detailsOpen: true,
      createFormWidth: 450,
      detailsWidth: 300,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleWorkspaces: () => set((s) => ({ workspacesCollapsed: !s.workspacesCollapsed })),
      toggleQueue: () => set((s) => ({ queueOpen: !s.queueOpen })),
      setQueueOpen: (queueOpen) => set({ queueOpen }),
      toggleDetails: () => set((s) => ({ detailsOpen: !s.detailsOpen, queueOpen: false })),
      setDetailsOpen: (detailsOpen) => set({ detailsOpen }),
      setCreateFormWidth: (createFormWidth) => set({ createFormWidth }),
      setDetailsWidth: (detailsWidth) => set({ detailsWidth }),
    }),
    {
      name: "opensuno-ui",
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, workspacesCollapsed: s.workspacesCollapsed, detailsOpen: s.detailsOpen, createFormWidth: s.createFormWidth, detailsWidth: s.detailsWidth }),
    },
  ),
);
