import { create, type StateCreator } from "zustand";

type SelectionState = {
  ids: string[];
  anchor: string | null;
  toggle: (id: string) => void;
  rangeTo: (id: string, order: string[]) => void;
  set: (ids: string[]) => void;
  clear: () => void;
};

const selection: StateCreator<SelectionState> = (set) => ({
  ids: [],
  anchor: null,
  toggle: (id) => set((s) => ({ ids: s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [...s.ids, id], anchor: id })),
  rangeTo: (id, order) =>
    set((s) => {
      const from = s.anchor ? order.indexOf(s.anchor) : -1;
      const to = order.indexOf(id);
      if (from < 0 || to < 0) return { ids: s.ids.includes(id) ? s.ids : [...s.ids, id], anchor: id };
      const [lo, hi] = from < to ? [from, to] : [to, from];
      const range = order.slice(lo, hi + 1);
      const selecting = s.ids.includes(s.anchor as string);
      const ids = selecting ? [...s.ids, ...range.filter((x) => !s.ids.includes(x))] : s.ids.filter((x) => !range.includes(x));
      return { ids, anchor: s.anchor };
    }),
  set: (ids) => set({ ids, anchor: null }),
  clear: () => set({ ids: [], anchor: null }),
});

export const newSelection = () => create<SelectionState>()(selection);
export const useSelection = newSelection();
