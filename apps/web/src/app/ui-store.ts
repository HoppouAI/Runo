import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Song } from "@opensuno/shared";

const narrow = () => window.matchMedia("(max-width: 1199px)").matches;

export type MobileSheet = "player" | "queue" | "details" | "more" | null;

type UiState = {
  mobileSheet: MobileSheet;
  detailsDrawer: boolean;
  createTabbed: boolean;
  setCreateTabbed: (tabbed: boolean) => void;
  createView: "form" | "songs";
  setMobileSheet: (sheet: MobileSheet) => void;
  setCreateView: (view: "form" | "songs") => void;
  sidebarCollapsed: boolean;
  workspacesCollapsed: boolean;
  queueOpen: boolean;
  detailsOpen: boolean;
  detailsSong: Song | null;
  youtubeOpen: boolean;
  createFormWidth: number;
  detailsWidth: number;
  stylesView: "list" | "grid";
  setStylesView: (view: "list" | "grid") => void;
  toggleSidebar: () => void;
  toggleWorkspaces: () => void;
  toggleQueue: () => void;
  setQueueOpen: (open: boolean) => void;
  toggleDetails: () => void;
  setDetailsOpen: (open: boolean) => void;
  showDetails: (song: Song) => void;
  clearDetailsSong: () => void;
  setYoutubeOpen: (open: boolean) => void;
  setCreateFormWidth: (width: number) => void;
  setDetailsWidth: (width: number) => void;
};

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      mobileSheet: null,
      detailsDrawer: false,
      createTabbed: false,
      setCreateTabbed: (createTabbed) => set({ createTabbed }),
      createView: "form",
      setMobileSheet: (mobileSheet) => set({ mobileSheet }),
      setCreateView: (createView) => set({ createView }),
      sidebarCollapsed: false,
      workspacesCollapsed: false,
      queueOpen: false,
      detailsOpen: true,
      detailsSong: null,
      youtubeOpen: false,
      createFormWidth: 450,
      detailsWidth: 300,
      stylesView: "list",
      setStylesView: (stylesView) => set({ stylesView }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleWorkspaces: () => set((s) => ({ workspacesCollapsed: !s.workspacesCollapsed })),
      toggleQueue: () => set((s) => ({ queueOpen: !s.queueOpen })),
      setQueueOpen: (queueOpen) => set({ queueOpen }),
      toggleDetails: () => set((s) => (narrow() ? { detailsDrawer: !s.detailsDrawer, detailsOpen: true, queueOpen: false } : { detailsOpen: !s.detailsOpen, queueOpen: false })),
      setDetailsOpen: (detailsOpen) => set(detailsOpen ? { detailsOpen } : narrow() ? { detailsDrawer: false, detailsSong: null } : { detailsOpen, detailsSong: null }),
      showDetails: (detailsSong) => set({ detailsSong, detailsOpen: true, detailsDrawer: true, queueOpen: false, mobileSheet: window.matchMedia("(max-width: 767px)").matches ? "details" : null }),
      clearDetailsSong: () => set({ detailsSong: null }),
      setYoutubeOpen: (youtubeOpen) => set({ youtubeOpen }),
      setCreateFormWidth: (createFormWidth) => set({ createFormWidth }),
      setDetailsWidth: (detailsWidth) => set({ detailsWidth }),
    }),
    {
      name: "opensuno-ui",
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, workspacesCollapsed: s.workspacesCollapsed, detailsOpen: s.detailsOpen, createFormWidth: s.createFormWidth, detailsWidth: s.detailsWidth, stylesView: s.stylesView }),
    },
  ),
);
