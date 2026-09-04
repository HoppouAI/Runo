import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export type SelectOption<T extends string> = { value: T; label: string; description?: string; disabled?: boolean };

type Props<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  ariaLabel: string;
  className?: string;
  size?: "sm" | "md";
  disabled?: boolean;
};

export function Select<T extends string>({ value, onChange, options, ariaLabel, className, size = "md", disabled }: Props<T>) {
  const items = options.map((o) => ({ value: o.value, label: o.label }));
  return (
    <BaseSelect.Root<T> value={value} onValueChange={(v) => v !== null && onChange(v)} items={items} disabled={disabled}>
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex items-center justify-between gap-2 rounded-full bg-background-glass-thin font-medium text-foreground-primary outline-none select-none hover:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/60 data-disabled:opacity-40",
          size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
          className,
        )}
      >
        <BaseSelect.Value />
        <BaseSelect.Icon className="text-foreground-tertiary">
          <ChevronDown size={14} />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50 outline-none">
          <BaseSelect.Popup className="popup min-w-(--anchor-width) p-1">
            <BaseSelect.List className="max-h-(--available-height) overflow-y-auto">
              {options.map((o) => (
                <BaseSelect.Item
                  key={o.value}
                  value={o.value}
                  disabled={o.disabled}
                  className="grid cursor-default grid-cols-[1rem_1fr] items-start gap-2 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-disabled:opacity-40 data-highlighted:bg-background-glass-thick"
                >
                  <BaseSelect.ItemIndicator className="col-start-1 mt-0.5 text-accent-brand">
                    <Check size={14} />
                  </BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText className="col-start-2 flex flex-col">
                    <span className="text-foreground-primary">{o.label}</span>
                    {o.description && <span className="text-xs text-foreground-tertiary">{o.description}</span>}
                  </BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
