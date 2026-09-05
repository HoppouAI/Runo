import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { TickSlider } from "@/components/ui/tick-slider";

export function Row({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex min-h-13 items-center gap-2 rounded-xl bg-background-primary px-4 py-2 text-xs text-foreground-primary">
      <div className="flex min-w-31 items-center gap-1">
        <span>{label}</span>
        <span title={hint} className="text-foreground-inactive">
          <Info size={12} strokeWidth={2} />
        </span>
      </div>
      {children}
    </div>
  );
}

type SliderRowProps = {
  label: string;
  hint: string;
  value: number;
  onChange: (v: number) => void;
  thresholdLabel: (v: number) => string;
  defaultValue?: number;
  max?: number;
  ticks?: number;
};

export function SliderRow({ label, hint, value, onChange, thresholdLabel, defaultValue = 50, max = 100, ticks = 11 }: SliderRowProps) {
  return (
    <Row label={label} hint={hint}>
      <TickSlider label={label} value={value} max={max} ticks={ticks} onChange={onChange} thresholdLabel={thresholdLabel} />
      <button type="button" onClick={() => onChange(defaultValue)} title={`Reset to ${defaultValue}%`} className="min-w-10 flex-1 text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80">
        {value}%
      </button>
    </Row>
  );
}
