import { Dices, Info, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { seedMax } from "@runo/shared";
import { TickSlider } from "@/components/ui/tick-slider";
import { cn } from "@/lib/cn";
import { EditableValue } from "./editable-value";

export function Row({ label, hint, onReset, children }: { label: string; hint: string; onReset?: () => void; children: ReactNode }) {
  return (
    <div className="flex min-h-13 items-center gap-2 rounded-xl bg-background-primary px-4 py-2 text-xs text-foreground-primary">
      <div className="flex min-w-31 shrink-0 items-center gap-1">
        <span className="whitespace-nowrap">{label}</span>
        <span title={hint} className="shrink-0 text-foreground-inactive">
          <Info size={12} strokeWidth={2} />
        </span>
        {onReset && (
          <button type="button" aria-label={`Reset ${label}`} title="Reset to the default" onClick={onReset} className="grid size-4 shrink-0 place-items-center rounded-full text-foreground-tertiary transition-colors hover:text-foreground-primary">
            <RotateCcw size={12} strokeWidth={2} />
          </button>
        )}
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
  format?: { text: (v: number) => string; parse: (typed: number) => number };
};

export function SliderRow({ label, hint, value, onChange, thresholdLabel, defaultValue = 50, max = 100, ticks = 11, format }: SliderRowProps) {
  const shown = format ? format.text(value) : String(value);
  return (
    <Row label={label} hint={hint} onReset={value === defaultValue ? undefined : () => onChange(defaultValue)}>
      <TickSlider label={label} value={value} max={max} ticks={ticks} onChange={onChange} thresholdLabel={thresholdLabel} />
      <EditableValue
        label={label}
        value={value}
        onCommit={onChange}
        text={shown}
        draft={format ? shown : undefined}
        suffix={format ? "" : undefined}
        clamp={(v) => Math.min(max, Math.max(0, Math.round(format ? format.parse(v) : v)))}
      />
    </Row>
  );
}

type Choice<T> = { value: T; label: string };

type ChoiceRowProps<T> = {
  label: string;
  hint: string;
  value: T | null;
  options: Choice<T>[];
  onChange: (v: T) => void;
};

export function ChoiceRow<T extends string | number>({ label, hint, value, options, onChange }: ChoiceRowProps<T>) {
  return (
    <Row label={label} hint={hint}>
      <div className="-mr-2 flex flex-1 justify-end gap-0.5">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-lg px-2 py-1 text-xs font-medium whitespace-nowrap text-foreground-tertiary transition-colors hover:text-foreground-primary",
              value === o.value && "bg-background-fog-thick text-foreground-primary",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Row>
  );
}

const songSeedHint = "A fixed number reproduces the same song with the same prompt, model and settings. Extra songs in a batch count up from it. Leave it empty for a fresh random seed every time";

export function SeedRow({ value, onChange, hint = songSeedHint }: { value: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <Row label="Seed" hint={hint}>
      <div className="-mr-2 flex flex-1 items-center justify-end gap-1">
        <input
          aria-label="Seed"
          inputMode="numeric"
          value={value < 0 ? "" : String(value)}
          placeholder="Random"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits ? Math.min(seedMax, Number(digits)) : -1);
          }}
          className="w-28 rounded-lg bg-background-fog-thick px-2 py-1 text-right font-mono text-xs text-foreground-primary outline-none placeholder:font-sans placeholder:text-foreground-tertiary focus:ring-1 focus:ring-border-focus/60"
        />
        <button
          type="button"
          onClick={() => onChange(Math.floor(Math.random() * seedMax))}
          title="Roll a seed"
          aria-label="Roll a seed"
          className="rounded-lg p-1 text-foreground-tertiary transition-colors hover:text-foreground-primary"
        >
          <Dices size={16} strokeWidth={1.75} />
        </button>
      </div>
    </Row>
  );
}
