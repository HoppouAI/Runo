import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

const mobileQuery = "(max-width: 767px)";

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const isMobile = () => window.matchMedia(mobileQuery).matches;

export function useIsMobile() {
  return useMediaQuery(mobileQuery);
}

export function useIsCompact() {
  return useMediaQuery("(max-width: 1439px)");
}

export function useIsNarrow() {
  return useMediaQuery("(max-width: 1199px)");
}

export function useElementWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry?.contentRect.width ?? 0);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}
