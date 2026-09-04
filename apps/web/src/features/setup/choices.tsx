import { tierInfo, type GpuBackend, type LmSize, type ModelTier } from "@opensuno/shared";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export const backendOptions: { value: GpuBackend; label: string; body: string }[] = [
  { value: "auto", label: "Auto detect", body: "Tries the best GPU backend first and falls back on its own" },
  { value: "cuda", label: "NVIDIA (CUDA)", body: "Fastest option on GeForce and RTX cards" },
  { value: "vulkan", label: "AMD or Intel (Vulkan)", body: "Works on most modern GPUs, including NVIDIA" },
  { value: "cpu", label: "CPU only", body: "No GPU needed, but a song takes several minutes" },
];

export const lmOptions: { value: LmSize; label: string; body: string; sizeGb: number }[] = [
  { value: "0.6B", label: "Small composer", body: "Quick lyrics and structure, fits in 6 GB cards", sizeGb: 0.7 },
  { value: "1.7B", label: "Balanced composer", body: "Better lyrics and song planning, recommended", sizeGb: 2 },
  { value: "4B", label: "Large composer", body: "Best lyrics and coherence, needs 12 GB or more", sizeGb: 4.5 },
];

type CardProps = {
  selected: boolean;
  onClick: () => void;
  title: string;
  body: string;
  meta?: string;
  disabled?: boolean;
  multi?: boolean;
};

export function ChoiceCard({ selected, onClick, title, body, meta, disabled, multi }: CardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
        selected ? "border-accent-brand/60 bg-accent-brand/10" : "border-border-primary bg-background-glass-thin hover:bg-background-glass-thick",
        disabled && "opacity-50",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border",
          multi ? "rounded-sm" : "rounded-full",
          selected ? "border-accent-brand bg-accent-brand text-background-primary" : "border-border-secondary",
        )}
      >
        {selected && <Check size={11} strokeWidth={3} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium text-foreground-primary">{title}</span>
          {meta && <span className="text-xs tabular-nums text-foreground-tertiary">{meta}</span>}
        </span>
        <span className="text-xs text-foreground-tertiary">{body}</span>
      </span>
    </button>
  );
}

export function TierCards({ value, onChange, installed = [] }: { value: ModelTier[]; onChange: (v: ModelTier[]) => void; installed?: ModelTier[] }) {
  const toggle = (tier: ModelTier) => onChange(value.includes(tier) ? value.filter((t) => t !== tier) : [...value, tier]);
  return (
    <div className="grid gap-2">
      {Object.values(tierInfo).map((tier) => (
        <ChoiceCard
          key={tier.tier}
          multi
          selected={value.includes(tier.tier)}
          onClick={() => toggle(tier.tier)}
          title={tier.label}
          body={tier.blurb}
          meta={installed.includes(tier.tier) ? "Installed" : `${tier.sizeGb} GB`}
        />
      ))}
    </div>
  );
}
