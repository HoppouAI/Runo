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
          "relative isolate flex items-center",
          variant === "pill" ? "h-10 rounded-full p-0.75 glass-border" : "overflow-x-auto border-b border-border-primary scrollbar-hide",
        )}
      >
        {tabs.map((tab) => (
          <BaseTabs.Tab
            key={tab.value}
            value={tab.value}
            disabled={tab.disabled}
            className={cn(
              "relative z-10 flex items-center justify-center gap-2 whitespace-nowrap outline-none transition-colors select-none data-disabled:opacity-40",
              variant === "pill"
                ? "h-8.5 flex-1 rounded-[1.25rem] px-3 text-sm font-medium text-foreground-primary"
                : "h-11 px-4 py-3 text-sm leading-5 font-normal tracking-[0.02em] text-foreground-secondary hover:text-foreground-primary data-selected:text-foreground-primary",
            )}
          >
            {tab.label}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator
          className={cn(
            "absolute transition-[left,width] duration-200 ease-out",
            variant === "pill"
              ? "top-1/2 left-0 h-8.5 w-(--active-tab-width) -translate-y-1/2 translate-x-(--active-tab-left) rounded-[1.25rem] bg-background-glass-thick"
              : "bottom-0 left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) bg-foreground-primary",
          )}
        />
      </BaseTabs.List>
    </BaseTabs.Root>
  );
}
