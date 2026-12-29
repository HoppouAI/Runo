import { useState } from "react";
import { FileMusic, Headphones, Magnet, Merge, RotateCcw, Scissors, VolumeX } from "lucide-react";
import { studioNoteNames, type StudioRegion, type StudioSungNote } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { IconButton, Knob, LineSlider, whiteFace } from "../controls";
import { player } from "../engine/player";
import { endOf, placeOf } from "../engine/voice-time";
import { formatDb, noteName, scaleLabels, secondsPerBeat, type GridSize } from "../model";
import { useStudio } from "../studio-store";
import { chosenNotes, corrected, editSung, joinNotes, moveSung, splitNote, sungTime, useEditorLook, type EditorLook } from "../sung-edits";
import { makeMidi } from "../sung-midi";
import { correctTiming, resetNotes, timingGrids } from "../sung-time";
import { TypeIn } from "../type-in";

const percent = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number, digits = 0) => `${v > 0 ? "+" : ""}${v.toFixed(digits)}`;

function Amount({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-foreground-secondary">
      <span className="w-12 shrink-0">{label}</span>
      <LineSlider label={label} min={0} max={1} step={0.01} reset={1} value={value} onChange={onChange} format={percent} />
      <TypeIn label={label} value={value} min={0} max={1} onChange={onChange} format={percent} className="w-11 shrink-0 text-right text-foreground-tertiary" />
    </div>
  );
}

export function SungTools({ region, look }: { region: StudioRegion; look: EditorLook }) {
  const change = (patch: Partial<EditorLook>) => useEditorLook.setState(patch);
  const noteIds = useStudio((s) => s.noteIds);
  const bpm = useStudio((s) => s.doc.bpm);
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const [center, setCenter] = useState(1);
  const [steady, setSteady] = useState(0.5);
  const [tight, setTight] = useState(1);
  const spb = secondsPerBeat(bpm);
  const chosen = chosenNotes(region, noteIds, spb);
  const picked = chosen.filter((n) => noteIds.includes(n.id));
  const one = picked.length === 1 ? (picked[0] as StudioSungNote) : null;
  const mean = (read: (n: StudioSungNote) => number, base: number) => (chosen.length > 0 ? chosen.reduce((sum, n) => sum + read(n), 0) / chosen.length : base);
  const each = (fn: (n: StudioSungNote) => StudioSungNote, merge?: string) => editSung(region, noteIds, fn, merge && `${merge}${noteIds.join()}`);
  const split = () => {
    const at = sungTime(region, spb).secondsOf(player.position() - region.start);
    const under = chosen.find((n) => placeOf(n) < at && endOf(n) > at);
    if (under) splitNote(region, under.id, at);
  };
  const reset = () => {
    if (picked.length > 0) return resetNotes(region, noteIds);
    if (region.sung?.some((n) => !n.lane)) useStudio.getState().editRegion(region.id, { sung: null });
  };
  const now = one ? one.pitch + one.shift + region.semitones : 0;
  const cents = Math.round((now - Math.round(now)) * 100);
  const knob = { size: 38, face: whiteFace, color: "var(--color-ink-950)" } as const;
  return (
    <>
      <div className="flex items-center gap-1">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium" aria-live="polite">
          {one ? `${noteName(Math.round(now))} ${cents === 0 ? "" : `${signed(cents)} cents`}` : picked.length > 0 ? `${picked.length} notes` : "All notes"}
        </span>
        <IconButton label="Snap to notes and beats" active={look.snap} onClick={() => change({ snap: !look.snap })}>
          <Magnet size={15} />
        </IconButton>
        <IconButton label="Hear notes while editing" active={look.listen} onClick={() => change({ listen: !look.listen })}>
          <Headphones size={15} />
        </IconButton>
      </div>
      <div className="flex flex-col gap-1.5 rounded-xl bg-background-glass-thin p-2.5">
        <Amount label="Center" value={center} onChange={setCenter} />
        <Amount label="Steady" value={steady} onChange={setSteady} />
        <Button size="xs" variant="primary" onClick={() => each((n) => corrected(n, useStudio.getState().doc, region.semitones, center, steady))}>
          Correct Pitch
        </Button>
        <span className="text-center text-[11px] text-foreground-tertiary">{key === null ? "To the nearest note" : `To ${studioNoteNames[key]} ${scaleLabels[scale]}`}</span>
      </div>
      <div className="flex flex-col gap-1.5 rounded-xl bg-background-glass-thin p-2.5">
        <Amount label="Tighten" value={tight} onChange={setTight} />
        <div className="flex items-center gap-1.5">
          <Select ariaLabel="Timing grid" size="sm" className="h-7 w-20 px-2.5" value={look.grid as string} options={timingGrids.map((g) => ({ value: g as string, label: g }))} onChange={(grid) => change({ grid: grid as GridSize })} />
          <Button size="xs" variant="primary" className="min-w-0 flex-1" onClick={() => correctTiming(region, noteIds, look.grid, tight)}>
            Correct Timing
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[-12, -1, 1, 12].map((by) => (
          <Button key={by} size="xs" variant="standard" className="px-0" title={`Move ${by > 0 ? "up" : "down"} ${Math.abs(by)} semitone${Math.abs(by) > 1 ? "s" : ""}`} onClick={() => moveSung(region, noteIds, by)}>
            {signed(by)}
          </Button>
        ))}
      </div>
      <div className="flex justify-between">
        <Knob {...knob} label="Drift" min={0} max={2} reset={1} value={mean((n) => n.drift, 1)} onChange={(drift) => each((n) => ({ ...n, drift }), "drift")} format={percent} />
        <Knob {...knob} label="Vibrato" min={0} max={2} reset={1} value={mean((n) => n.vibrato, 1)} onChange={(vibrato) => each((n) => ({ ...n, vibrato }), "vibrato")} format={percent} />
        <Knob {...knob} label="Formant" min={-12} max={12} reset={0} step={0.1} value={mean((n) => n.formant, 0)} onChange={(formant) => each((n) => ({ ...n, formant }), "formant")} format={(v) => signed(v, 1)} />
        <Knob {...knob} label="Gain" min={-24} max={12} reset={0} step={0.1} value={mean((n) => n.gain, 0)} onChange={(gain) => each((n) => ({ ...n, gain }), "gain")} format={formatDb} />
      </div>
      <div className="grid grid-cols-5 gap-1">
        <IconButton label="Split at the playhead (or double click a note)" onClick={split}>
          <Scissors size={15} />
        </IconButton>
        <IconButton label="Join the picked notes" disabled={picked.length < 2} onClick={() => joinNotes(region, noteIds)}>
          <Merge size={15} />
        </IconButton>
        <IconButton label="Silence the picked notes" keys="Delete" disabled={picked.length === 0} active={picked.length > 0 && picked.every((n) => n.muted)} onClick={() => each((n) => ({ ...n, muted: !picked.every((p) => p.muted) }))}>
          <VolumeX size={15} />
        </IconButton>
        <IconButton label={picked.length > 0 ? "Turn the picked notes into MIDI" : "Turn the notes into MIDI"} onClick={() => void makeMidi(region.id, noteIds)}>
          <FileMusic size={15} />
        </IconButton>
        <IconButton label={picked.length > 0 ? "Reset the picked notes" : "Reset every note"} disabled={!region.sung} onClick={reset}>
          <RotateCcw size={15} />
        </IconButton>
      </div>
    </>
  );
}
