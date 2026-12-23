import { useRef, type PointerEvent } from "react";
import type { StudioTrack } from "@runo/shared";
import { dbToPos, Knob, Meter, PanKnob, posToDb } from "../controls";
import { player } from "../engine/player";
import { dragPointer } from "../frames";
import { clamp, formatDb } from "../model";
import { useStudio } from "../studio-store";

export function StripControls({ track }: { track: StudioTrack }) {
  const rail = useRef<HTMLDivElement>(null);
  const edit = (patch: Partial<StudioTrack>, key: string) => useStudio.getState().editTrack(track.id, patch, key);
  const pos = dbToPos(track.volume);
  const down = (e: PointerEvent) => {
    const height = rail.current?.clientHeight ?? 1;
    e.preventDefault();
    dragPointer(e, (_dx, dy, event) => {
      const db = posToDb(clamp(pos - dy / height / (event.shiftKey ? 5 : 1), 0, 1));
      edit({ volume: Math.abs(db) < 0.35 ? 0 : db }, "volume");
    });
  };
  return (
    <div className="flex h-full w-36 shrink-0 items-center gap-3 border-l border-border-primary pl-4">
      <div className="flex h-full flex-col items-center gap-2 py-1">
        <span className="text-[11px] text-foreground-tertiary">Volume</span>
        <div className="flex min-h-0 flex-1 gap-1.5">
          <div
            ref={rail}
            role="slider"
            tabIndex={0}
            aria-label="Track volume"
            aria-valuemin={-60}
            aria-valuemax={6}
            aria-valuenow={track.volume}
            aria-valuetext={formatDb(track.volume)}
            onPointerDown={down}
            onDoubleClick={() => edit({ volume: 0 }, "volume")}
            onKeyDown={(e) => {
              if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
              e.preventDefault();
              e.stopPropagation();
              edit({ volume: clamp(track.volume + (e.key === "ArrowUp" ? 0.5 : -0.5), -60, 6) }, "volume");
            }}
            className="relative w-6 cursor-ns-resize touch-none rounded outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60"
          >
            <span className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 rounded-full bg-background-glass-thick" />
            <span className="absolute left-0 h-3 w-6 translate-y-1/2 rounded-[4px] shadow-card" style={{ bottom: `${pos * 100}%`, background: track.color }} />
          </div>
          <Meter vertical read={() => player.strip(track.id)?.level() ?? 0} className="h-full w-1.5" />
        </div>
        <span className="w-14 text-center text-[11px] text-foreground-secondary tabular-nums">{formatDb(track.volume)}</span>
      </div>
      <div className="flex flex-col items-center gap-4">
        <PanKnob label size={40} value={track.pan} onChange={(pan) => edit({ pan }, "pan")} />
        <Knob label="Reverb" size={40} value={track.reverb} min={0} max={1} reset={0} onChange={(reverb) => edit({ reverb }, "reverb")} format={(v) => `${Math.round(v * 100)}%`} />
      </div>
    </div>
  );
}
