import { cn } from "@/lib/cn";

type Option<T extends string> = { value: T; label: string; description?: string };

export function SmallChoice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly Option<T>[]; onChange: (v: T) => void }) {
  const hint = options.find((o) => o.value === value)?.description;
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <span className="flex min-w-0 flex-col text-xs">
        <span className="text-foreground-secondary">{label}</span>
        {hint && <span className="text-foreground-tertiary">{hint}</span>}
      </span>
      <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-0.5 rounded-lg bg-background-glass-thick p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn("rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap text-foreground-tertiary outline-none transition-colors hover:text-foreground-primary focus-visible:ring-2 focus-visible:ring-border-focus/60", value === o.value && "bg-background-fog-thick text-foreground-primary")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
