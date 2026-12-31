import { useState } from "react";
import { studioColors } from "@runo/shared";
import { ColorWheel } from "@/components/ui/color-wheel";
import { cn } from "@/lib/cn";

export const colorNames = ["Purple", "Blue", "Teal", "Green", "Yellow", "Orange", "Red"];
const ring = "size-6 shrink-0 rounded-full ring-offset-2 ring-offset-(--picker) outline-none focus-visible:ring-2 focus-visible:ring-border-focus";
const rainbow = "conic-gradient(from 90deg, #ec4b36, #e9a93b, #63b84a, #2fb8c4, #4a9be6, #a56bf0, #ec4b36)";
const unnamed = "#a39f9f";

export function ColorPicker({ value, onChange, none, className }: { value: string; onChange: (color: string, dragging?: boolean) => void; none?: boolean; className?: string }) {
  const custom = value !== "" && !studioColors.some((c) => c === value.toLowerCase());
  const [open, setOpen] = useState(custom);
  return (
    <div className={cn("flex w-56 flex-col [--picker:var(--color-background-tertiary)]", className)}>
      <div className="flex items-center justify-between" role="group" aria-label="Color">
        {none && <button type="button" aria-label="No color" title="No color" aria-pressed={value === ""} onClick={() => onChange("")} className={cn(ring, "bg-foreground-tertiary", value === "" && "ring-2 ring-foreground-primary")} />}
        {studioColors.map((color, i) => (
          <button key={color} type="button" aria-label={colorNames[i]} title={colorNames[i]} aria-pressed={color === value.toLowerCase()} onClick={() => onChange(color)} className={cn(ring, color === value.toLowerCase() && "ring-2 ring-foreground-primary")} style={{ background: color }} />
        ))}
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn("mt-3 flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors", open ? "bg-background-glass-thick" : "bg-background-glass-thin hover:bg-background-glass-thick")}>
        <span className="flex size-5 items-center justify-center rounded-full" style={{ background: rainbow }}>
          <span className="size-3 rounded-full border-2 border-(--picker)" style={{ background: custom ? value : "var(--picker)" }} />
        </span>
        Custom
        {custom && <span className="ml-auto font-mono text-xs text-foreground-tertiary uppercase">{value}</span>}
      </button>
      <div className={cn("grid grid-cols-1 transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr] opacity-0")}>
        <div className="min-h-0 overflow-clip [overflow-clip-margin:6px]">
          <div className="pt-4">{open && <ColorWheel value={value || unnamed} onChange={(color) => onChange(color, true)} />}</div>
        </div>
      </div>
    </div>
  );
}
