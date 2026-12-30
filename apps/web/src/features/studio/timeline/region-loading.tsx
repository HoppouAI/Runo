import { LoaderCircle } from "lucide-react";
import type { StudioRegion } from "@runo/shared";
import { etaText, useJobEta, waitText } from "@/features/engine/progress-store";
import { liveRegion, useAssets } from "../engine/assets";
import { useLive } from "../engine/live-stems";
import { clamp, secondsPerBeat } from "../model";
import { splitWords } from "../splits";
import { useStudio } from "../studio-store";
import { headWidth } from "./view";

export const useRegionSplit = (region: StudioRegion | undefined) => useAssets((s) => (region?.assetId ? s.splitting[region.assetId] : undefined));

export function useSplitText(jobId: string) {
  const split = useStudio((s) => s.doc.splits.find((x) => x.jobId === jobId));
  const eta = useJobEta(split?.song?.job ?? jobId, true);
  const { doing } = splitWords[split?.kind ?? "split"];
  if (!eta) return { fraction: 0, short: doing, long: doing, detail: "" };
  if (eta.state === "queued") return { fraction: 0, short: "In line", long: `In line, ${waitText(eta.startsIn)}`, detail: "Other work is ahead of this" };
  const percent = split?.song ? doing : `${doing} ${Math.round(eta.fraction * 100)}%`;
  return { fraction: eta.fraction, short: percent, long: `${percent}, ${etaText(eta.remaining)}`, detail: eta.progress?.detail ?? "" };
}

type Props = { jobId: string; region: StudioRegion; color: string; top: number; width: number; pxPerBeat: number };

export function RegionLoading({ jobId, region, color, top, width, pxPerBeat }: Props) {
  const { fraction, short, long, detail } = useSplitText(jobId);
  const filled = useLive((s) => (region.assetId ? (s.filled[region.assetId] ?? 0) : 0));
  const bpm = useStudio((s) => s.doc.bpm);
  const live = filled > 0 && liveRegion(region) !== null;
  const from = live ? clamp(((filled - region.offset) / secondsPerBeat(bpm)) * pxPerBeat, 0, width) : 0;
  const left = width - from;
  if (left < 1) return null;
  return (
    <div className="pointer-events-none absolute right-0 bottom-0" style={{ top, left: from }}>
      <div className="absolute inset-0 animate-shimmer motion-reduce:animate-none" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }} />
      {!live && <div className="absolute inset-y-0 left-0 transition-[width] duration-1000 ease-linear" style={{ width: `${fraction * 100}%`, background: `color-mix(in srgb, ${color} 30%, transparent)` }} />}
      <span className="sticky flex h-full w-max items-center gap-1.5 px-2 text-xs font-medium whitespace-nowrap tabular-nums" style={{ left: headWidth }} title={detail || undefined}>
        {left > 24 && <LoaderCircle size={13} className="shrink-0 animate-spin" />}
        {left > 220 ? long : left > 110 ? short : ""}
      </span>
    </div>
  );
}
