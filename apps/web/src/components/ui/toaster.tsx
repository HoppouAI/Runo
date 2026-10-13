import type { ReactNode } from "react";
import { create } from "zustand";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

type ToastItem = { id: number; level: "info" | "success" | "error"; message: string };

type ToastState = {
  items: ToastItem[];
  push: (level: ToastItem["level"], message: string) => void;
  dismiss: (id: number) => void;
};

let counter = 0;

export const useToasts = create<ToastState>((set) => ({
  items: [],
  push: (level, message) => {
    const id = ++counter;
    set((s) => ({ items: [...s.items.slice(-4), { id, level, message }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((t) => t.id !== id) })), level === "error" ? 8000 : 4000);
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));

export const toast = {
  info: (message: string) => useToasts.getState().push("info", message),
  success: (message: string) => useToasts.getState().push("success", message),
  error: (message: string) => useToasts.getState().push("error", message),
};

export function Toaster({ children }: { children?: ReactNode }) {
  const items = useToasts((s) => s.items);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed right-4 bottom-24 z-70 flex w-80 flex-col gap-2">
      {children}
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-xl border border-border-primary bg-background-tertiary px-4 py-3 text-sm shadow-popover animate-pop-in",
            item.level === "error" && "border-accent-error/40",
          )}
        >
          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", item.level === "error" ? "bg-accent-error" : item.level === "success" ? "bg-accent-success" : "bg-accent-brand")} />
          <span className="min-w-0 flex-1 wrap-anywhere text-foreground-primary">{item.message}</span>
          <button type="button" onClick={() => dismiss(item.id)} aria-label="Dismiss" className="text-foreground-tertiary hover:text-foreground-primary">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
