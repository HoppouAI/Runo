import { useState } from "react";
import { Slider } from "@base-ui/react/slider";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { usePlayer } from "./player-store";

type Props = {
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
  disabled?: boolean;
  live?: boolean;
  buffered?: number;
  className?: string;
};

const single = (v: number | readonly number[]) => (Array.isArray(v) ? (v[0] ?? 0) : (v as number));

export function ProgressBar({ position, duration, onSeek, disabled, live, buffered = 0, className }: Props) {
  const length = live ? buffered : duration;
  const max = length > 0 ? length : 1;
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? Math.min(position, max);
  return (
    <div className={cn("flex w-full items-center gap-2", className)}>
      <span className="min-w-8 text-right text-xs tabular-nums text-foreground-tertiary">{formatDuration(shown)}</span>
      <Slider.Root
        value={shown}
        min={0}
        max={max}
        step={0.1}
        disabled={disabled}
        onValueChange={(v) => setDrag(single(v))}
        onValueCommitted={(v) => {
          setDrag(null);
          onSeek(single(v));
        }}
        className="min-w-0 flex-1"
      >
        <Slider.Control className="group flex h-4 w-full cursor-pointer touch-none items-center select-none data-disabled:cursor-default">
          <Slider.Track className="relative h-1 w-full rounded-full bg-background-glass-dense transition-[height] duration-150 group-hover:h-1.5 group-data-dragging:h-1.5">
            <Slider.Indicator className="rounded-full bg-foreground-primary group-data-disabled:bg-transparent" />
            <Slider.Thumb
              aria-label="Playback progress"
              className="size-3 rounded-full bg-foreground-primary shadow-[0_1px_4px_rgba(0,0,0,0.5)] outline-none transition-transform duration-150 group-hover:scale-125 focus-visible:ring-2 focus-visible:ring-border-focus/60 data-dragging:scale-125 data-disabled:opacity-0"
            />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      {live ? (
        <span className="min-w-8 text-left text-xs whitespace-nowrap text-foreground-secondary tabular-nums" title={`${formatDuration(buffered)} ready so far`}>
          Streaming <span className="text-foreground-tertiary">({formatDuration(buffered)})</span>
        </span>
      ) : (
        <span className="min-w-8 text-left text-xs tabular-nums text-foreground-tertiary">{formatDuration(duration)}</span>
      )}
    </div>
  );
}

export function LiveProgress({ fallback, ...rest }: Omit<Props, "position" | "duration"> & { fallback: number }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  return <ProgressBar position={position} duration={duration || fallback} {...rest} />;
}
