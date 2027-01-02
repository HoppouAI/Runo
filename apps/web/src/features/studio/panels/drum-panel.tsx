import { useRef, useState, type PointerEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { studioPatternNames, type StudioPattern, type StudioTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { filled } from "@/lib/color";
import { say } from "../actions";
import { IconButton, Knob } from "../controls";
import { drumKits, drumRows } from "../engine/drums";
import { player } from "../engine/player";
import { stepsPerBeat } from "../engine/schedule";
import { dragPointer, useFrame } from "../frames";
import { MidiInput } from "../midi-menu";
import { newRegion, regionEnd, uid } from "../model";
import { useSelectedRegion, useStudio } from "../studio-store";
import { TypeIn } from "../type-in";

const percent = (v: number) => `${Math.round(v * 100)}%`;

type PatternName = (typeof studioPatternNames)[number];
const blank: StudioPattern = { bars: 1, steps: {} };

export function DrumPanel({ track }: { track: StudioTrack }) {
  const region = useSelectedRegion();
  const [picked, setPicked] = useState<PatternName>("A");
  const followed = useRef<string | undefined>(undefined);
  if (region?.kind === "pattern" && followed.current !== region.id) {
    followed.current = region.id;
    if (region.pattern !== picked) setPicked(region.pattern);
  }
  const [accent, setAccent] = useState(false);
  const beatsPerBar = useStudio((s) => s.doc.beatsPerBar);
  const pattern = track.patterns[picked] ?? blank;
  const count = pattern.bars * beatsPerBar * stepsPerBeat;
  const grid = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const { editTrack } = useStudio.getState();

  const change = (fn: (p: StudioPattern) => StudioPattern, key?: string) => editTrack(track.id, (t) => ({ ...t, patterns: { ...t.patterns, [picked]: fn(t.patterns[picked] ?? blank) } }), key);
  const put = (row: string, step: number, value: number, key: string) =>
    change((p) => {
      const steps = Array.from({ length: Math.max(count, p.steps[row]?.length ?? 0) }, (_, i) => p.steps[row]?.[i] ?? 0);
      steps[step] = value;
      return { ...p, steps: { ...p.steps, [row]: steps } };
    }, key);

  const down = (e: PointerEvent, row: string, index: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const key = `!steps${uid()}`;
    const now = pattern.steps[row]?.[index] ?? 0;
    if (accent && now > 0) {
      dragPointer(e, (_dx, dy) => put(row, index, Math.min(1, Math.max(0.1, now - dy / 120)), key));
      return;
    }
    const value = now > 0 ? 0 : 0.8;
    put(row, index, value, key);
    if (value > 0 && !player.playing) void player.noteOn(track.id, 36 + drumRows.length - 1 - drumRows.findIndex((r) => r.key === row), value).catch(say);
    dragPointer(e, (_dx, _dy, event) => {
      const cell = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
      if (cell?.dataset.row === row && cell.dataset.step) put(row, Number(cell.dataset.step), value, key);
    });
  };

  useFrame(() => {
    if (!marker.current || !grid.current) return;
    const beat = player.position();
    const live = player.playing && track.regions.find((r) => r.pattern === picked && beat >= r.start && beat < regionEnd(r));
    marker.current.style.opacity = live ? "1" : "0";
    if (!live) return;
    const step = Math.floor((((beat - live.start + live.offset) * stepsPerBeat) % count) + 1e-6);
    marker.current.style.left = `${(step / count) * 100}%`;
  });

  const addRegion = () => {
    const length = Math.max(pattern.bars, 4) * beatsPerBar;
    const last = Math.max(0, ...track.regions.map(regionEnd));
    const at = Math.round(player.position() / beatsPerBar) * beatsPerBar;
    const busy = track.regions.some((r) => r.start < at + length && regionEnd(r) > at);
    useStudio.getState().addRegion(track.id, newRegion({ kind: "pattern", name: picked, start: busy ? last : at, length, pattern: picked }));
  };

  return (
    <div className="flex h-full min-w-0 flex-col gap-3 p-4 max-md:overflow-y-auto max-md:p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Select ariaLabel="Drum kit" size="sm" className="h-8 w-36" value={track.instrument} options={drumKits.map((k) => ({ value: k.id, label: k.name }))} onChange={(instrument) => editTrack(track.id, { instrument })} />
        <div className="flex rounded-lg bg-background-glass-thin p-0.5">
          {[1, 2, 4].map((n) => (
            <button key={n} type="button" onClick={() => change((p) => ({ ...p, bars: n }))} className={cn("rounded-md px-2.5 py-1 text-xs font-medium", pattern.bars === n ? "bg-foreground-primary text-ink-50" : "text-foreground-secondary")}>
              {n} bar{n > 1 ? "s" : ""}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={accent} title="Drag a lit step up or down to change how hard it hits" onClick={() => setAccent(!accent)} className={cn("h-8 rounded-lg px-3 text-xs font-medium", accent ? "bg-accent-brand/20 text-accent-brand" : "bg-background-glass-thin text-foreground-secondary")}>
          Hit strength
        </button>
        <div className="flex items-center gap-1 text-xs text-foreground-tertiary">
          Swing
          <Knob hideLabel label="Swing" className="w-auto" size={28} min={0} max={1} reset={0} value={track.swing} color={track.color} onChange={(swing) => editTrack(track.id, { swing }, "swing")} format={percent} />
          <TypeIn label="Swing" min={0} max={1} value={track.swing} onChange={(swing) => editTrack(track.id, { swing }, "swing")} format={percent} />
        </div>
        <MidiInput className="h-8 max-w-52" />
        <span className="flex-1 max-md:hidden" />
        <div className="flex gap-1">
          {studioPatternNames.map((name) => {
            const used = Object.values(track.patterns[name]?.steps ?? {}).some((s) => s.some((v) => v > 0));
            return (
              <button key={name} type="button" onClick={() => setPicked(name)} aria-pressed={name === picked} className={cn("size-8 rounded-lg text-xs font-bold", name !== picked && (used ? "bg-background-glass-dense" : "bg-background-glass-thin text-foreground-tertiary"))} style={name === picked ? filled(track.color) : undefined}>
                {name}
              </button>
            );
          })}
        </div>
        <IconButton label="Clear this pattern" onClick={() => change((p) => ({ ...p, steps: {} }))}>
          <Trash2 size={15} />
        </IconButton>
        <Button size="xs" variant="primary" onClick={addRegion}>
          <Plus size={14} /> Add {picked}
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 gap-2 max-md:min-h-72">
        <div className="flex w-24 max-md:w-18 shrink-0 flex-col gap-1 pt-4">
          {drumRows.map((row, i) => (
            <button key={row.key} type="button" onPointerDown={() => void player.noteOn(track.id, 36 + drumRows.length - 1 - i, 0.9).catch(say)} className="flex min-h-0 flex-1 items-center rounded-md bg-background-tertiary px-2.5 text-xs font-medium hover:bg-background-quaternary active:bg-foreground-primary active:text-ink-50">
              {row.label}
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-x-auto">
          <div ref={grid} className="relative flex min-h-0 flex-1 flex-col gap-1 pt-4" style={{ minWidth: count * 26 }}>
            <div className="absolute inset-x-0 top-0 flex h-4 text-[10px] text-foreground-tertiary">
              {Array.from({ length: count / stepsPerBeat }, (_, b) => (
                <span key={b} className="flex-1 pl-0.5 font-mono">
                  {Math.floor(b / beatsPerBar) + 1}.{(b % beatsPerBar) + 1}
                </span>
              ))}
            </div>
            <div ref={marker} className="pointer-events-none absolute top-4 bottom-0 z-1 rounded-md bg-foreground-primary/20 opacity-0" style={{ width: `${100 / count}%` }} />
            {drumRows.map((row) => (
              <div key={row.key} className="flex min-h-0 flex-1 touch-none">
                {Array.from({ length: count }, (_, i) => {
                  const value = pattern.steps[row.key]?.[i] ?? 0;
                  return (
                    <span key={i} className="min-w-0 flex-1 px-[2px]">
                      <button
                        type="button"
                        aria-label={`${row.label} step ${i + 1}`}
                        aria-pressed={value > 0}
                        data-row={row.key}
                        data-step={i}
                        onPointerDown={(e) => down(e, row.key, i)}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.stopPropagation();
                          e.preventDefault();
                          put(row.key, i, value > 0 ? 0 : 0.8, "");
                        }}
                        className={cn("relative block size-full overflow-hidden rounded-[5px]", Math.floor(i / stepsPerBeat) % 2 ? "bg-background-glass-thin" : "bg-background-glass-thick")}
                      >
                        {value > 0 && <span className="pointer-events-none absolute inset-x-0 bottom-0 rounded-[5px]" style={{ height: accent ? `${value * 100}%` : "100%", background: track.color, opacity: accent ? 1 : 0.45 + value * 0.55 }} />}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
