import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { loadAbcjs } from "./score-files";

type Props = { abc: string; className?: string; compact?: boolean };

export function AbcSheet({ abc, className, compact }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry?.contentRect.width ?? 0)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = target.current;
    if (!el || width < 80) return;
    let gone = false;
    const timer = setTimeout(() => {
      void loadAbcjs()
        .then((abcjs) => {
          if (gone) return;
          const scale = compact ? 0.6 : width < 520 ? 0.72 : 0.9;
          abcjs.renderAbc(el, abc, {
            staffwidth: Math.max(220, (width - 24) / scale),
            scale,
            paddingtop: 4,
            paddingbottom: 4,
            paddingleft: 0,
            paddingright: 0,
            foregroundColor: "currentColor",
            add_classes: true,
            wrap: { minSpacing: 0.9, maxSpacing: 2.4, preferredMeasuresPerLine: width < 520 ? 2 : 4 },
          });
          setReady(true);
          setFailed(false);
        })
        .catch(() => !gone && setFailed(true));
    }, 120);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [abc, width, compact]);

  return (
    <div ref={box} className={cn("relative min-w-0 text-foreground-primary", className)}>
      {!ready && !failed && (
        <div className="flex h-24 items-center justify-center text-foreground-tertiary">
          <Loader2 size={18} className="animate-spin" />
        </div>
      )}
      {failed && <p className="px-1 py-4 text-xs text-accent-error">The sheet music viewer did not load, the ABC text still works.</p>}
      <div ref={target} aria-label="Sheet music" className="abc-sheet [&_svg]:max-w-full" />
    </div>
  );
}
