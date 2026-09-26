import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

type Props = {
  to: number;
  from?: number;
  duration?: number;
  delay?: number;
  separator?: string;
  className?: string;
};

export function CountUp({ to, from, duration = 1, delay = 0, separator = "", className }: Props) {
  const current = useRef(from ?? to);
  const [value, setValue] = useState(current.current);

  useEffect(() => {
    const start = current.current;
    const distance = to - start;
    if (distance === 0) return;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      const began = performance.now();
      const ms = Math.max(16, duration * 1000);
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - began) / ms));
        const eased = 1 - Math.pow(1 - t, 3);
        current.current = start + distance * eased;
        setValue(current.current);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    if (delay > 0) timer = setTimeout(run, delay * 1000);
    else run();
    return () => {
      if (timer) clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [to, duration, delay]);

  const text = Math.round(value)
    .toLocaleString("en-US", { useGrouping: separator !== "" })
    .replaceAll(",", separator);

  return <span className={cn("tabular-nums", className)}>{text}</span>;
}
