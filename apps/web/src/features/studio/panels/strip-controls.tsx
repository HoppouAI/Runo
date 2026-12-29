import { useRef, type PointerEvent } from "react";
import type { StudioTrack } from "@runo/shared";
import { formatPan, Knob, Meter, roundDb, whiteFace } from "../controls";
import { player } from "../engine/player";
import { dragPointer } from "../frames";
import { clamp, dbToPos, formatDb } from "../model";
import { useStudio } from "../studio-store";
import { TypeIn } from "../type-in";

const percent = (v: number) => `${Math.round(v * 100)}%`;
const box = "bg-background-glass-thin px-1.5 py-0.5 text-xs text-foreground-secondary";
const marks = [6, 0, -6, -12, -20, -30, -60];

function Marks() {
  return (
    <div className="relative h-full w-3">
      {marks.map((db) => (
        <span key={db} className="absolute inset-x-0 h-px bg-ink-350" style={{ bottom: `${dbToPos(db) * 100}%` }} />
      ))}
    </div>
  );
}

export function StripControls({ track }: { track: StudioTrack }) {
  const rail = useRef<HTMLDivElement>(null);
  const edit = (patch: Partial<StudioTrack>, key: string) => useStudio.getState().editTrack(track.id, patch, key);
  const pos = dbToPos(track.volume);
  const down = (e: PointerEvent) => {
    const height = rail.current?.clientHeight ?? 1;
    e.preventDefault();
    dragPointer(e, (_dx, dy, event) => {
      const db = roundDb(clamp(pos - dy / height / (event.shiftKey ? 5 : 1), 0, 1));
      edit({ volume: Math.abs(db) < 0.35 ? 0 : db }, "volume");
    });
  };
  return (
    <div className="flex h-full w-40 shrink-0 flex-col items-center justify-between py-4 max-md:h-72 max-md:w-full">
      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-3">
        <div className="flex min-h-0 flex-1 gap-1 pt-1">
          <Marks />
          <div
            ref={rail}
            role="slider"
            tabIndex={0}
            aria-label="Track volume"
            aria-valuemin={-60}
            aria-valuemax={6}
            aria-valuenow={track.volume}
            aria-valuetext={formatDb(track.volume)}
            title={formatDb(track.volume)}
            onPointerDown={down}
            onDoubleClick={() => edit({ volume: 0 }, "volume")}
            onKeyDown={(e) => {
              if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
              e.preventDefault();
              e.stopPropagation();
              edit({ volume: clamp(track.volume + (e.key === "ArrowUp" ? 0.5 : -0.5), -60, 6) }, "volume");
            }}
            className="relative w-5 cursor-ns-resize touch-none rounded outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60"
          >
            <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-ink-300" />
            <span className="absolute bottom-0 left-1/2 w-0.5 -translate-x-1/2" style={{ height: `${pos * 100}%`, background: track.color }} />
            <span className="absolute left-1/2 size-3 -translate-x-1/2 translate-y-1/2 rounded-full bg-ink-950 shadow-card" style={{ bottom: `${pos * 100}%` }} />
          </div>
          <Marks />
          <Meter vertical read={() => player.strip(track.id)?.level() ?? 0} className="h-full w-1" />
        </div>
        <TypeIn label="Volume" value={track.volume} min={-60} max={6} onChange={(volume) => edit({ volume }, "volume")} format={formatDb} className={box} />
      </div>
      <div className="mt-3 flex">
        <div className="flex w-18 flex-col items-center gap-1">
          <span className="text-[11px] text-foreground-tertiary">Pan</span>
          <Knob label="Pan" hideLabel size={36} face={whiteFace} value={track.pan} min={-1} max={1} center={0} reset={0} onChange={(v) => edit({ pan: Math.abs(v) < 0.03 ? 0 : Math.round(v * 100) / 100 }, "pan")} format={formatPan} />
          <TypeIn label="Pan" value={track.pan} min={-1} max={1} onChange={(pan) => edit({ pan }, "pan")} format={formatPan} className={box} />
        </div>
        <div className="flex w-18 flex-col items-center gap-1">
          <span className="text-[11px] text-foreground-tertiary">Reverb</span>
          <Knob label="Reverb" hideLabel size={36} face={whiteFace} value={track.reverb} min={0} max={1} reset={0} onChange={(reverb) => edit({ reverb }, "reverb")} format={percent} />
          <TypeIn label="Reverb" value={track.reverb} min={0} max={1} onChange={(reverb) => edit({ reverb }, "reverb")} format={percent} className={box} />
        </div>
      </div>
    </div>
  );
}
