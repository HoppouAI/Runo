import { cn } from "@/lib/cn";

type Props = {
  text: string;
  disabled?: boolean;
  speed?: number;
  color?: string;
  shineColor?: string;
  className?: string;
};

export function ShinyText({ text, disabled, speed = 2, color = "var(--color-foreground-secondary)", shineColor = "#ffffff", className }: Props) {
  return (
    <span
      className={cn("inline-block max-w-full truncate bg-clip-text text-transparent", !disabled && "animate-shine", className)}
      style={{ backgroundImage: `linear-gradient(120deg, ${color} 40%, ${shineColor} 50%, ${color} 60%)`, backgroundSize: "200% auto", animationDuration: `${speed}s` }}
    >
      {text}
    </span>
  );
}
