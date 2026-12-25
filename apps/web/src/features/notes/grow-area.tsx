import { useRef, type Ref, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { paint } from "@/features/create/lyrics-field";

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value"> & { value: string; lyrics?: boolean; ref?: Ref<HTMLTextAreaElement> };

export function GrowArea({ value, lyrics, className, ref, ...rest }: Props) {
  const shared = "col-start-1 row-start-1 w-full min-w-0 wrap-break-word whitespace-pre-wrap";
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
      <textarea
        {...rest}
        ref={ref}
        value={value}
        rows={1}
        className={cn(className, shared, "h-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-foreground-inactive", lyrics && "text-transparent caret-foreground-primary")}
      />
      <div aria-hidden="true" className={cn(className, shared, "pointer-events-none", !lyrics && "invisible")}>
        {lyrics ? paint(value) : `${value || rest.placeholder || ""}\u200b`}
      </div>
    </div>
  );
}

export function useCaret() {
  const area = useRef<HTMLTextAreaElement>(null);
  const at = useRef<number | null>(null);
  const remember = () => {
    at.current = area.current?.selectionStart ?? null;
  };
  const insertTag = (tag: string) =>
    setTimeout(() => {
      const el = area.current;
      if (!el) return;
      const pos = at.current ?? el.value.length;
      const before = el.value.slice(0, pos);
      const gap = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
      el.focus();
      el.setSelectionRange(pos, pos);
      document.execCommand("insertText", false, `${gap}[${tag}]\n`);
      remember();
    }, 60);
  return { area, remember, insertTag };
}
