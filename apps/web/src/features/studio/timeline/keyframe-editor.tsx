import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import type { StudioPoint } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { IconButton } from "../controls";
import { player } from "../engine/player";
import type { Lane } from "../keyframes";
import { clamp, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";

function Box({ label, text, unit, onCommit }: { label: string; text: string; unit?: string; onCommit: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() !== text) onCommit(draft.trim());
    setDraft(null);
  };
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-foreground-tertiary">
      {label}
      <span className="flex h-8 items-center gap-1 rounded-lg bg-background-glass-thin px-2 focus-within:ring-2 focus-within:ring-border-focus/40">
        <input
          aria-label={label}
          value={draft ?? text}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={commit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") commit();
          }}
          className="w-full min-w-0 bg-transparent text-sm text-foreground-primary tabular-nums outline-none"
        />
        {unit && <span className="shrink-0">{unit}</span>}
      </span>
    </label>
  );
}

const tidy = (n: number, places = 3) => String(Number(n.toFixed(places)));

function readNumber(text: string) {
  const match = /^([+-]?[\d.]+)\s*(k?)/i.exec(text.replace(",", "."));
  const n = match ? Number(match[1]) * (match[2] ? 1000 : 1) : NaN;
  return Number.isFinite(n) ? n : null;
}

function readTime(text: string) {
  const parts = text.split(":").map(Number);
  return parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0) ? null : parts.reduce((sum, n) => sum * 60 + n, 0);
}

type Props = { points: StudioPoint[]; id: string; lane: Lane; anchor: () => Element | null; onSave: (points: StudioPoint[]) => void; onPick: (id: string) => void; onClose: () => void };

export function KeyframeEditor({ points, id, lane, anchor, onSave, onPick, onClose }: Props) {
  const beats = useStudio((s) => s.doc.beatsPerBar);
  const spb = secondsPerBeat(useStudio((s) => s.doc.bpm));
  const index = points.findIndex((p) => p.id === id);
  const point = points[index];
  if (!point) return null;
  const change = (patch: Partial<StudioPoint>) => onSave(points.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const move = (beat: number) => change({ beat: Math.max(0, beat) });
  const go = (by: number) => {
    const next = points[index + by];
    if (!next) return;
    onPick(next.id);
    if (!player.playing) player.seek(next.beat);
  };
  const bar = Math.floor(point.beat / beats + 1e-6);
  const inBar = point.beat - bar * beats;
  const seconds = point.beat * spb;
  return (
    <Popover.Root open onOpenChange={(open) => !open && onClose()}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="top" sideOffset={12} collisionPadding={12} className="z-50 outline-none">
          <Popover.Popup aria-label="Keyframe" className="popup flex w-72 flex-col gap-3 p-3" onContextMenu={(e) => e.preventDefault()}>
            <div className="flex items-center gap-1">
              <span className="flex-1 pl-1 text-sm font-semibold">Keyframe {index + 1} of {points.length}</span>
              <IconButton label="Previous keyframe" disabled={index === 0} onClick={() => go(-1)}>
                <ChevronLeft size={16} />
              </IconButton>
              <IconButton label="Next keyframe" disabled={index === points.length - 1} onClick={() => go(1)}>
                <ChevronRight size={16} />
              </IconButton>
              <IconButton
                label="Remove this keyframe"
                onClick={() => {
                  onSave(points.filter((p) => p.id !== id));
                  onClose();
                }}
              >
                <Trash2 size={15} />
              </IconButton>
            </div>
            <div className="flex items-end gap-2">
              {lane.options ? (
                <Select ariaLabel="Value" size="sm" className="h-8 flex-1 rounded-lg px-3" value={String(Math.round(point.value))} options={lane.options.map((label, i) => ({ value: String(i), label }))} onChange={(v) => change({ value: Number(v) })} />
              ) : (
                <Box
                  key={`v${id}`}
                  label={lane.shown === 100 ? "Value, minus is left" : "Value"}
                  unit={lane.unit}
                  text={tidy(point.value * lane.shown)}
                  onCommit={(text) => {
                    const n = readNumber(text);
                    if (n !== null) change({ value: clamp(n / lane.shown, lane.min, lane.max) });
                  }}
                />
              )}
              {!lane.stepped && <Select ariaLabel="After this keyframe" size="sm" className="h-8 flex-1 rounded-lg px-3" value={point.hold ? "hold" : "glide"} options={[{ value: "glide", label: "Glide to next" }, { value: "hold", label: "Hold, then jump" }]} onChange={(v) => change({ hold: v === "hold" })} />}
            </div>
            <div className="flex gap-2">
              <Box key={`r${id}`} label="Bar" text={String(bar + 1)} onCommit={(text) => {
                const n = readNumber(text);
                if (n !== null) move((Math.round(n) - 1) * beats + inBar);
              }} />
              <Box key={`b${id}`} label="Beat" text={tidy(inBar + 1)} onCommit={(text) => {
                const n = readNumber(text);
                if (n !== null) move(bar * beats + n - 1);
              }} />
              <Box key={`t${id}`} label="Time" text={`${Math.floor(seconds / 60 + 1e-9)}:${(seconds % 60).toFixed(3).padStart(6, "0")}`} onCommit={(text) => {
                const n = readTime(text);
                if (n !== null) move(n / spb);
              }} />
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
