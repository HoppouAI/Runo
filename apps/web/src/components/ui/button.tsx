import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "ghost" | "aura" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";
export type ButtonShape = "pill" | "rounded";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
};

const variants: Record<ButtonVariant, string> = {
  primary: "bg-background-button-primary text-foreground-button-primary hover:bg-dumbo-800 active:bg-dumbo-750",
  secondary: "bg-background-glass-thin text-foreground-primary hover:bg-background-glass-thick active:bg-background-glass-dense",
  tertiary: "bg-transparent text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary",
  ghost: "bg-transparent text-foreground-tertiary hover:text-foreground-primary",
  aura: "aura font-medium hover:brightness-110 active:brightness-95",
  danger: "bg-accent-error/15 text-accent-error hover:bg-accent-error/25",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-6 text-base gap-2",
  icon: "h-10 w-10 text-sm",
  "icon-sm": "h-8 w-8 text-xs",
};

const shapes: Record<ButtonShape, string> = {
  pill: "rounded-full",
  rounded: "rounded-xl",
};

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", shape: ButtonShape = "pill", className?: string) {
  return cn(
    "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-medium transition-[background-color,color,filter,opacity] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 disabled:pointer-events-none disabled:opacity-40",
    variants[variant],
    sizes[size],
    shapes[shape],
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { className, variant = "secondary", size = "md", shape = "pill", type = "button", ...rest },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, shape, className)} {...rest} />;
});
