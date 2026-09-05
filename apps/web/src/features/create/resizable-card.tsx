import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

type Props = {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  height?: number;
  minHeight?: number;
  maxHeight?: number;
  onHeightChange?: (height: number) => void;
  collapsed?: boolean;
  onToggle?: () => void;
  className?: string;
  bodyClassName?: string;
};

export function ResizableCard({ title, actions, children, footer, height, minHeight = 60, maxHeight = 900, onHeightChange, collapsed, onToggle, className, bodyClassName }: Props) {
  const startRef = useRef<{ y: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const resizable = height !== undefined && !!onHeightChange;

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!resizable) return;
    e.preventDefault();
    startRef.current = { y: e.clientY, h: height };
    setDragging(true);
  };

  const onMove = useCallback(
    (e: globalThis.PointerEvent) => {
      const start = startRef.current;
      if (!start || !onHeightChange) return;
      const next = Math.min(maxHeight, Math.max(minHeight, start.h + (e.clientY - start.y)));
      onHeightChange(Math.round(next));
    },
    [maxHeight, minHeight, onHeightChange],
  );

  useEffect(() => {
    if (!dragging) return;
    const up = () => {
      startRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, onMove]);

  return (
    <section className={cn("group/card relative flex flex-col overflow-hidden rounded-2xl bg-background-fog-thin text-sm animate-fade-in", className)}>
      <header className="flex min-h-18 items-center justify-between gap-2 p-4">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className={cn("flex min-w-0 flex-1 items-center gap-2 text-left text-sm text-foreground-primary outline-none select-none", onToggle ? "cursor-pointer" : "cursor-default")}
        >
          {onToggle && <ChevronDown size={16} strokeWidth={2} className={cn("-mr-1 shrink-0 transition-transform duration-200", collapsed && "-rotate-90")} />}
          <span className="truncate">{title}</span>
        </button>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      {!collapsed && (
        <>
          <div className={cn("relative flex min-h-0 shrink-0 flex-col overflow-hidden", bodyClassName)} style={resizable ? { height } : undefined}>
            {children}
          </div>
          {footer}
          {resizable && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label={`Resize ${title}`}
              onPointerDown={onDown}
              className={cn(
                "absolute bottom-1 left-1/2 z-10 h-1 w-12 -translate-x-1/2 cursor-ns-resize rounded bg-foreground-inactive transition-opacity before:absolute before:-inset-2 before:content-['']",
                dragging ? "opacity-100" : "opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100",
              )}
            />
          )}
        </>
      )}
    </section>
  );
}

export function CardCounter({ count, max, visible, className }: { count: number; max: number; visible: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute right-6 bottom-2 z-10 rounded-full bg-background-secondary/80 px-2 py-1 text-xs text-foreground-secondary transition-opacity duration-100",
        visible ? "opacity-100" : "opacity-0",
        className,
      )}
    >
      {count}/{max}
    </span>
  );
}

export const cardTextarea =
  "min-h-0 w-full flex-1 resize-none bg-transparent px-4 pb-12 text-sm leading-5 text-foreground-primary outline-none placeholder:text-background-fog-dense";
