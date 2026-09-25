import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  ticks?: number;
  thresholdLabel?: (value: number) => string;
  disabled?: boolean;
  className?: string;
};

export function TickSlider({ label, value, onChange, min = 0, max = 100, step = 1, ticks = 11, thresholdLabel, disabled, className }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const thumb = useRef<HTMLSpanElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState(false);
  const [bubble, setBubble] = useState<{ x: number; y: number } | null>(null);
  const pct = ((value - min) / (max - min)) * 100;
  const showBubble = !!thresholdLabel && !disabled && (dragging || hover);

  useLayoutEffect(() => {
    if (!showBubble || !thumb.current) return setBubble(null);
    const r = thumb.current.getBoundingClientRect();
    setBubble({ x: r.left + r.width / 2, y: r.top });
  }, [showBubble, pct]);

  const fromPointer = useCallback(
    (clientX: number) => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const raw = min + ratio * (max - min);
      const snapped = Math.round(raw / step) * step;
      onChange(Math.min(max, Math.max(min, snapped)));
    },
    [min, max, step, onChange],
  );

  useEffect(() => {
    if (!dragging) return;
    const move = (e: globalThis.PointerEvent) => fromPointer(e.clientX);
    const up = () => setDragging(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, fromPointer]);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    ref.current?.focus();
    setDragging(true);
    fromPointer(e.clientX);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = step * 10;
    const map: Record<string, number> = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -big, PageUp: big };
    const delta = map[e.key];
    if (delta === undefined) {
      if (e.key === "Home") onChange(min);
      if (e.key === "End") onChange(max);
      return;
    }
    e.preventDefault();
    onChange(Math.min(max, Math.max(min, value + delta)));
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-disabled={disabled}
      onPointerDown={onDown}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onKeyDown={onKey}
      className={cn("group/slider relative h-5 w-full cursor-ew-resize outline-none select-none", disabled && "cursor-default opacity-40", className)}
    >
      {Array.from({ length: ticks }, (_, i) => (
        <span key={i} className="absolute top-0 h-full w-0.5 -ml-px rounded-xl bg-foreground-tertiary" style={{ left: `${(i / (ticks - 1)) * 100}%` }} />
      ))}
      <span
        ref={thumb}
        className={cn("absolute -top-1 -bottom-1 w-2.5 -ml-1.25 rounded-full bg-accent-brand transition-[filter] group-focus-visible/slider:ring-2 group-focus-visible/slider:ring-accent-brand/40", dragging && "brightness-110")}
        style={{ left: `${pct}%` }}
      />
      {thresholdLabel &&
        bubble &&
        createPortal(
          <span
            className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-background-tertiary px-3 py-2 text-sm font-medium text-foreground-primary shadow-card animate-fade-in"
            style={{ left: bubble.x, top: bubble.y - 8 }}
          >
            {thresholdLabel(value)}
          </span>,
          document.body,
        )}
    </div>
  );
}
