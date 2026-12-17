import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type SplitItem = { id: string; label: string; blurb: string; icon: LucideIcon; status?: string; ready?: boolean; panel: ReactNode };

type Props = { items: SplitItem[]; label: string; param?: string; fallback?: string; footer?: ReactNode };

export function SectionSplit({ items, label, param = "section", fallback, footer }: Props) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get(param) ?? fallback;
  const current = items.find((i) => i.id === wanted) ?? items[0];
  if (!current) return null;
  const open = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set(param, id);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="grid grid-cols-1 gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <div className="flex flex-col gap-2 self-start lg:max-h-full lg:overflow-y-auto">
        <div role="tablist" aria-label={label} aria-orientation="vertical" className="grid grid-cols-1 gap-1 rounded-2xl border border-border-primary bg-background-glass-thin p-1.5 sm:grid-cols-2 lg:grid-cols-1">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={current.id === item.id}
              onClick={() => open(item.id)}
              className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60", current.id === item.id ? "bg-background-fog-thick ring-1 ring-border-secondary" : "hover:bg-background-glass-thick")}
            >
              <item.icon size={16} strokeWidth={1.85} className={cn("shrink-0", current.id === item.id ? "text-foreground-primary" : "text-foreground-tertiary")} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-foreground-primary">{item.label}</span>
                <span className="truncate text-[11px] text-foreground-tertiary">{item.blurb}</span>
              </span>
              {item.status && (
                <span className={cn("flex shrink-0 items-center gap-1.5 text-[11px]", item.ready ? "text-foreground-secondary" : "text-foreground-inactive")}>
                  <span className={cn("size-1.5 rounded-full", item.ready ? "bg-accent-success" : "bg-foreground-inactive")} />
                  {item.status}
                </span>
              )}
            </button>
          ))}
        </div>
        {footer}
      </div>
      <div key={current.id} role="tabpanel" aria-label={current.label} className="@container flex min-w-0 animate-fade-in flex-col gap-8 lg:h-full lg:overflow-y-auto lg:pr-2">
        {current.panel}
      </div>
    </div>
  );
}
