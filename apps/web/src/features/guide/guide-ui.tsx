import type { ReactNode } from "react";
import { AlertTriangle, Info, Lightbulb } from "lucide-react";
import { cn } from "@/lib/cn";

export function GuideSection({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-background-glass-thin p-5">
      <header className="flex flex-col gap-1">
        <h2 className="text-base font-medium text-foreground-primary">{title}</h2>
        {body && <p className="text-sm text-foreground-secondary">{body}</p>}
      </header>
      <div className="flex flex-col gap-4 text-sm leading-relaxed text-foreground-secondary">{children}</div>
    </section>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

export function Strong({ children }: { children: ReactNode }) {
  return <span className="font-medium text-foreground-primary">{children}</span>;
}

export function Ui({ children }: { children: ReactNode }) {
  return <span className="rounded-md bg-background-glass-thick px-1.5 py-0.5 text-[13px] font-medium text-foreground-primary">{children}</span>;
}

export function Path({ parts }: { parts: string[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {parts.map((part, i) => (
        <span key={`${part}-${i}`} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-foreground-inactive">/</span>}
          <Ui>{part}</Ui>
        </span>
      ))}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-border-secondary bg-background-tertiary px-1.5 font-mono text-[11px] text-foreground-primary">{children}</kbd>;
}

export function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-background-glass-thick font-mono text-[11px] text-foreground-primary">{i + 1}</span>
          <span className="min-w-0 flex-1">{item}</span>
        </li>
      ))}
    </ol>
  );
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-2.25 size-1.5 shrink-0 rounded-full bg-foreground-inactive" />
          <span className="min-w-0 flex-1">{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function Terms({ rows }: { rows: { term: ReactNode; body: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2.5">
      {rows.map((row, i) => (
        <div key={i} className="contents">
          <dt className="text-foreground-primary">{row.term}</dt>
          <dd className="min-w-0">{row.body}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border-primary">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-background-glass-thin text-xs text-foreground-tertiary">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-primary">
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((cell, j) => (
                <td key={j} className={cn("px-3 py-2 align-top", j === 0 && "whitespace-nowrap text-foreground-primary")}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const noteStyles = {
  tip: { icon: Lightbulb, className: "border-accent-brand/20 bg-accent-brand/10", iconClass: "text-accent-brand" },
  info: { icon: Info, className: "border-accent-blue/20 bg-accent-blue/10", iconClass: "text-accent-blue" },
  warning: { icon: AlertTriangle, className: "border-accent-warning/20 bg-accent-warning/10", iconClass: "text-accent-warning" },
};

export function Note({ kind = "tip", title, children }: { kind?: keyof typeof noteStyles; title?: string; children: ReactNode }) {
  const style = noteStyles[kind];
  const Icon = style.icon;
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border p-3.5 text-[13px] leading-relaxed", style.className)}>
      <Icon size={16} strokeWidth={2} className={cn("mt-0.5 shrink-0", style.iconClass)} />
      <div className="flex min-w-0 flex-col gap-1">
        {title && <span className="font-medium text-foreground-primary">{title}</span>}
        <div className="text-foreground-secondary">{children}</div>
      </div>
    </div>
  );
}
