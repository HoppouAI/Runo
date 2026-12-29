import type { ReactElement, ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";

export function Pop({ trigger, children, className, align = "center" }: { trigger: ReactNode; children: ReactNode; className?: string; align?: "start" | "center" | "end" }) {
  return (
    <Popover.Root>
      <Popover.Trigger render={trigger as ReactElement} />
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align={align} className="z-50">
          <Popover.Popup className={cn("popup p-4 text-foreground-primary", className)}>{children}</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function LabeledSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground-secondary">
      <Switch size="sm" checked={checked} onChange={onChange} label={label} />
      {label}
    </label>
  );
}
