import { useId } from "react";
import type { Progress, Song } from "@opensuno/shared";
import { CountUp } from "@/components/ui/count-up";
import { cn } from "@/lib/cn";
import { etaText, splitClips, waitText, type JobEta } from "@/features/engine/progress-store";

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
  else if (p && splitClips(p)) {
    if (song.status === "queued") return `Up next, ${etaText(eta.remaining)}`;
    if (song.status === "finishing") return "Saving";
    parts.push(p.total > 0 ? `${phaseWord[p.phase]} ${p.step}/${p.total} ${unitFor[p.phase] ?? "steps"}` : phaseWord[p.phase]);
    parts.push(etaText(eta.clip?.remaining ?? eta.remaining));
    return parts.join(", ");
  } else if (p) {
    const clip = p.clips > 1 && p.phase !== "decode" ? `, clip ${p.clip} of ${p.clips}` : "";
    parts.push(p.total > 0 ? `${phaseWord[p.phase]} ${p.step}/${p.total} ${unitFor[p.phase] ?? "steps"}${clip}` : `${phaseWord[p.phase]}${clip}`);
  } else parts.push(song.status === "planning" ? "Writing the song" : "Starting");
  parts.push(eta.fraction >= 0.97 ? "almost done" : etaText(eta.remaining));
  return parts.join(", ");
}

export function ProgressRing({ eta, song }: { eta: JobEta; song: Song }) {
  const id = useId();
  const r = 26;
  const c = 2 * Math.PI * r;
  const split = eta.state === "running" && splitClips(eta.progress);
  const waiting = split && song.status === "queued";
  const clipFraction = song.status === "finishing" ? 1 : eta.state === "running" ? (eta.clip?.fraction ?? eta.fraction) : 0;
  const fraction = eta.state !== "running" || waiting ? 0 : split ? clipFraction : eta.fraction;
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
        {eta.state === "running" && !waiting && (
          <circle cx="30" cy="30" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - fraction)} className="transition-[stroke-dashoffset] duration-700 ease-out" />
        )}
      </svg>
      <span className={cn("absolute font-mono leading-none font-medium text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.5)]", eta.state === "running" && !waiting ? "text-[13px]" : "text-[11px]")}>
        {waiting ? (
          "Next"
        ) : eta.state === "running" ? (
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
