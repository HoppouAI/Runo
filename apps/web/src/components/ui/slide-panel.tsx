import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Phase = "closed" | "from" | "enter" | "open" | "exit";

const motion = "duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none";

function usePhase(open: boolean, ms: number) {
  const [phase, setPhase] = useState<Phase>(open ? "open" : "closed");
  useEffect(() => {
    let raf = 0;
    let timer = 0;
    if (open) {
      setPhase((p) => (p === "open" || p === "enter" ? p : p === "exit" ? "enter" : "from"));
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => setPhase((p) => (p === "from" ? "enter" : p)));
      });
      timer = window.setTimeout(() => setPhase("open"), ms + 40);
    } else {
      setPhase((p) => (p === "closed" ? p : "exit"));
      timer = window.setTimeout(() => setPhase("closed"), ms);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [open, ms]);
  return phase;
}

type Props = { open: boolean; width: number; overlay?: boolean; className?: string; children: ReactNode };

export function SlidePanel({ open, width, overlay, className, children }: Props) {
  const phase = usePhase(open, 300);
  if (phase === "closed") return null;
  const shown = phase === "enter" || phase === "open";
  const moving = phase !== "open";
  if (overlay) {
    return (
      <div className={cn("absolute z-20", moving && cn("transition-[translate,opacity]", motion), shown ? "translate-x-0 opacity-100" : "translate-x-[calc(100%+1rem)] opacity-0", className)} style={{ width }}>
        {children}
      </div>
    );
  }
  return (
    <div className={cn("h-full shrink-0 overflow-hidden", moving && cn("transition-[width]", motion))} style={{ width: shown ? width : 0 }}>
      <div className={cn("h-full", moving && cn("transition-[translate,opacity]", motion), shown ? "translate-x-0 opacity-100" : "translate-x-10 opacity-0", className)} style={{ width }}>
        {children}
      </div>
    </div>
  );
}
