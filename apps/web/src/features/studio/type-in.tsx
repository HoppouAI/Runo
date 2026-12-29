import { useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { clamp } from "./model";

export function readNumber(text: string) {
  const plain = text.trim().toLowerCase().replace(/[\u2212\u2013]/g, "-").replace(/(\d),(\d)/g, "$1.$2");
  if (/^-\s*inf/.test(plain)) return -Infinity;
  if (/^c(enter)?$/.test(plain)) return 0;
  const found = /[-+]?\s*(\d+\.?\d*|\.\d+)/.exec(plain);
  if (!found) return null;
  const rest = plain.slice(found.index + found[0].length).trim();
  const value = Number(found[0].replace(/\s/g, "")) * (/^k/.test(rest) ? 1000 : 1);
  return /^l/.test(rest) || /^l/.test(plain) ? -Math.abs(value) : value;
}

type Range = { min: number; max: number; step?: number };
type Props = Range & { label: string; value: number; onChange: (value: number) => void; format: (value: number) => string; read?: (shown: number) => number | null; disabled?: boolean; className?: string; children?: ReactNode };

function timesOf(max: number, format: (value: number) => string) {
  const shown = readNumber(format(max));
  if (shown === null || !Number.isFinite(shown) || shown === 0 || max === 0) return max <= 1 ? 100 : 1;
  const times = Math.abs(shown / max);
  return times > 1.5 ? Math.round(times) : 1;
}

export function TypeIn({ label, value, min, max, step, onChange, format, read, disabled, className, children }: Props) {
  const [text, setText] = useState<string | null>(null);
  const times = timesOf(max, format);
  const plain = String(read ? (readNumber(format(value)) ?? "") : Number((value * times).toFixed(2)));
  const open = () => setText(plain);
  const finish = (next: string | null) => {
    setText(null);
    const typed = next === null || next === plain ? null : readNumber(next);
    const found = typed === null ? null : read ? read(typed) : typed / times;
    if (found === null) return;
    const raw = clamp(found, min, max);
    onChange(step ? clamp(Math.round(raw / step) * step, min, max) : raw);
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === "Enter") finish(e.currentTarget.value);
    if (e.key === "Escape") finish(null);
  };
  const look = "rounded px-1 tabular-nums outline-none";
  if (text !== null)
    return (
      <input
        autoFocus
        aria-label={label}
        inputMode="decimal"
        value={text}
        size={Math.max(4, text.length)}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={(e) => finish(e.target.value)}
        onKeyDown={key}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className={cn(look, "max-w-16 bg-background-base text-center text-foreground-primary ring-1 ring-accent-brand", className)}
      />
    );
  return (
    <button
      type="button"
      disabled={disabled}
      title={`Click to type the ${label.toLowerCase()}`}
      onClick={open}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(look, "cursor-text hover:bg-background-glass-thick hover:text-foreground-primary focus-visible:ring-1 focus-visible:ring-border-focus/60", className)}
    >
      {children ?? format(value)}
    </button>
  );
}
