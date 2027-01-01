import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Option<T extends string> = { value: T; label: ReactNode };

type Props<T extends string> = {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
};

export function SlideTabs<T extends string>({ value, options, onChange, ariaLabel, className }: Props<T>) {
  const track = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);

  const shown = options.map((o) => o.value).join("|");

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const on = el.querySelector<HTMLElement>(`[data-value="${value}"]`);
      if (on) setBox((was) => (was?.left === on.offsetLeft && was.width === on.offsetWidth ? was : { left: on.offsetLeft, width: on.offsetWidth }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const part of [el, ...el.querySelectorAll("button")]) observer.observe(part);
    return () => observer.disconnect();
  }, [value, shown]);

  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = options[(index + step + options.length) % options.length]!;
    onChange(next.value);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  };

  return (
    <div ref={track} role="radiogroup" aria-label={ariaLabel} onKeyDown={onKey} className={cn("@container relative isolate flex rounded-xl p-1 glass-border", className)}>
      {box && (
        <span
          aria-hidden
          className="absolute top-1 left-0 -z-10 h-8 rounded-lg bg-background-glass-thick transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.3,0.64,1)] motion-reduce:transition-none"
          style={{ width: box.width, transform: `translateX(${box.left}px)` }}
        />
      )}
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            data-value={o.value}
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn("h-8 min-w-0 flex-auto truncate rounded-lg px-2 text-xs font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-1 focus-visible:ring-border-focus", on ? "text-foreground-primary" : "text-foreground-tertiary hover:text-foreground-primary")}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
