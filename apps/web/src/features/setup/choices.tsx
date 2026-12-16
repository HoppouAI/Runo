import { modelQualities, type GpuBackend, type LmSize } from "@runo/shared";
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

export function QualityChips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: T[] }) {
  const known = modelQualities.filter((quality) => (options as string[]).includes(quality));
  const extra = options.filter((quality) => !(modelQualities as readonly string[]).includes(quality));
  const sorted = [...known, ...extra] as T[];
  return (
    <div className="flex flex-wrap gap-1.5">
      {sorted.map((quality) => (
        <button
          key={quality}
          type="button"
          aria-pressed={value === quality}
          onClick={() => onChange(quality)}
          className={cn(
            "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
            value === quality
              ? "border-accent-brand/60 bg-accent-brand/10 text-foreground-primary"
              : "border-border-primary bg-background-glass-thin text-foreground-secondary hover:bg-background-glass-thick",
          )}
        >
          {quality}
        </button>
      ))}
    </div>
  );
}
