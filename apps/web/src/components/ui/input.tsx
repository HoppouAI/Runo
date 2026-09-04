import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const base =
  "w-full rounded-xl bg-background-glass-thin px-3 text-sm text-foreground-primary placeholder:text-foreground-inactive outline-none transition-colors hover:bg-background-glass-thick focus:bg-background-glass-thick focus-visible:ring-2 focus-visible:ring-border-focus/40 disabled:opacity-40";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(base, "h-10", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(base, "min-h-24 resize-none py-2.5 leading-5", className)} {...rest} />;
});

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="flex items-baseline justify-between">
        <span className="text-sm font-medium text-foreground-primary">{label}</span>
        {hint && <span className="text-xs text-foreground-tertiary">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
