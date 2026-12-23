import { useRef, type PointerEvent } from "react";
import type { StudioTrack } from "@runo/shared";
import { dbToPos, Knob, Meter, posToDb, whiteFace } from "../controls";
import { player } from "../engine/player";
import { dragPointer } from "../frames";
import { clamp, formatDb } from "../model";
import { useStudio } from "../studio-store";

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
      const db = posToDb(clamp(pos - dy / height / (event.shiftKey ? 5 : 1), 0, 1));
      edit({ volume: Math.abs(db) < 0.35 ? 0 : db }, "volume");
    });
  };
  return (
    <div className="flex h-full w-40 shrink-0 flex-col items-center justify-between py-6">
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
        <span className="text-xs text-foreground-secondary tabular-nums">{Math.abs(track.volume) < 0.05 ? "Volume" : formatDb(track.volume)}</span>
      </div>
      <div className="mt-5 flex">
        <div className="flex flex-col items-center gap-1">
          <Knob label="Pan" hideLabel size={36} face={whiteFace} value={track.pan} min={-1} max={1} center={0} reset={0} onChange={(v) => edit({ pan: Math.abs(v) < 0.03 ? 0 : Math.round(v * 100) / 100 }, "pan")} format={(v) => (v === 0 ? "Center" : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? "left" : "right"}`)} />
          <span className="text-xs text-foreground-secondary">Pan</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <Knob label="Reverb" hideLabel size={36} face={whiteFace} value={track.reverb} min={0} max={1} reset={0} onChange={(reverb) => edit({ reverb }, "reverb")} format={(v) => `${Math.round(v * 100)}%`} />
          <span className="text-xs text-foreground-secondary">Reverb</span>
        </div>
      </div>
    </div>
  );
}
