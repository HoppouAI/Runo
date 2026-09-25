import { useId } from "react";
import type { Progress, Song } from "@opensuno/shared";
import { CountUp } from "@/components/ui/count-up";
import { cn } from "@/lib/cn";
import { etaText, waitText, type JobEta } from "@/features/engine/progress-store";

const phaseWord: Record<Progress["phase"], string> = {
  queued: "Waiting",
  compose: "Composing",
  encode: "Reading the source",
  analyze: "Listening",
  render: "Rendering",
  decode: "Decoding",
  save: "Saving",
};

const unitFor: Partial<Record<Progress["phase"], string>> = { compose: "tokens", decode: "clips" };

export function statusLine(song: Song, eta: JobEta | null) {
  if (!eta) return null;
  if (eta.state === "queued") return `#${eta.position} in queue, ${waitText(eta.startsIn)}`;
  const p = eta.progress;
  const parts: string[] = [];
  if (p && song.kind === "upload") parts.push(p.total > 0 ? `${p.detail || phaseWord[p.phase]} ${Math.round((p.step / p.total) * 100)}%` : p.detail || phaseWord[p.phase]);
  else if (p) {
    const clip = p.clips > 1 && p.phase !== "decode" ? `, clip ${p.clip} of ${p.clips}` : "";
    parts.push(p.total > 0 ? `${phaseWord[p.phase]} ${p.step}/${p.total} ${unitFor[p.phase] ?? "steps"}${clip}` : `${phaseWord[p.phase]}${clip}`);
  } else parts.push(song.status === "planning" ? "Writing the song" : "Starting");
  parts.push(eta.fraction >= 0.97 ? "almost done" : etaText(eta.remaining));
  return parts.join(", ");
}

export function ProgressRing({ eta }: { eta: JobEta }) {
  const id = useId();
  const r = 26;
  const c = 2 * Math.PI * r;
  const fraction = eta.state === "running" ? eta.fraction : 0;
  const percent = Math.round(fraction * 100);
  return (
    <span className="absolute inset-0 z-2 flex items-center justify-center bg-black/45 backdrop-blur-[1px]" aria-live="polite">
      <svg viewBox="0 0 60 60" className="size-15 -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff6a00" />
            <stop offset="1" stopColor="#fd429c" />
          </linearGradient>
        </defs>
        <circle cx="30" cy="30" r={r} fill="none" stroke="currentColor" strokeWidth="3.5" className="text-white/20" />
        {eta.state === "running" && (
          <circle cx="30" cy="30" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - fraction)} className="transition-[stroke-dashoffset] duration-700 ease-out" />
        )}
      </svg>
      <span className={cn("absolute font-mono leading-none font-medium text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.5)]", eta.state === "running" ? "text-[13px]" : "text-[11px]")}>
        {eta.state === "running" ? (
          <>
            <CountUp to={percent} duration={0.6} />%
          </>
        ) : (
          `#${eta.position}`
        )}
      </span>
    </span>
  );
}
