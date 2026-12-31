import { LoaderCircle } from "lucide-react";
import type { StudioRegion } from "@runo/shared";
import { etaText, useJobEta, waitText } from "@/features/engine/progress-store";
import { cn } from "@/lib/cn";
import { assetReady, liveRegion, useAssets } from "../engine/assets";
import { useDownloads } from "../engine/download";
import { useLive } from "../engine/live-stems";
import { useMidiRuns } from "../make-midi";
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

type Look = { region: StudioRegion; color: string; top: number; width: number };
type Bar = Omit<Look, "region"> & { from?: number; fraction: number | null; long: string; short: string; detail?: string; quick?: boolean; over?: boolean };

function LoadingBar({ color, top, width, from = 0, fraction, long, short, detail, quick, over }: Bar) {
  const left = width - from;
  if (left < 1) return null;
  return (
    <div className={cn("pointer-events-none absolute right-0 bottom-0", over && "bg-background-primary/70")} style={{ top, left: from }}>
      <div className="absolute inset-0 animate-shimmer motion-reduce:animate-none" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }} />
      {fraction !== null && <div className={cn("absolute inset-y-0 left-0 transition-[width] ease-linear", quick ? "duration-150" : "duration-1000")} style={{ width: `${fraction * 100}%`, background: `color-mix(in srgb, ${color} 30%, transparent)` }} />}
      <span className="sticky flex h-full w-max items-center gap-1.5 px-2 text-xs font-medium whitespace-nowrap tabular-nums" style={{ left: headWidth }} title={detail || undefined}>
        {left > 24 && <LoaderCircle size={13} className="shrink-0 animate-spin" />}
        {left > 220 ? long : left > 110 ? short : ""}
      </span>
    </div>
  );
}

export function RegionLoading({ jobId, region, pxPerBeat, ...look }: Look & { jobId: string; pxPerBeat: number }) {
  const text = useSplitText(jobId);
  const filled = useLive((s) => (region.assetId ? (s.filled[region.assetId] ?? 0) : 0));
  const bpm = useStudio((s) => s.doc.bpm);
  const live = filled > 0 && liveRegion(region) !== null;
  const from = live ? clamp(((filled - region.offset) / secondsPerBeat(bpm)) * pxPerBeat, 0, look.width) : 0;
  return <LoadingBar {...look} {...text} from={from} fraction={live ? null : text.fraction} />;
}

export function MidiLoading({ region, ...look }: Look) {
  const run = useMidiRuns((s) => s[region.id]);
  if (!run) return null;
  const text = run.progress > 0 ? `${run.doing} ${Math.round(run.progress * 100)}%` : run.doing;
  return <LoadingBar {...look} fraction={run.progress} long={text} short={text} detail="Right click to stop" quick over />;
}

export function AudioLoading({ region, ...look }: Look) {
  const id = region.assetId ?? "";
  const ready = useAssets(() => assetReady(id));
  const have = useDownloads((s) => s[id]);
  if (ready || !id) return null;
  const text = have === undefined ? "Loading" : `Loading ${Math.round(have * 100)}%`;
  return <LoadingBar {...look} fraction={have ?? null} long={text} short={text} quick />;
}
