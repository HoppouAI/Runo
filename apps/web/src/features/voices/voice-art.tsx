import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";

export function VoiceArt({ seed, className }: { seed: string; className?: string }) {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden", className)}>
      <img src={songArtUrl(seed)} alt="" className="voice-mask size-full object-cover" />
    </span>
  );
}
