import type { ReactNode } from "react";
import { songArtUrl } from "@/lib/format";
import { cn } from "@/lib/cn";

type Props = { seed: string; shade: string; className?: string; children: ReactNode };

export function CoverBadge({ seed, shade, className, children }: Props) {
  return (
    <span className={cn("absolute right-1 bottom-1 z-3 isolate flex min-h-6 items-center overflow-hidden rounded-xl px-1.5 font-mono text-[10px] tracking-tight", className)}>
      <img src={songArtUrl(seed)} alt="" className="absolute -right-1 -bottom-1 -z-2 size-18 max-w-none scale-150 object-cover blur-xl @lg:size-21.5" />
      <span aria-hidden className={cn("absolute inset-0 -z-1", shade)} />
      {children}
    </span>
  );
}
