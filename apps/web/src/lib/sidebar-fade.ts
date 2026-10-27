import { cn } from "./cn";

export const sidebarFade = (collapsed: boolean) =>
  cn("transition-[opacity,translate] ease-out motion-reduce:transition-none", collapsed ? "pointer-events-none -translate-x-1 opacity-0 duration-150" : "translate-x-0 opacity-100 delay-100 duration-200");
