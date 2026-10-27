import type { ReactNode } from "react";
import { create } from "zustand";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

type Level = "info" | "success" | "warning" | "error";
type ToastItem = { id: number; level: Level; message: string; title: string; count: number; leaving: boolean };
type Options = { title?: string };

type ToastState = {
  items: ToastItem[];
  push: (level: Level, message: string, options?: Options) => void;
  dismiss: (id: number) => void;
  hold: (id: number) => void;
  release: (id: number) => void;
};

const life: Record<Level, number> = { info: 4500, success: 4000, warning: 7000, error: 9000 };
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let counter = 0;

export const useToasts = create<ToastState>((set, get) => {
  const arm = (id: number, ms: number) => {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => get().dismiss(id), ms));
  };
  return {
    items: [],
    push: (level, message, options) => {
      const title = options?.title ?? "";
      const same = get().items.find((t) => !t.leaving && t.level === level && t.message === message && t.title === title);
      if (same) {
        set((s) => ({ items: s.items.map((t) => (t.id === same.id ? { ...t, count: t.count + 1 } : t)) }));
        return arm(same.id, life[level]);
      }
      const live = get().items.filter((t) => !t.leaving);
      for (const old of live.slice(0, Math.max(0, live.length - 3))) get().dismiss(old.id);
      const id = ++counter;
      set((s) => ({ items: [...s.items, { id, level, message, title, count: 1, leaving: false }] }));
      arm(id, life[level]);
    },
    dismiss: (id) => {
      clearTimeout(timers.get(id));
      timers.delete(id);
      if (!get().items.some((t) => t.id === id && !t.leaving)) return;
      set((s) => ({ items: s.items.map((t) => (t.id === id ? { ...t, leaving: true } : t)) }));
      setTimeout(() => set((s) => ({ items: s.items.filter((t) => t.id !== id) })), 400);
    },
    hold: (id) => clearTimeout(timers.get(id)),
    release: (id) => {
      if (get().items.some((t) => t.id === id && !t.leaving)) arm(id, 2500);
    },
  };
});

export const toast = {
  info: (message: string, options?: Options) => useToasts.getState().push("info", message, options),
  success: (message: string, options?: Options) => useToasts.getState().push("success", message, options),
  warning: (message: string, options?: Options) => useToasts.getState().push("warning", message, options),
  error: (message: string, options?: Options) => useToasts.getState().push("error", message, options),
};

const looks: Record<Level, { icon: LucideIcon; badge: string; edge: string }> = {
  error: { icon: CircleAlert, badge: "bg-accent-error/15 text-accent-error", edge: "border-accent-error/40" },
  warning: { icon: TriangleAlert, badge: "bg-accent-warning/15 text-accent-warning", edge: "border-accent-warning/35" },
  success: { icon: CircleCheck, badge: "bg-accent-success/15 text-accent-success", edge: "border-accent-success/35" },
  info: { icon: Info, badge: "bg-accent-brand/15 text-accent-brand", edge: "border-border-secondary" },
};

function Pill({ item }: { item: ToastItem }) {
  const { dismiss, hold, release } = useToasts.getState();
  const look = looks[item.level];
  const Icon = look.icon;
  return (
    <div className={cn("grid w-full transition-[grid-template-rows] duration-200 ease-in-out motion-reduce:transition-none", item.leaving ? "grid-rows-[0fr] delay-[170ms] motion-reduce:invisible" : "grid-rows-[1fr]")}>
      <div className={cn("flex min-h-0 justify-center pt-2 transition-[padding] duration-200 ease-in-out motion-reduce:transition-none", item.leaving && "overflow-hidden pt-0 delay-[170ms]")}>
        <div
          role={item.level === "error" ? "alert" : "status"}
          onPointerEnter={() => hold(item.id)}
          onPointerLeave={() => release(item.id)}
          className={cn(
            "pointer-events-auto flex max-w-full items-center gap-3 rounded-[1.75rem] border bg-background-tertiary/95 py-2 pr-2 pl-2 text-sm shadow-popover backdrop-blur-md motion-reduce:animate-none sm:max-w-lg",
            look.edge,
            item.leaving ? "animate-toast-out" : "animate-toast-in",
          )}
        >
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", look.badge)}>
            <Icon size={16} strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col py-1">
            {item.title && <span className="truncate font-medium text-foreground-primary">{item.title}</span>}
            <span className={cn("wrap-anywhere", item.title ? "text-xs text-foreground-secondary" : "text-foreground-primary")}>{item.message}</span>
          </span>
          {item.count > 1 && <span className="shrink-0 rounded-full bg-background-glass-thick px-1.5 py-0.5 text-[11px] text-foreground-secondary tabular-nums">x{item.count}</span>}
          <button type="button" onClick={() => dismiss(item.id)} aria-label="Dismiss" className="flex size-8 shrink-0 items-center justify-center rounded-full text-foreground-tertiary transition-colors hover:bg-background-glass-thick hover:text-foreground-primary">
            <X size={15} strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toaster({ children, className }: { children?: ReactNode; className?: string }) {
  const items = useToasts((s) => s.items);
  return (
    <div aria-live="polite" className={cn("pointer-events-none fixed inset-x-0 z-70 flex flex-col items-center px-4", className ?? "bottom-6")}>
      <div className="flex w-full max-w-sm flex-col gap-2 empty:hidden">{children}</div>
      {items.map((item) => (
        <Pill key={item.id} item={item} />
      ))}
    </div>
  );
}
