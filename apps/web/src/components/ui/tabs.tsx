import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { cn } from "@/lib/cn";

type Tab<T extends string> = { value: T; label: string; disabled?: boolean };

type Props<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  tabs: Tab<T>[];
  ariaLabel: string;
  className?: string;
  variant?: "pill" | "underline";
};

export function SegmentedTabs<T extends string>({ value, onChange, tabs, ariaLabel, className, variant = "pill" }: Props<T>) {
  return (
    <BaseTabs.Root value={value} onValueChange={(v) => onChange(v as T)} className={className}>
      <BaseTabs.List
        aria-label={ariaLabel}
        className={cn(
          "relative flex items-center gap-1",
          variant === "pill" ? "rounded-full bg-background-glass-thin p-1" : "border-b border-border-primary",
        )}
      >
        {tabs.map((tab) => (
          <BaseTabs.Tab
            key={tab.value}
            value={tab.value}
            disabled={tab.disabled}
            className={cn(
              "relative z-10 select-none px-3 text-sm font-medium text-foreground-tertiary outline-none transition-colors hover:text-foreground-primary data-selected:text-foreground-primary data-disabled:opacity-40",
              variant === "pill" ? "h-8 rounded-full" : "h-10",
            )}
          >
            {tab.label}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator
          className={cn(
            "absolute transition-[left,width] duration-200 ease-out",
            variant === "pill"
              ? "top-1/2 left-0 h-8 w-(--active-tab-width) -translate-y-1/2 translate-x-(--active-tab-left) rounded-full bg-background-glass-thick"
              : "bottom-0 left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) bg-foreground-primary",
          )}
        />
      </BaseTabs.List>
    </BaseTabs.Root>
  );
}
