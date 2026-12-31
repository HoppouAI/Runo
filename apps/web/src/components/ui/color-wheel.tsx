import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Slider as BaseSlider } from "@base-ui/react/slider";
import { cn } from "@/lib/cn";
import { hexToHsv, hsvToHex, parseHex, type Hsv } from "@/lib/color";

const wheel = "radial-gradient(closest-side, #fff, #fff0), conic-gradient(from 90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";
const clamp = (x: number) => Math.max(0, Math.min(1, x));

export function ColorWheel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const [text, setText] = useState<string | null>(null);
  const waiting = useRef<{ frame: number; hex: string } | null>(null);
  const latest = useRef(onChange);
  latest.current = onChange;
  const hex = hsvToHex(hsv);

  useEffect(() => {
    if (!waiting.current) setHsv((now) => (hsvToHex(now) === value.toLowerCase() ? now : hexToHsv(value)));
  }, [value]);

  const flush = () => {
    const due = waiting.current;
    if (!due) return;
    cancelAnimationFrame(due.frame);
    waiting.current = null;
    latest.current(due.hex);
  };
  useEffect(() => flush, []);

  const pick = (next: Hsv) => {
    setHsv(next);
    setText(null);
    if (waiting.current) waiting.current.hex = hsvToHex(next);
    else waiting.current = { frame: requestAnimationFrame(flush), hex: hsvToHex(next) };
  };
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / (box.width / 2) - 1;
    const y = (e.clientY - box.top) / (box.height / 2) - 1;
    pick({ h: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, s: clamp(Math.hypot(x, y)), v: hsv.v || 1 });
  };
  const keys = (e: KeyboardEvent) => {
    const by = e.shiftKey ? 5 : 1;
    const turn = { ArrowRight: by * 2, ArrowLeft: -by * 2 }[e.key];
    const out = { ArrowUp: by * 0.02, ArrowDown: -by * 0.02 }[e.key];
    if (turn === undefined && out === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    pick({ ...hsv, h: (hsv.h + (turn ?? 0) + 360) % 360, s: clamp(hsv.s + (out ?? 0)) });
  };
  const type = (next: string) => {
    const digits = next.replace(/[^0-9a-f]/gi, "").slice(0, 6);
    setText(digits);
    const found = digits.length === 6 ? parseHex(digits) : null;
    if (!found) return;
    setHsv(hexToHsv(found));
    latest.current(found);
  };
  const finish = () => {
    const found = text === null ? null : parseHex(text);
    if (found && found !== hex) {
      setHsv(hexToHsv(found));
      latest.current(found);
    }
    setText(null);
  };

  const angle = (hsv.h * Math.PI) / 180;
  const full = hsvToHex({ ...hsv, v: 1 });
  return (
    <div className="flex flex-col items-center gap-3">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Color wheel, left and right change the color, up and down change how strong it is"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        aria-valuetext={hex}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && point(e)}
        onKeyDown={keys}
        className="relative size-44 shrink-0 cursor-crosshair touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-3 focus-visible:ring-offset-background-tertiary"
        style={{ background: wheel }}
      >
        <span
          className="pointer-events-none absolute size-5 -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_#0000008c,0_2px_6px_#00000080]"
          style={{ left: `${50 + Math.cos(angle) * hsv.s * 50}%`, top: `${50 + Math.sin(angle) * hsv.s * 50}%`, background: hex }}
        />
      </div>
      <BaseSlider.Root value={Math.round(hsv.v * 100)} min={0} max={100} onValueChange={(v) => pick({ ...hsv, v: v / 100 })} className="w-full">
        <BaseSlider.Control className="flex h-5 touch-none items-center px-2 select-none">
          <BaseSlider.Track className="relative h-2.5 w-full">
            <span className="absolute inset-y-0 -inset-x-2 rounded-full" style={{ background: `linear-gradient(to right, #000 8px, ${full} calc(100% - 8px))` }} />
            <BaseSlider.Thumb aria-label="Brightness" className="size-5 rounded-full border-2 border-white shadow-[0_0_0_1px_#0000008c,0_2px_6px_#00000080] outline-none has-focus-visible:ring-2 has-focus-visible:ring-border-focus" style={{ background: hex }} />
          </BaseSlider.Track>
        </BaseSlider.Control>
      </BaseSlider.Root>
      <label className="flex h-9 w-full items-center gap-2 rounded-lg bg-background-glass-thin px-2.5 font-mono text-sm focus-within:bg-background-glass-thick focus-within:ring-2 focus-within:ring-border-focus/40 hover:bg-background-glass-thick">
        <span className="size-4 shrink-0 rounded-full" style={{ background: hex }} />
        <span className="-mr-1.5 text-foreground-tertiary">#</span>
        <input
          aria-label="Hex color code"
          value={text ?? hex.slice(1)}
          spellCheck={false}
          autoComplete="off"
          onFocus={(e) => e.target.select()}
          onChange={(e) => type(e.target.value)}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key !== "Escape") e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          className={cn("min-w-0 flex-1 bg-transparent uppercase outline-none", text !== null && !parseHex(text) && "text-foreground-tertiary")}
        />
        <span className="font-sans text-xs text-foreground-inactive">Hex</span>
      </label>
    </div>
  );
}
