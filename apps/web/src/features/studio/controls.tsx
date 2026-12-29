import { useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { dragPointer, useFrame } from "./frames";
import { clamp, dbToPos, formatDb, knobScale, posToDb } from "./model";

export const roundDb = (pos: number) => Math.round(posToDb(pos) * 10) / 10;

type Scale = { min: number; max: number; log?: boolean };

function arc(from: number, to: number, radius: number) {
  const point = (pos: number) => {
    const angle = ((pos * 270 + 135) * Math.PI) / 180;
    return `${20 + radius * Math.cos(angle)} ${20 + radius * Math.sin(angle)}`;
  };
  const [a, b] = from < to ? [from, to] : [to, from];
  return `M ${point(a)} A ${radius} ${radius} 0 ${(b - a) * 270 > 180 ? 1 : 0} 1 ${point(b)}`;
}

type KnobProps = Scale & {
  label: string;
  value: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
  reset?: number;
  step?: number;
  size?: number;
  color?: string;
  center?: number;
  hideLabel?: boolean;
  disabled?: boolean;
  className?: string;
  face?: (pos: number) => ReactNode;
  corner?: ReactNode;
};

export function whiteFace(pos: number) {
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      {Array.from({ length: 11 }, (_, i) => (
        <line key={i} x1={20} y1={1} x2={20} y2={3.2} stroke="var(--color-ink-400)" strokeWidth={1.2} transform={`rotate(${i * 27 - 135} 20 20)`} />
      ))}
      <circle cx={20} cy={20} r={14.5} fill="var(--color-ink-950)" />
      <line x1={20} y1={8.5} x2={20} y2={16.5} stroke="var(--color-ink-50)" strokeWidth={2.4} strokeLinecap="round" transform={`rotate(${pos * 270 - 135} 20 20)`} />
    </svg>
  );
}

export function Knob({ label, value, onChange, format, reset, step, size = 44, color = "var(--color-accent-brand)", center, hideLabel, disabled, className, face, corner, ...scale }: KnobProps) {
  const { toPos, fromPos } = knobScale(scale);
  const pos = clamp(toPos(value), 0, 1);
  const set = (next: number) => {
    const raw = fromPos(clamp(next, 0, 1));
    onChange(step ? clamp(Math.round(raw / step) * step, scale.min, scale.max) : raw);
  };
  const down = (e: PointerEvent) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).focus();
    let last = 0;
    let at = pos;
    dragPointer(e, (dx, dy, event) => {
      const travel = dx * 0.4 - dy;
      at = clamp(at + (travel - last) / (event.shiftKey ? 900 : 170), 0, 1);
      last = travel;
      set(at);
    });
  };
  const key = (e: KeyboardEvent) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    if (step) onChange(clamp(value + by * step, scale.min, scale.max));
    else set(pos + by * (e.shiftKey ? 0.002 : 0.02));
  };
  const zero = center === undefined ? 0 : toPos(center);
  return (
    <div className={cn("flex w-16 flex-col items-center gap-1 select-none", disabled && "opacity-40", className)}>
      {!hideLabel && <span className="max-w-full truncate text-[11px] text-foreground-tertiary">{label}</span>}
      <div className="relative">
        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={scale.min}
          aria-valuemax={scale.max}
          aria-valuenow={value}
          aria-valuetext={format(value)}
          title={`${label}: ${format(value)}`}
          onPointerDown={down}
          onKeyDown={key}
          onDoubleClick={() => !disabled && reset !== undefined && onChange(reset)}
          className="cursor-ns-resize touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60"
          style={{ width: size, height: size }}
        >
          {face?.(pos) ?? (
            <svg viewBox="0 0 40 40" className="size-full">
              <path d={arc(0, 1, 17)} fill="none" stroke="var(--color-background-glass-thick)" strokeWidth={3} strokeLinecap="round" />
              {Math.abs(pos - zero) > 0.004 && <path d={arc(zero, pos, 17)} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" />}
              <circle cx={20} cy={20} r={12.5} fill="var(--color-ink-250)" />
              <line x1={20} y1={11} x2={20} y2={16} stroke="var(--color-foreground-primary)" strokeWidth={2.2} strokeLinecap="round" transform={`rotate(${pos * 270 - 135} 20 20)`} />
            </svg>
          )}
        </div>
        {corner && <span className="absolute -top-1.5 left-full -ml-2">{corner}</span>}
      </div>
      {!hideLabel && <span className="text-[11px] text-foreground-secondary tabular-nums">{format(value)}</span>}
    </div>
  );
}

