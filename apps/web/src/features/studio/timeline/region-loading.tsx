import { LoaderCircle } from "lucide-react";
import type { StudioRegion } from "@runo/shared";
import { etaText, useJobEta, waitText } from "@/features/engine/progress-store";
import { useAssets } from "../engine/assets";
import { headWidth } from "./view";

export const useRegionSplit = (region: StudioRegion | undefined) => useAssets((s) => (region?.assetId ? s.splitting[region.assetId] : undefined));

export function useSplitText(jobId: string) {
  const eta = useJobEta(jobId, true);
  if (!eta) return { fraction: 0, short: "Splitting", long: "Splitting", detail: "" };
  if (eta.state === "queued") return { fraction: 0, short: "In line", long: `In line, ${waitText(eta.startsIn)}`, detail: "Other work is ahead of this split" };
  const percent = `Splitting ${Math.round(eta.fraction * 100)}%`;
  return { fraction: eta.fraction, short: percent, long: `${percent}, ${etaText(eta.remaining)}`, detail: eta.progress?.detail ?? "" };
}

export function RegionLoading({ jobId, color, top, width }: { jobId: string; color: string; top: number; width: number }) {
  const { fraction, short, long, detail } = useSplitText(jobId);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0" style={{ top }}>
      <div className="absolute inset-0 animate-shimmer motion-reduce:animate-none" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }} />
      <div className="absolute inset-y-0 left-0 transition-[width] duration-1000 ease-linear" style={{ width: `${fraction * 100}%`, background: `color-mix(in srgb, ${color} 30%, transparent)` }} />
      <span className="sticky flex h-full w-max items-center gap-1.5 px-2 text-xs font-medium whitespace-nowrap tabular-nums" style={{ left: headWidth }} title={detail || undefined}>
        <LoaderCircle size={13} className="shrink-0 animate-spin" />
        {width > 220 ? long : width > 110 ? short : ""}
      </span>
    </div>
  );
}
