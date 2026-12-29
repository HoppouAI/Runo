import type { ReactNode } from "react";
import type { ModelEngine } from "@runo/shared";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { Chip } from "@/features/settings/settings-section";
import { engineCards } from "./plans";

export type Step = "welcome" | "hardware" | "models" | "storage" | "download" | "ready";

const steps: { id: Step; label: string }[] = [
  { id: "welcome", label: "Welcome" },
  { id: "hardware", label: "Hardware" },
  { id: "models", label: "Models" },
  { id: "storage", label: "Storage" },
  { id: "download", label: "Download" },
  { id: "ready", label: "Ready" },
];

export const gb = (n: number) => (n < 0.1 ? "Installed" : `${n.toFixed(1)} GB`);

export function Stepper({ step }: { step: Step }) {
  const at = steps.findIndex((s) => s.id === step);
  return (
    <ol className="flex items-center gap-2">
      {steps.map((s, i) => (
        <li key={s.id} className="flex flex-1 items-center gap-2">
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-colors",
              i < at ? "bg-foreground-primary text-background-primary" : i === at ? "bg-background-button-primary text-foreground-button-primary ring-4 ring-foreground-primary/10" : "bg-background-glass-thick text-foreground-tertiary",
            )}
          >
            {i < at ? <Check size={12} strokeWidth={3} /> : i + 1}
          </span>
          <span className={cn("hidden text-xs font-medium whitespace-nowrap sm:inline", i <= at ? "text-foreground-primary" : "text-foreground-tertiary")}>{s.label}</span>
          {i < steps.length - 1 && <span className={cn("h-px flex-1 rounded-full", i < at ? "bg-foreground-primary/60" : "bg-border-primary")} />}
        </li>
      ))}
    </ol>
  );
}

export function Fact({ icon, label, value, warn }: { icon: ReactNode; label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-background-glass-thin px-3.5 py-3">
      <span className={cn("mt-0.5 shrink-0 text-foreground-tertiary [&>svg]:size-4", warn && "text-accent-warning")}>{icon}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[11px] text-foreground-tertiary">{label}</span>
        <span className="truncate text-sm font-medium text-foreground-primary">{value}</span>
      </span>
    </div>
  );
}

function Tick({ on }: { on: boolean }) {
  return (
    <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors", on ? "border-foreground-primary bg-foreground-primary text-background-primary" : "border-border-secondary")}>
      {on && <Check size={12} strokeWidth={3} />}
    </span>
  );
}

export function Choice({ selected, onClick, title, body, tag, children }: { selected: boolean; onClick: () => void; title: string; body: string; tag?: ReactNode; children?: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex flex-col gap-2 rounded-2xl border p-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
        selected ? "border-foreground-primary/80 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin hover:border-border-secondary hover:bg-background-glass-thick",
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-foreground-primary">{title}</span>
          {tag}
        </span>
        <Tick on={selected} />
      </span>
      <span className="text-xs leading-5 text-foreground-tertiary">{body}</span>
      {children}
    </button>
  );
}

export function Recommended() {
  return <span className="rounded-md bg-accent-success/15 px-1.5 py-0.5 text-[11px] font-medium text-accent-success">Recommended</span>;
}

type EngineChoiceProps = { id: ModelEngine; version?: string; selected: boolean; primary: boolean; many: boolean; size: number; needs: number; recommended: boolean; tight: boolean; onToggle: () => void; onPrimary: () => void };

export function EngineChoice({ id, version, selected, primary, many, size, needs, recommended, tight, onToggle, onPrimary }: EngineChoiceProps) {
  const card = engineCards.find((c) => c.id === id)!;
  return (
    <div className={cn("flex flex-col rounded-2xl border transition-colors", selected ? "border-foreground-primary/80 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin hover:border-border-secondary")}>
      <button type="button" aria-pressed={selected} onClick={onToggle} className="flex flex-1 flex-col gap-3 rounded-2xl p-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60">
        <span className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 flex-col items-start gap-1.5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-display text-xl font-bold tracking-tight text-foreground-primary">{card.label}</span>
              <span className="rounded-md bg-background-glass-thick px-1.5 py-0.5 font-mono text-[11px] text-foreground-secondary">{version ?? card.version}</span>
            </span>
            <span className="flex h-5 items-center">{recommended && <Recommended />}</span>
          </span>
          <Tick on={selected} />
        </span>
        <span className="flex flex-wrap gap-1.5">
          {card.strengths.map((s) => (
            <Chip key={s}>{s}</Chip>
          ))}
        </span>
        <span className="text-xs leading-5 text-foreground-secondary">{card.body}</span>
        <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1.5 border-t border-border-primary pt-3">
          {card.features.map((f) => (
            <span key={f.label} className="inline-flex items-center gap-1 text-[11px] text-foreground-tertiary">
              <f.icon size={12} strokeWidth={1.75} className="shrink-0" />
              {f.label}
            </span>
          ))}
        </span>
      </button>
      <div className="flex min-h-10 items-center justify-between gap-3 border-t border-border-primary px-5 py-2.5 text-[11px] text-foreground-tertiary">
        <span className={cn("tabular-nums", tight && "text-accent-warning")}>
          {gb(size)} · needs {needs} GB
        </span>
        {selected && many && (primary ? (
          <span className="font-medium text-foreground-primary">Opens on Create</span>
        ) : (
          <button type="button" onClick={onPrimary} className="text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
            Open this on Create
          </button>
        ))}
      </div>
    </div>
  );
}
