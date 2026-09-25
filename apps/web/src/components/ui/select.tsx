import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { arrowClass, chevronFlip, Nub } from "./menu";

export type SelectOption<T extends string> = { value: T; label: string; description?: string; disabled?: boolean };

type Props<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  ariaLabel: string;
  className?: string;
  size?: "sm" | "md";
  variant?: "standard" | "outline" | "glass";
  disabled?: boolean;
  icon?: ReactNode;
};

const variants = {
  standard: "bg-background-tertiary hover:bg-dumbo-200",
  outline: "bg-transparent glass-border hover:bg-background-glass-thin",
  glass: "bg-background-glass-thin hover:bg-background-glass-thick",
};

export function Select<T extends string>({ value, onChange, options, ariaLabel, className, size = "md", variant = "glass", disabled, icon }: Props<T>) {
  const items = options.map((o) => ({ value: o.value, label: o.label }));
  return (
    <BaseSelect.Root<T> value={value} onValueChange={(v) => v !== null && onChange(v)} items={items} disabled={disabled}>
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        className={cn(
          "group inline-flex items-center justify-between gap-2 rounded-full font-medium text-foreground-primary outline-none select-none focus-visible:ring-2 focus-visible:ring-border-focus/60 data-disabled:opacity-40",
          variants[variant],
          size === "sm" ? "h-10 px-4 text-xs" : "h-10 px-4 text-[15px]",
          className,
        )}
      >
        {icon && <span className="text-foreground-primary [&>svg]:size-4">{icon}</span>}
        <BaseSelect.Value />
        <BaseSelect.Icon className={cn("text-foreground-tertiary", chevronFlip)}>
          <ChevronDown size={14} />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner sideOffset={10} alignItemWithTrigger={false} className="z-50 outline-none">
          <BaseSelect.Popup className="popup min-w-(--anchor-width) p-1">
            <BaseSelect.Arrow className={arrowClass}>
              <Nub />
            </BaseSelect.Arrow>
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
