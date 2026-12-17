import type { NavigateOptions, To } from "react-router";

type Navigator = (to: To | number, options?: NavigateOptions) => Promise<void> | void;

let current: Navigator | null = null;

export function bindNavigate(fn: Navigator) {
  current = fn;
}

export function navigate(to: To | number, options?: NavigateOptions) {
  return current?.(to, options);
}
