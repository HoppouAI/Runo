import type { ReactNode } from "react";

export function SettingsSection({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-background-glass-thin p-5">
      <header className="flex flex-col gap-1">
        <h2 className="text-base font-medium text-foreground-primary">{title}</h2>
        {body && <p className="text-xs text-foreground-tertiary">{body}</p>}
      </header>
      <div className="flex flex-col divide-y divide-border-primary">{children}</div>
    </section>
  );
}

export function SettingsRow({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground-primary">{title}</span>
        {body && <span className="text-xs text-foreground-tertiary">{body}</span>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
