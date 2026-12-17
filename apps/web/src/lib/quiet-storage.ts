import type { PersistStorage, StorageValue } from "zustand/middleware";

const flushers = new Set<() => void>();
if (typeof window !== "undefined") window.addEventListener("pagehide", () => flushers.forEach((f) => f()));

const same = (a: object | undefined, b: object) => !!a && Object.keys(b).length === Object.keys(a).length && Object.entries(b).every(([k, v]) => (a as Record<string, unknown>)[k] === v);

export function quietStorage<S>(delay = 500): PersistStorage<S> {
  let pending: { name: string; value: StorageValue<S> } | null = null;
  let last: S | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    clearTimeout(timer);
    if (!pending) return;
    const { name, value } = pending;
    pending = null;
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      return;
    }
  };
  flushers.add(flush);

  return {
    getItem: (name) => {
      try {
        const text = localStorage.getItem(name);
        return text === null ? null : (JSON.parse(text) as StorageValue<S>);
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (same(last as object | undefined, value.state as object)) return;
      last = value.state;
      pending = { name, value };
      clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    removeItem: (name) => {
      pending = null;
      last = undefined;
      localStorage.removeItem(name);
    },
  };
}
