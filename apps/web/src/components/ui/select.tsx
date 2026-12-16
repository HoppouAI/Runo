import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { arrowClass, chevronFlip, Nub } from "./menu";

export type SelectOption<T extends string> = { value: T; label: string; description?: string; disabled?: boolean; group?: string };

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
  valueClassName?: string;
};

const variants = {
  standard: "bg-background-tertiary hover:bg-ink-200",
  outline: "bg-transparent glass-border hover:bg-background-glass-thin",
  glass: "bg-background-glass-thin hover:bg-background-glass-thick",
};

export function Select<T extends string>({ value, onChange, options, ariaLabel, className, size = "md", variant = "glass", disabled, icon, valueClassName }: Props<T>) {
  const items = options.map((o) => ({ value: o.value, label: o.label }));
  const groups = options.reduce<{ label: string; options: SelectOption<T>[] }[]>((acc, o) => {
    const last = acc[acc.length - 1];
    if (last && last.label === (o.group ?? "")) last.options.push(o);
    else acc.push({ label: o.group ?? "", options: [o] });
    return acc;
  }, []);
  const renderItem = (o: SelectOption<T>) => (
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
        <span className="wrap-anywhere text-foreground-primary">{o.label}</span>
        {o.description && <span className="text-xs wrap-anywhere text-foreground-tertiary">{o.description}</span>}
      </BaseSelect.ItemText>
    </BaseSelect.Item>
  );
  return (
    <BaseSelect.Root<T> value={value} onValueChange={(v) => v !== null && onChange(v)} items={items} disabled={disabled}>
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        className={cn(
          "group inline-flex max-w-full items-center justify-between gap-2 rounded-full font-medium whitespace-nowrap text-foreground-primary outline-none select-none focus-visible:ring-2 focus-visible:ring-border-focus/60 data-disabled:opacity-40",
          variants[variant],
          size === "sm" ? "h-10 px-4 text-xs" : "h-10 px-4 text-[15px]",
          className,
        )}
      >
        {icon && <span className="text-foreground-primary [&>svg]:size-4">{icon}</span>}
        <BaseSelect.Value className={cn("min-w-0 truncate", valueClassName)} />
        <BaseSelect.Icon className={cn("shrink-0 text-foreground-tertiary", chevronFlip)}>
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
              {groups.map((g, i) =>
                g.label ? (
                  <BaseSelect.Group key={g.label} className={cn(i > 0 && "mt-1 border-t border-border-primary pt-1")}>
                    <BaseSelect.GroupLabel className="px-2.5 pt-2 pb-1 text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">{g.label}</BaseSelect.GroupLabel>
                    {g.options.map(renderItem)}
                  </BaseSelect.Group>
                ) : (
                  g.options.map(renderItem)
                ),
              )}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
