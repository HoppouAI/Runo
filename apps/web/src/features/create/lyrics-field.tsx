import { Fragment, useLayoutEffect, useRef, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { isSectionTag } from "@runo/shared";
import { cn } from "@/lib/cn";

const adlib = /\([^()\n]*\)/g;

export type LyricsReveal = { key: number; before: string };

function paintLine(line: string, i: number) {
  if (isSectionTag(line))
    return [
      <span key={`t${i}`} className="text-lyric-tag">
        {line}
      </span>,
    ];
  const out: ReactNode[] = [];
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
  return out;
}

export function paint(text: string, reveal?: LyricsReveal | null) {
  const old = reveal ? new Set(reveal.before.split("\n").map((l) => l.trim())) : null;
  const out: ReactNode[] = [];
  text.split("\n").forEach((line, i) => {
    if (i > 0) out.push("\n");
    if (!old || !line.trim()) {
      out.push(...paintLine(line, i));
      return;
    }
    out.push(
      <span key={`r${i}`} className={old.has(line.trim()) ? "lyric-settle" : "lyric-new"} style={{ animationDelay: `${Math.min(i * 28, 700)}ms` }}>
        {paintLine(line, i)}
      </span>,
    );
  });
  out.push("​");
  return out;
}

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value"> & { value: string; ref?: Ref<HTMLTextAreaElement>; wrapperClassName?: string; working?: boolean; reveal?: LyricsReveal | null };

export function LyricsField({ value, className, wrapperClassName, ref, onScroll, disabled, working, reveal, readOnly, ...rest }: Props) {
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
        readOnly={readOnly || working}
        aria-busy={working || undefined}
        onScroll={(e) => {
          follow();
          onScroll?.(e);
        }}
        className={cn(className, "h-full flex-none overflow-y-auto text-transparent caret-foreground-primary [scrollbar-gutter:stable]")}
      />
      <div
        ref={paper}
        aria-hidden="true"
        className={cn(className, "pointer-events-none absolute inset-0 h-full flex-none overflow-hidden wrap-break-word whitespace-pre-wrap transition-opacity duration-300 [scrollbar-gutter:stable]", (disabled || working) && "opacity-60")}
      >
        <Fragment key={reveal?.key ?? 0}>{paint(value, reveal)}</Fragment>
      </div>
      {working && <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden lyric-working" />}
    </div>
  );
}
