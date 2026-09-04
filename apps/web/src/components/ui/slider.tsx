import { Slider as BaseSlider } from "@base-ui/react/slider";
import { cn } from "@/lib/cn";

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  format?: (value: number) => string;
  disabled?: boolean;
  className?: string;
};

export function Slider({ label, value, onChange, min = 0, max = 100, step = 1, hint, format, disabled, className }: Props) {
  const ticks = [0, 25, 50, 75, 100];
  return (
    <BaseSlider.Root
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={(v) => onChange(Array.isArray(v) ? (v[0] ?? min) : v)}
      className={cn("flex flex-col gap-1.5", className)}
    >
      <div className="flex items-center justify-between text-sm">
        <BaseSlider.Label className="font-medium text-foreground-primary">{label}</BaseSlider.Label>
        <span className="text-xs text-foreground-tertiary">{hint}</span>
      </div>
      <div className="flex items-center gap-3">
        <BaseSlider.Control className="flex h-6 flex-1 touch-none items-center select-none">
          <BaseSlider.Track className="relative h-1 w-full rounded-full bg-background-glass-thick">
            {ticks.map((t) => (
              <span
                key={t}
                className="absolute top-1/2 h-1.5 w-0.5 -translate-y-1/2 rounded-full bg-foreground-inactive/50"
                style={{ left: `${t}%` }}
              />
            ))}
            <BaseSlider.Indicator className="rounded-full bg-accent-brand" />
            <BaseSlider.Thumb
              aria-label={label}
              className="size-4 rounded-full bg-foreground-primary shadow-card transition-transform data-dragging:scale-110 has-focus-visible:ring-2 has-focus-visible:ring-accent-brand/50"
            />
          </BaseSlider.Track>
        </BaseSlider.Control>
        <BaseSlider.Value className="w-10 text-right text-xs tabular-nums text-foreground-secondary">
          {(_formatted, values) => (format ? format(values[0] ?? 0) : `${values[0] ?? 0}%`)}
        </BaseSlider.Value>
      </div>
    </BaseSlider.Root>
  );
}
