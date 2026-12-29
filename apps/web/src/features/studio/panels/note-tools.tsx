import { Headphones, MousePointer2, Pencil, Volume2 } from "lucide-react";
import { studioNoteNames, type StudioNote, type StudioRegion, type StudioScale } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { IconButton, Knob } from "../controls";
import { transposed } from "../edits";
import { clamp, gridBeats, gridSizes, scaleLabels, snapTo, type GridSize } from "../model";
import { useStudio } from "../studio-store";
import { LabeledSwitch } from "../transport";

export type NoteTool = "select" | "draw" | "velocity";
export type RollView = { tool: NoteTool; grid: GridSize; listen: boolean; fold: boolean; scaleOnly: boolean };

const quantizeGrids = gridSizes.filter((g) => g !== "smart" && g !== "bar");

export function NoteTools({ region, view, change }: { region: StudioRegion; view: RollView; change: (patch: Partial<RollView>) => void }) {
  const noteIds = useStudio((s) => s.noteIds);
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const picked = new Set(noteIds);
  const chosen = (n: StudioNote) => picked.size === 0 || picked.has(n.id);
  const { editRegion, edit } = useStudio.getState();
  const each = (fn: (n: StudioNote, i: number, all: StudioNote[]) => StudioNote, merge?: string) => editRegion(region.id, (r) => ({ ...r, notes: r.notes.map((n, i, all) => (chosen(n) ? fn(n, i, all) : n)) }), merge);
  const affected = region.notes.filter(chosen);
  const velocity = affected.length > 0 ? affected.reduce((sum, n) => sum + n.velocity, 0) / affected.length : 0.8;
  const grid = gridBeats(view.grid, 4, 40);
  const legato = () =>
    each((n, _i, all) => {
      const next = Math.min(...all.filter((o) => o.start > n.start + 0.01).map((o) => o.start));
      return Number.isFinite(next) ? { ...n, length: Math.max(0.05, next - n.start) } : n;
    });
  const tools = [
    ["select", "Select", MousePointer2],
    ["draw", "Draw", Pencil],
    ["velocity", "Velocity", Volume2],
  ] as const;
  return (
    <div className="flex w-56 shrink-0 flex-col gap-2.5 overflow-y-auto max-md:w-full max-md:overflow-visible">
      <div className="flex items-center gap-1">
        {tools.map(([tool, label, Icon]) => (
          <IconButton key={tool} label={label} active={view.tool === tool} onClick={() => change({ tool })}>
            <Icon size={16} />
          </IconButton>
        ))}
        <span className="flex-1" />
        <IconButton label="Hear notes while editing" active={view.listen} onClick={() => change({ listen: !view.listen })}>
          <Headphones size={16} />
        </IconButton>
      </div>
      <div className="flex items-center gap-2">
        <Select ariaLabel="Note grid" size="sm" className="h-8 w-22 px-3" value={view.grid as string} options={quantizeGrids.map((g) => ({ value: g as string, label: g }))} onChange={(g) => change({ grid: g as GridSize })} />
        <Button size="xs" variant="standard" className="flex-1" onClick={() => each((n) => ({ ...n, start: Math.max(0, snapTo(n.start, grid)) }))}>
          Quantize
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <Knob label="Velocity" size={36} min={0.05} max={1} value={velocity} onChange={(v) => each((n) => ({ ...n, velocity: clamp(n.velocity + v - velocity, 0.05, 1) }), "velocity")} format={(v) => String(Math.round(v * 127))} />
        <div className="grid flex-1 grid-cols-2 gap-1">
          <Button size="xs" variant="standard" className="px-1" onClick={() => each((n) => ({ ...n, velocity: clamp(n.velocity + (Math.random() - 0.5) * 0.3, 0.1, 1) }))}>
            Randomize
          </Button>
          <Button size="xs" variant="standard" className="px-1" onClick={() => each((n) => ({ ...n, start: Math.max(0, n.start + (Math.random() - 0.5) * 0.05), velocity: clamp(n.velocity + (Math.random() - 0.5) * 0.12, 0.1, 1) }))}>
            Humanize
          </Button>
          <Button size="xs" variant="standard" className="col-span-2" onClick={legato}>
            Join up (legato)
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[-12, -1, 1, 12].map((by) => (
          <Button key={by} size="xs" variant="standard" className="px-0" title={`Move ${by > 0 ? "up" : "down"} ${Math.abs(by)} semitone${Math.abs(by) > 1 ? "s" : ""}`} onClick={() => editRegion(region.id, (r) => transposed(r, by, picked.size > 0 ? picked : undefined))}>
            {by > 0 ? `+${by}` : by}
          </Button>
        ))}
      </div>
      <LabeledSwitch label="Only show rows in use" checked={view.fold} onChange={(fold) => change({ fold, scaleOnly: false })} />
      <LabeledSwitch label="Only show the scale" checked={view.scaleOnly} onChange={(scaleOnly) => change({ scaleOnly, fold: false })} />
      {view.scaleOnly && (
        <div className="grid grid-cols-[4.5rem_1fr] gap-1.5">
          <Select ariaLabel="Key" size="sm" className="h-8 px-3" value={String(key ?? 0)} options={studioNoteNames.map((n, i) => ({ value: String(i), label: n }))} onChange={(k) => edit((doc) => ({ ...doc, key: Number(k) }))} />
          <Select ariaLabel="Scale" size="sm" className="h-8 min-w-0 px-3" value={scale as string} options={(Object.keys(scaleLabels) as StudioScale[]).map((s) => ({ value: s as string, label: scaleLabels[s] }))} onChange={(s) => edit((doc) => ({ ...doc, scale: s as StudioScale }))} />
        </div>
      )}
    </div>
  );
}
