import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "@/lib/cn";

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
  size?: "md" | "sm";
};

export function Switch({ checked, onChange, label, disabled, className, size = "md" }: Props) {
  const sm = size === "sm";
  return (
    <BaseSwitch.Root
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full bg-background-glass-thick p-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 data-checked:bg-accent-brand data-disabled:opacity-40",
        sm ? "h-5 w-8" : "h-6 w-10",
        className,
      )}
    >
      <BaseSwitch.Thumb className={cn("rounded-full bg-foreground-primary shadow-card transition-transform", sm ? "h-4 w-4 data-checked:translate-x-3" : "h-5 w-5 data-checked:translate-x-4")} />
    </BaseSwitch.Root>
  );
}

export function SwitchRow({ title, body, ...rest }: Props & { title: string; body?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-3">
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground-primary">{title}</span>
        {body && <span className="text-xs text-foreground-tertiary">{body}</span>}
      </span>
      <Switch {...rest} />
    </label>
  );
}
