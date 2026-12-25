import { Loader2, WandSparkles } from "lucide-react";

export type WandPhase = "idle" | "busy" | "done";

export function WandStatus({ phase }: { phase: WandPhase }) {
  if (phase === "busy")
    return (
      <span key="busy" className="flex icon-in">
        <Loader2 size={16} strokeWidth={2.25} className="animate-spin" />
      </span>
    );
  if (phase === "done")
    return (
      <svg key="done" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" className="icon-in" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" className="check-draw" />
      </svg>
    );
  return <WandSparkles key="idle" size={16} strokeWidth={2} className="icon-in" />;
}
