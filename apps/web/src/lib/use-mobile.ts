import { useSyncExternalStore } from "react";

const query = "(max-width: 767px)";

const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(query);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export const isMobile = () => window.matchMedia(query).matches;

export function useIsMobile() {
  return useSyncExternalStore(subscribe, isMobile, () => false);
}
