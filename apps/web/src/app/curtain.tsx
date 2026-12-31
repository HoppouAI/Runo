import { useEffect, type CSSProperties } from "react";
import { studioColors } from "@runo/shared";
import { cn } from "@/lib/cn";
import { laneGapMs, laneMs, useCrossing } from "./crossing";

const pictures = ["/brand/studio-static.svg", "/brand/studio-tracks.svg", "/brand/wordmark-static.svg"];

export function Curtain() {
  const { way, leaving, run } = useCrossing();
  useEffect(() => {
    const timer = window.setTimeout(() => pictures.forEach((src) => (new Image().src = src)), 2000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!way) return null;
  const from = way === "in" ? -1 : 1;
  return (
    <div key={run} aria-hidden className="fixed inset-0 z-100 overflow-hidden" style={{ "--from": `${from * 101}%`, "--to": `${from * -101}%`, "--lane": `${laneMs}ms` } as CSSProperties}>
      {studioColors.map((color, i) => (
        <div key={color} className={cn("absolute inset-x-0 h-[calc(100%/7+1px)] bg-background-base", leaving ? "lane-out" : "lane-in")} style={{ top: `${(i * 100) / 7}%`, animationDelay: `${i * laneGapMs}ms` }}>
          <span className="absolute inset-y-0 -left-1.5 w-1.5" style={{ background: color }} />
          <span className="absolute inset-y-0 -right-1.5 w-1.5" style={{ background: color }} />
        </div>
      ))}
      <div className={cn("absolute inset-0 flex items-center justify-center", leaving ? "curtain-logo-out" : "curtain-logo-in")}>
        {way === "in" ? (
          <span className="relative block aspect-[1200/192] w-[clamp(15rem,36vw,30rem)]">
            <img src="/brand/studio-static.svg" alt="" className="absolute inset-0 size-full" />
            <span className="curtain-wipe absolute inset-0 overflow-hidden">
              <img src="/brand/studio-tracks.svg" alt="" className="curtain-wipe-back absolute inset-0 size-full bg-background-base" />
            </span>
          </span>
        ) : (
          <img src="/brand/wordmark-static.svg" alt="" className="w-[clamp(12rem,26vw,22rem)]" />
        )}
      </div>
    </div>
  );
}
