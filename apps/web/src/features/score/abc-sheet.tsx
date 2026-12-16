import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { loadAbcjs } from "./score-files";
import { sheetAbc } from "./sheet-abc";

type Props = { abc: string; className?: string; compact?: boolean; zoom?: number; title?: string; subtitle?: string };

const ink = "#18181d";

export function AbcSheet({ abc, className, compact, zoom = 1, title, subtitle }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const clean = useMemo(() => sheetAbc(abc), [abc]);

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
          const scale = (compact ? 0.55 : width < 620 ? 0.8 : 0.95) * zoom;
          const perLine = Math.max(1, Math.min(6, Math.round((width < 520 ? 2 : width < 900 ? 4 : 5) / zoom)));
          abcjs.renderAbc(el, clean, {
            staffwidth: Math.max(200, width / scale - 8),
            responsive: "resize",
            paddingtop: compact ? 2 : 8,
            paddingbottom: compact ? 2 : 12,
            paddingleft: 0,
            paddingright: 0,
            foregroundColor: ink,
            add_classes: true,
            format: { gchordfont: "Helvetica 12 bold", annotationfont: "Helvetica 11 bold", tempofont: "Helvetica 12", voicefont: "Helvetica 11", measurefont: "Helvetica 9 italic" },
            wrap: { minSpacing: width < 520 ? 1 : 1.4, maxSpacing: 2.6, preferredMeasuresPerLine: compact ? 4 : perLine },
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
  }, [clean, width, compact, zoom]);

  return (
    <div className={cn("relative min-w-0 rounded-lg bg-[#fbfaf7] text-[#18181d] shadow-[0_1px_3px_rgba(0,0,0,0.35)]", compact ? "p-2" : "px-3 py-4 @2xl:px-8 @2xl:py-7", className)}>
      {!compact && (title || subtitle) && (
        <div className="mb-2 flex flex-col items-center gap-0.5 text-center">
          {title && <h3 className="font-serif text-xl leading-7 wrap-anywhere">{title}</h3>}
          {subtitle && <p className="text-xs text-[#5c5c66]">{subtitle}</p>}
        </div>
      )}
      <div ref={box} className="min-w-0">
        {!ready && !failed && (
          <div className="flex h-24 items-center justify-center text-[#7a7a85]">
            <Loader2 size={18} className="animate-spin" />
          </div>
        )}
        {failed && <p className="px-1 py-4 text-xs text-accent-error">The sheet music viewer did not load, the ABC text still works.</p>}
        <div ref={target} aria-label="Sheet music" className="abc-sheet [&_svg]:max-w-full" />
      </div>
    </div>
  );
}
