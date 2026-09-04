import { create } from "zustand";

type SelectionState = {
  ids: string[];
  toggle: (id: string) => void;
  set: (ids: string[]) => void;
  clear: () => void;
};

export const useSelection = create<SelectionState>()((set) => ({
  ids: [],
  toggle: (id) => set((s) => ({ ids: s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [...s.ids, id] })),
  set: (ids) => set({ ids }),
  clear: () => set({ ids: [] }),
}));
