import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("flex min-h-0 flex-col overflow-hidden rounded-xl bg-background-secondary", className)}>{children}</section>;
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="font-display font-bold text-3xl leading-none tracking-tight text-foreground-primary">{children}</h1>;
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <p className="font-display font-bold text-2xl text-foreground-primary">{title}</p>
      {body && <p className="max-w-sm text-sm text-foreground-tertiary">{body}</p>}
      {action}
    </div>
  );
}
