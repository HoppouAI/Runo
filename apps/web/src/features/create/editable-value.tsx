import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

type Props = {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  text: string;
  clamp: (value: number) => number;
  draft?: string;
  parse?: (text: string) => number | null;
  onClear?: () => void;
  title?: string;
  suffix?: string;
  className?: string;
};

const parseNumber = (text: string) => {
  const n = Number(text);
  return text.trim() && Number.isFinite(n) ? n : null;
};

export function EditableValue({ label, value, onCommit, text, clamp, draft: startDraft, parse = parseNumber, onClear, title, suffix = "%", className }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const original = useRef("");
  const input = useRef<HTMLInputElement | null>(null);
  const cancelled = useRef(false);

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
        onChange={(e) => setDraft(e.target.value.replace(/[^\d.:-]/g, ""))}
        onBlur={() => {
          if (cancelled.current || draft === original.current) return setEditing(false);
          const n = parse(draft);
          if (n !== null) onCommit(clamp(n));
          else if (!draft.trim() && onClear) onClear();
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancelled.current = true;
            setEditing(false);
          }
        }}
        className={cn("min-w-10 flex-1 bg-transparent text-right text-xs font-medium text-foreground-primary caret-foreground-primary outline-none select-all", className)}
      />
    );
  }
  return (
    <button
      type="button"
      title={title ?? "Double click to type an exact value"}
      onDoubleClick={() => {
        cancelled.current = false;
        original.current = startDraft ?? String(value);
        setDraft(original.current);
        setEditing(true);
      }}
      className={cn("min-w-10 flex-1 cursor-text text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80", className)}
    >
      {text}
      {suffix}
    </button>
  );
}
