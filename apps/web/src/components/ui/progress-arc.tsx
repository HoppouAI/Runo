import { useRef } from "react";
import { cn } from "@/lib/cn";

const r = 26;
const around = 2 * Math.PI * r;
const jump = 0.015;
const easeMs = 700;

type Props = { fraction: number; stroke: string; width: number };

export function ProgressArc({ fraction, stroke, width }: Props) {
  const shown = useRef(fraction);
  const until = useRef(0);
  const now = Date.now();
  if (Math.abs(fraction - shown.current) > jump) until.current = now + easeMs;
  shown.current = fraction;
  return (
    <circle
      cx="30"
      cy="30"
      r={r}
      fill="none"
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={around}
      strokeDashoffset={around * (1 - fraction)}
      className={cn(now < until.current && "transition-[stroke-dashoffset] duration-700 ease-out")}
    />
  );
}
