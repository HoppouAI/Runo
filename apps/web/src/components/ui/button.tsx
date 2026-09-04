import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "standard" | "secondary" | "tertiary" | "ghost" | "aura" | "danger" | "inherit";
export type ButtonSize = "xs" | "sm" | "md" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg";
export type ButtonShape = "pill" | "rounded";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
};

const variants: Record<ButtonVariant, string> = {
  primary: "bg-background-button-primary text-foreground-button-primary hover:bg-dumbo-800 active:bg-dumbo-750",
  standard: "bg-background-tertiary text-foreground-primary hover:bg-dumbo-200 active:bg-dumbo-250",
  secondary: "bg-transparent text-foreground-primary glass-border hover:bg-background-glass-thin active:bg-background-glass-thick",
  tertiary: "bg-transparent text-foreground-primary hover:bg-background-glass-thin active:bg-background-glass-thick",
  ghost: "bg-transparent text-foreground-tertiary hover:text-foreground-primary",
  inherit: "bg-transparent text-inherit hover:bg-background-glass-thin",
  aura: "aura font-medium hover:brightness-110 active:brightness-95",
  danger: "bg-accent-error/15 text-accent-error hover:bg-accent-error/25",
};

const sizes: Record<ButtonSize, string> = {
  xs: "h-8 px-3 text-xs gap-1.5",
  sm: "h-9 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-[15px] gap-2",
  lg: "h-12 px-4 text-[17px] gap-2",
  icon: "h-10 w-10 text-sm",
  "icon-xs": "h-8 w-8 text-xs",
  "icon-sm": "h-9 w-9 text-xs",
  "icon-lg": "h-12 w-12 text-base",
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
