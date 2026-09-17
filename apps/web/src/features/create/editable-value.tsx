import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

type Props = {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  text: string;
  clamp: (value: number) => number;
  title?: string;
  suffix?: string;
  className?: string;
};

export function EditableValue({ label, value, onCommit, text, clamp, title, suffix = "%", className }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  if (editing) {
    return (
      <input
        ref={input}
        aria-label={label}
        inputMode="numeric"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d.-]/g, ""))}
        onBlur={() => {
          const n = Number(draft);
          if (draft.trim() && Number.isFinite(n)) onCommit(clamp(n));
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setEditing(false);
        }}
        className={cn("w-12 rounded-md bg-background-fog-thick px-1 py-0.5 text-right font-mono text-xs text-foreground-primary outline-none focus:ring-1 focus:ring-border-focus/60", className)}
      />
    );
  }
  return (
    <button
      type="button"
      title={title ?? "Double click to type an exact value"}
      onDoubleClick={() => {
        setDraft(String(value));
        setEditing(true);
      }}
      className={cn("min-w-10 flex-1 cursor-text text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80", className)}
    >
      {text}
      {suffix}
    </button>
  );
}
