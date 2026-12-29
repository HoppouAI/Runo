import { useId, useRef } from "react";
import type { Progress, SongSummary as Song } from "@runo/shared";
import { CountUp } from "@/components/ui/count-up";
import { cn } from "@/lib/cn";
import { clipRole, etaText, splitClips, waitText, type JobEta } from "@/features/engine/progress-store";

const phaseWord: Record<Progress["phase"], string> = {
  queued: "Waiting",
  compose: "Composing",
  encode: "Reading the source",
  analyze: "Listening",
  render: "Rendering",
  decode: "Decoding",
  save: "Saving",
};

const unitFor: Partial<Record<Progress["phase"], string>> = { compose: "tokens", analyze: "tokens" };

const count = (n: number) => n.toLocaleString();

function phaseText(p: Progress, clip = "") {
  const word = p.activity || phaseWord[p.phase];
  const rate = p.rate ? `, ${p.rate}` : "";
  const unit = p.unit || unitFor[p.phase] || "steps";
  const counted = p.phase === "render" || p.phase === "compose" || (p.phase === "analyze" && p.approx);
  if (p.step <= 0) return `${word}${clip}${rate}`;
  if (p.total <= 0) return counted && p.activity ? `${word}, ${count(p.step)} ${unit}${clip}${rate}` : `${word}${clip}`;
  if (counted) return `${word} ${count(p.step)}/${p.approx ? "~" : ""}${count(p.total)} ${unit}${clip}${rate}`;
  return `${word} ${Math.round((p.step / p.total) * 100)}%${clip}${rate}`;
}

export function statusLine(song: Song, eta: JobEta | null) {
  if (!eta) return null;
  if (eta.state === "queued") return `#${eta.position} in queue, ${waitText(eta.startsIn)}`;
  const p = eta.progress;
  const side = p?.side?.[song.id];
  if (side) return side.total > 0 && side.step > 0 ? `${side.detail} ${Math.round((side.step / side.total) * 100)}%` : side.detail;
  const parts: string[] = [];
  if (p && song.kind === "upload") parts.push(p.total > 0 ? `${p.detail || phaseWord[p.phase]} ${Math.round((p.step / p.total) * 100)}%` : p.detail || phaseWord[p.phase]);
  else if (p && song.kind === "stem" && p.detail) parts.push(p.detail);
  else if (p && song.kind === "voice" && p.detail) parts.push(p.total > 0 ? `${p.detail} ${Math.round((p.step / p.total) * 100)}%` : p.detail);
  else if (p && splitClips(p)) {
    const role = clipRole(p, song);
    if (role === "waiting") return `Up next, ${etaText(eta.remaining)}`;
    if (role === "saving") return "Saving";
    parts.push(phaseText(p));
    parts.push(etaText(eta.clip?.remaining ?? eta.remaining));
    return parts.join(", ");
  } else if (p) parts.push(phaseText(p, p.clips > 1 && p.phase !== "decode" && (!p.perClip || p.songId) ? `, clip ${p.clip} of ${p.clips}` : "")); else parts.push(song.status === "planning" ? "Writing the song" : "Starting");
  parts.push(eta.fraction >= 0.97 ? "almost done" : etaText(eta.remaining));
  return parts.join(", ");
}

export function ProgressRing({ eta, song }: { eta: JobEta; song: Song }) {
  const id = useId();
  const r = 26;
  const c = 2 * Math.PI * r;
  const peak = useRef(0);
  const split = eta.state === "running" && splitClips(eta.progress);
  const role = split && eta.state === "running" && eta.progress ? clipRole(eta.progress, song) : "active";
  const waiting = role === "waiting";
  const clipFraction = role === "saving" ? 1 : eta.state === "running" ? (eta.clip?.fraction ?? eta.fraction) : 0;
  const side = eta.state === "running" ? eta.progress?.side?.[song.id] : undefined;
  const raw = eta.state !== "running" || waiting ? 0 : split ? clipFraction : eta.fraction;
  const fraction = side ? (side.total > 0 ? Math.min(0.99, side.step / side.total) : 0) : waiting ? 0 : Math.max(peak.current, raw);
  peak.current = fraction;
  const percent = Math.round(fraction * 100);
  return (
    <span className="absolute inset-0 z-2 flex items-center justify-center bg-black/45 backdrop-blur-[1px]" aria-live="polite">
      <svg viewBox="0 0 60 60" className="size-15 -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#c98a1b" />
            <stop offset="1" stopColor="#f0c062" />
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
