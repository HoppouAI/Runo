import { useEffect, useState, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";

type NumberProps = {
  value: number;
  min: number;
  max: number;
  step?: number;
  ariaLabel: string;
  className?: string;
  onCommit: (value: number) => void;
};

export function NumberSetting({ value, min, max, step, ariaLabel, className, onCommit }: NumberProps) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const parsed = Number(draft.trim());
    if (draft.trim() === "" || Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const next = Math.min(max, Math.max(min, parsed));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
    if (e.key === "Escape") {
      setDraft(String(value));
      e.currentTarget.blur();
    }
  };

  return <Input type="number" inputMode="decimal" min={min} max={max} step={step} aria-label={ariaLabel} className={cn("w-24 text-right", className)} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKey} />;
}

type TextProps = {
  value: string;
  ariaLabel: string;
  maxLength?: number;
  placeholder?: string;
  className?: string;
  type?: "text" | "password";
  normalize?: (value: string) => string;
  onCommit: (value: string) => void;
};

export function TextSetting({ value, ariaLabel, maxLength, placeholder, className, type = "text", normalize = (v) => v.trim(), onCommit }: TextProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    const next = normalize(draft);
    setDraft(next);
    if (next !== value) onCommit(next);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
    if (e.key === "Escape") {
      setDraft(value);
      e.currentTarget.blur();
    }
  };

  const secret = type === "password";
  return (
    <Input
      type="text"
      name={secret ? `secret-${ariaLabel.replace(/\W+/g, "-").toLowerCase()}` : undefined}
      autoComplete="off"
      spellCheck={secret ? false : undefined}
      data-1p-ignore={secret || undefined}
      data-lpignore={secret || undefined}
      data-bwignore={secret || undefined}
      aria-label={ariaLabel}
      maxLength={maxLength}
      placeholder={placeholder}
      className={cn("w-24 text-right", secret && "[-webkit-text-security:disc]", className)}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
    />
  );
}
