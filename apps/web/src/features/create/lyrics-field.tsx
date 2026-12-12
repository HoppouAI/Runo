import { useLayoutEffect, useRef, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { isSectionTag } from "@runo/shared";
import { cn } from "@/lib/cn";

const adlib = /\([^()\n]*\)/g;

function paint(text: string) {
  const out: ReactNode[] = [];
  text.split("\n").forEach((line, i) => {
    if (i > 0) out.push("\n");
    if (isSectionTag(line)) {
      out.push(
        <span key={i} className="text-lyric-tag">
          {line}
        </span>,
      );
      return;
    }
    let at = 0;
    for (const m of line.matchAll(adlib)) {
      if (m.index > at) out.push(line.slice(at, m.index));
      out.push(
        <span key={`${i}:${m.index}`} className="text-accent-brand">
          {m[0]}
        </span>,
      );
      at = m.index + m[0].length;
    }
    if (at < line.length) out.push(line.slice(at));
  });
  out.push("​");
  return out;
}

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value"> & { value: string; ref?: Ref<HTMLTextAreaElement>; wrapperClassName?: string };

export function LyricsField({ value, className, wrapperClassName, ref, onScroll, disabled, ...rest }: Props) {
  const area = useRef<HTMLTextAreaElement | null>(null);
  const paper = useRef<HTMLDivElement>(null);

  const follow = () => {
    if (paper.current && area.current) paper.current.scrollTop = area.current.scrollTop;
  };
  useLayoutEffect(follow, [value]);

  const setArea = (el: HTMLTextAreaElement | null) => {
    area.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };

  return (
    <div className={cn("relative flex min-h-0 flex-1", wrapperClassName)}>
      <textarea
        {...rest}
        ref={setArea}
        value={value}
        disabled={disabled}
        onScroll={(e) => {
          follow();
          onScroll?.(e);
        }}
        className={cn(className, "h-full flex-none overflow-y-auto text-transparent caret-foreground-primary [scrollbar-gutter:stable]")}
      />
      <div ref={paper} aria-hidden="true" className={cn(className, "pointer-events-none absolute inset-0 h-full flex-none overflow-hidden wrap-break-word whitespace-pre-wrap [scrollbar-gutter:stable]", disabled && "opacity-60")}>
        {paint(value)}
      </div>
    </div>
  );
}