export function PanKnob({ value, onChange, size = 26, label = false }: { value: number; onChange: (value: number) => void; size?: number; label?: boolean }) {
  return <Knob label="Pan" value={value} min={-1} max={1} center={0} reset={0} size={size} hideLabel={!label} onChange={(v) => onChange(Math.abs(v) < 0.03 ? 0 : Math.round(v * 100) / 100)} format={(v) => (v === 0 ? "Center" : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? "left" : "right"}`)} />;
}

export function Meter({ read, className, vertical }: { read: () => number; className?: string; vertical?: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  useFrame(() => {
    const level = read();
    const next = level > shown.current ? level : shown.current * 0.88;
    if (next < 0.0005 && shown.current === 0) return;
    shown.current = next < 0.0005 ? 0 : next;
    const pos = shown.current === 0 ? 0 : clamp(dbToPos(20 * Math.log10(shown.current)), 0, 1);
    if (!bar.current) return;
    bar.current.style.transform = vertical ? `scaleY(${pos})` : `scaleX(${pos})`;
    bar.current.style.background = shown.current >= 0.99 ? "var(--color-accent-error)" : shown.current > 0.8 ? "var(--color-accent-warning)" : "var(--color-accent-success)";
  });
  return (
    <div className={cn("overflow-hidden rounded-full bg-background-glass-thick", className)}>
      <div ref={bar} className={cn("size-full", vertical ? "origin-bottom" : "origin-left")} style={{ transform: vertical ? "scaleY(0)" : "scaleX(0)" }} />
    </div>
  );
}

type VolumeProps = { value: number; onChange: (value: number) => void; label: string; color?: string; className?: string; meters?: (() => number)[]; bubble?: boolean };

export function VolumeSlider({ value, onChange, label, color = "var(--color-foreground-primary)", className, meters, bubble = true }: VolumeProps) {
  const track = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const pos = dbToPos(value);
  const at= (x: number) => {
    const box = track.current?.getBoundingClientRect();
    return box ? clamp((x - box.left) / box.width, 0, 1) : 0;
  };
  const apply = (p: number) => {
    const db = roundDb(p);
    onChange(Math.abs(db) < 0.35 ? 0 : db);
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const start = Math.abs(at(e.clientX) - pos) < 0.08 ? pos : at(e.clientX);
    if (start !== pos) apply(start);
    const width = track.current?.getBoundingClientRect().width ?? 100;
    setHeld(true);
    dragPointer(e, (dx, _dy, event) => apply(clamp(start + dx / width / (event.shiftKey ? 5 : 1), 0, 1)), () => setHeld(false));
  };
  const key = (e: KeyboardEvent) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    setHeld(true);
    onChange(clamp(value + by * 0.5, -60, 6));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={-60}
      aria-valuemax={6}
      aria-valuenow={value}
      aria-valuetext={formatDb(value)}
      title={`${label}: ${formatDb(value)}`}
      onPointerDown={down}
      onKeyDown={key}
      onDoubleClick={() => onChange(0)}
      onKeyUp={() => setHeld(false)}
      onBlur={() => setHeld(false)}
      data-held={held || undefined}
      className={cn("group/volume relative flex h-5 cursor-ew-resize touch-none items-center rounded outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60", className)}
    >
      <div ref={track} className={cn("relative flex w-full flex-col gap-px", meters ? "h-1.5" : "h-0.5")}>
        {meters ? (
          meters.map((read, i) => <Meter key={i} read={read} className="min-h-0 w-full flex-1" />)
        ) : (
          <div className="size-full rounded-full bg-background-glass-thick">
            <div className="h-full rounded-full bg-ink-500 group-hover/volume:bg-(--volume) group-data-held/volume:bg-(--volume)" style={{ width: `${pos * 100}%`, "--volume": color } as CSSProperties} />
          </div>
        )}
        <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-950 shadow-card transition-[width,height] duration-100 group-hover/volume:size-3.5 group-data-held/volume:size-3.5" style={{ left: `${pos * 100}%` }} />
        {held && bubble && (
          <span aria-hidden="true" className="pointer-events-none absolute bottom-full z-20 mb-2 -translate-x-1/2 rounded bg-ink-300 px-1.5 text-xs leading-5 whitespace-nowrap text-foreground-primary shadow-popover tabular-nums" style={{ left: `${pos * 100}%` }}>
            {formatDb(value)}
          </span>
        )}
      </div>
    </div>
  );
}

type LineProps = { label: string; value: number; min: number; max: number; step: number; reset: number; onChange: (value: number) => void; format: (value: number) => string; className?: string };

export function LineSlider({ label, value, min, max, step, reset, onChange, format, className }: LineProps) {
  const pos = `${((value - min) / (max - min)) * 100}%`;
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={format(value)}
      title={`${label}: ${format(value)}`}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onKeyDown={(e) => e.stopPropagation()}
      onDoubleClick={() => onChange(reset)}
      className={cn(
        "h-4 w-full cursor-pointer appearance-none bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 [&::-moz-range-thumb]:size-2.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-ink-950 [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-ink-950",
        className,
      )}
      style={{ background: `linear-gradient(to right, var(--color-ink-700) ${pos}, var(--color-ink-350) ${pos}) center / 100% 2px no-repeat` }}
    />
  );
}

type IconProps =ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; label: string; keys?: string; children: ReactNode };

export function IconButton({ active, label, keys, children, className, ...rest }: IconProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={keys ? `${label} (${keys})` : label}
      className={cn(
        "inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-foreground-secondary transition-colors outline-none hover:bg-background-glass-thick hover:text-foreground-primary focus-visible:ring-2 focus-visible:ring-border-focus/60 disabled:pointer-events-none disabled:opacity-30",
        active && "bg-accent-brand/20 text-accent-brand hover:bg-accent-brand/30 hover:text-accent-brand",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Stepper({ label, value, onStep, className }: { label: string; value: string; onStep: (by: number) => void; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span className="text-[13px] text-foreground-secondary">{label}</span>
      <div className="flex h-8 items-center rounded-lg bg-background-tertiary">
        <button type="button" aria-label={`${label} down`} onClick={() => onStep(-1)} className="h-full w-8 rounded-l-lg text-foreground-secondary hover:bg-background-glass-thick">
          &minus;
        </button>
        <span className="min-w-12 flex-1 text-center text-xs tabular-nums">{value}</span>
        <button type="button" aria-label={`${label} up`} onClick={() => onStep(1)} className="h-full w-8 rounded-r-lg text-foreground-secondary hover:bg-background-glass-thick">
          +
        </button>
      </div>
    </div>
  );
}
