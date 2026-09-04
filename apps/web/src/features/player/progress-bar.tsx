import { Slider } from "@base-ui/react/slider";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";

type Props = {
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
  disabled?: boolean;
  className?: string;
};

export function ProgressBar({ position, duration, onSeek, disabled, className }: Props) {
  const max = duration > 0 ? duration : 1;
  return (
    <div className={cn("flex w-full items-center gap-2", className)}>
      <span className="min-w-8 text-right text-xs tabular-nums text-foreground-tertiary">{formatDuration(position)}</span>
      <Slider.Root value={Math.min(position, max)} min={0} max={max} step={0.1} disabled={disabled} onValueChange={(v) => onSeek(Array.isArray(v) ? (v[0] ?? 0) : v)} className="min-w-0 flex-1">
        <Slider.Control className="group flex h-4 w-full touch-none items-center select-none">
          <Slider.Track className="relative h-1 w-full overflow-clip rounded-sm bg-background-glass-dense">
            <Slider.Indicator className="rounded-sm bg-foreground-primary" />
            <Slider.Thumb aria-label="Playback progress" className="size-3 rounded-full bg-foreground-primary opacity-0 transition-opacity group-hover:opacity-100 data-dragging:opacity-100 focus-visible:opacity-100" />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <span className="min-w-8 text-left text-xs tabular-nums text-foreground-tertiary">{formatDuration(duration)}</span>
    </div>
  );
}
