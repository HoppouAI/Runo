import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = {
  width: number;
  minWidth: number;
  maxWidth: number;
  onWidthChange: (width: number) => void;
  left: ReactNode;
  right: ReactNode;
  className?: string;
};

export function SplitPane({ width, minWidth, maxWidth, onWidthChange, left, right, className }: Props) {
  const startRef = useRef<{ x: number; w: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    startRef.current = { x: e.clientX, w: width };
    setDragging(true);
  };

  const onMove = useCallback(
    (e: globalThis.PointerEvent) => {
      const start = startRef.current;
      if (!start) return;
      onWidthChange(Math.round(Math.min(maxWidth, Math.max(minWidth, start.w + (e.clientX - start.x)))));
    },
    [maxWidth, minWidth, onWidthChange],
  );

  useEffect(() => {
    if (!dragging) return;
    const up = () => {
      startRef.current = null;
      setDragging(false);
    };
    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, onMove]);

  return (
    <div className={cn("grid h-full min-h-0 w-full", className)} style={{ gridTemplateColumns: `${width}px 1px minmax(0, 1fr)`, transition: dragging ? undefined : "grid-template-columns 0.2s" }}>
      <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">{left}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={width}
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        onPointerDown={onDown}
        onDoubleClick={() => onWidthChange(450)}
        className="group/divider relative h-full w-px cursor-ew-resize bg-border-primary"
      >
        <div className={cn("absolute inset-y-0 -left-1.5 w-3 transition-colors group-hover/divider:bg-border-primary/50", dragging && "bg-accent-brand/40")} />
      </div>
      <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">{right}</div>
    </div>
  );
}
