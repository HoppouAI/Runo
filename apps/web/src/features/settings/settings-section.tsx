import type { ReactNode } from "react";
import { AlertTriangle, Check, Info, RotateCw } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";

type SectionProps = { title: string; body?: ReactNode; action?: ReactNode; plain?: boolean; children: ReactNode };

export function SettingsSection({ title, body, action, plain, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-0.5">
        <div className="flex min-w-0 max-w-2xl flex-col gap-1">
          <h2 className="text-[15px] leading-6 font-semibold text-foreground-primary">{title}</h2>
          {body && <p className="text-xs leading-5 text-foreground-tertiary">{body}</p>}
        </div>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </header>
      {plain ? children : <SettingsCard>{children}</SettingsCard>}
    </section>
  );
}

export function SettingsCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col divide-y divide-border-primary rounded-2xl border border-border-primary bg-background-glass-thin px-4 sm:px-5", className)}>{children}</div>;
}

export function RestartTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent-warning/12 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-accent-warning">
      <RotateCw size={11} strokeWidth={2.25} />
      {children}
    </span>
  );
}

function RowText({ title, body, tag }: { title: ReactNode; body?: ReactNode; tag?: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-foreground-primary">
        {title}
        {tag && <RestartTag>{tag}</RestartTag>}
      </span>
      {body && <span className="text-xs leading-5 text-foreground-tertiary">{body}</span>}
    </span>
  );
}

type RowProps = { title: ReactNode; body?: ReactNode; tag?: string; children: ReactNode };

export function SettingsRow({ title, body, tag, children }: RowProps) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <RowText title={title} body={body} tag={tag} />
      <div className="flex shrink-0 items-center sm:justify-end">{children}</div>
    </div>
  );
}

export function SettingsBlock({ title, body, tag, children }: RowProps) {
  return (
    <div className="flex flex-col gap-3 py-4">
      <RowText title={title} body={body} tag={tag} />
      {children}
    </div>
  );
}

type ToggleProps = { title: string; body?: ReactNode; tag?: string; label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void };

export function ToggleRow({ title, body, tag, label, checked, disabled, onChange }: ToggleProps) {
  return (
    <label className={cn("flex items-center justify-between gap-6 py-4 sm:gap-8", disabled ? "cursor-default" : "cursor-pointer")}>
      <RowText title={title} body={body} tag={tag} />
      <Switch checked={checked} disabled={disabled} label={label} onChange={onChange} />
    </label>
  );
}

export function SettingsFooter({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 py-3.5 text-xs text-foreground-tertiary">{children}</div>;
}

export function SettingsNote({ tone = "info", children }: { tone?: "info" | "warning"; children: ReactNode }) {
  const Icon = tone === "warning" ? AlertTriangle : Info;
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-xs leading-5 text-foreground-secondary", tone === "warning" ? "border-accent-warning/25 bg-accent-warning/8" : "border-border-primary bg-background-glass-thin")}>
      <Icon size={16} strokeWidth={2} className={cn("mt-0.5 shrink-0", tone === "warning" ? "text-accent-warning" : "text-accent-brand")} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, labels }: { value: T; options: readonly T[]; onChange: (v: T) => void; label: string; labels?: Partial<Record<T, string>> }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-9 items-center gap-0.5 rounded-full bg-background-tertiary p-1">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={cn(
            "flex h-full items-center rounded-full px-3 text-xs font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60",
            value === o ? "bg-background-button-primary text-foreground-button-primary" : "text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary",
          )}
        >
          {labels?.[o] ?? o}
        </button>
      ))}
    </div>
  );
}

export function MultiToggle<T extends string>({ value, options, onChange, label }: { value: readonly T[]; options: readonly { value: T; label: string; disabled?: boolean }[]; onChange: (v: T[]) => void; label: string }) {
  const flip = (o: T) => onChange(value.includes(o) ? value.filter((v) => v !== o) : [...value, o]);
  return (
    <div role="group" aria-label={label} className="flex h-9 w-fit items-center gap-0.5 rounded-full bg-background-tertiary p-1">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            disabled={o.disabled}
            onClick={() => flip(o.value)}
            className={cn(
              "flex h-full items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60 disabled:pointer-events-none disabled:opacity-40",
              on ? "bg-background-button-primary text-foreground-button-primary" : "text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary",
            )}
          >
            {on && <Check size={12} strokeWidth={2.5} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ children, mono }: { children: ReactNode; mono?: boolean }) {
  return <span className={cn("rounded-md bg-background-glass-thick px-2 py-0.5 text-[11px] text-foreground-secondary", mono && "font-mono")}>{children}</span>;
}
