import { useState } from "react";
import { ChevronLeft, ChevronRight, Keyboard } from "lucide-react";
import { studioNoteNames, type StudioTrack } from "@runo/shared";
import { say } from "../actions";
import { IconButton, Stepper } from "../controls";
import { instrumentById, instruments } from "../engine/instruments";
import { player } from "../engine/player";
import { scaleNotes } from "../model";
import { useStudio } from "../studio-store";
import { Browser } from "./effects-panel";
import { PianoKeys } from "./piano-keys";
import { useBox } from "./audio-editor";

const numerals = ["I", "II", "III", "IV", "V", "VI", "VII"];

function ChordPads({ track, octave }: { track: StudioTrack; octave: number }) {
  const key = useStudio((s) => s.doc.key) ?? 0;
  const scale = useStudio((s) => s.doc.scale);
  const minor = scale.startsWith("minor");
  const steps = [...scaleNotes(0, minor ? "minor" : "major")].sort((a, b) => a - b);
  const degree = (n: number) => (steps[n % 7] ?? 0) + 12 * Math.floor(n / 7);
  const down = (n: number) => {
    const root = (octave + 1) * 12 + key;
    const pitches = [root + degree(n) - 12, root + degree(n), root + degree(n + 2), root + degree(n + 4)];
    for (const p of pitches) void player.noteOn(track.id, p, 0.65).catch(say);
    window.addEventListener("pointerup", () => pitches.forEach((p) => player.noteOff(track.id, p)), { once: true });
  };
  return (
    <div className="flex w-48 shrink-0 flex-col gap-2">
      <span className="text-[11px] text-foreground-tertiary">
        Chords in {studioNoteNames[key]} {minor ? "minor" : "major"}
      </span>
      <div className="grid flex-1 grid-cols-2 gap-1.5">
        {numerals.map((numeral, n) => {
          const third = degree(n + 2) - degree(n);
          const fifth = degree(n + 4) - degree(n);
          const quality = fifth === 6 ? "dim" : third === 3 ? "m" : "";
          return (
            <button key={numeral} type="button" onPointerDown={() => down(n)} className="flex touch-none items-center justify-between rounded-lg bg-background-tertiary px-3 text-sm font-semibold active:bg-foreground-primary active:text-ink-50">
              {studioNoteNames[(key + degree(n)) % 12]}
              {quality}
              <span className="text-[10px] font-normal text-foreground-tertiary">{third === 3 ? numeral.toLowerCase() : numeral}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function InstrumentPanel({ track }: { track: StudioTrack }) {
  const [browse, setBrowse] = useState(false);
  const { typing, octave, set } = useStudio();
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const [ref, box] = useBox();
  const current = instrumentById(track.instrument);
  const at = instruments.indexOf(current);
  const octaves = Math.max(2, Math.min(5, Math.round(box.width / 330)));
  const choose = (id: string) => {
    const next = instrumentById(id);
    useStudio.getState().editTrack(track.id, (t) => ({ ...t, instrument: id, name: t.name === current.name || t.name === "Instrument" ? next.name : t.name }));
    void player.tap(track.id, (octave + 1) * 12, 0.75, 0.5).catch(say);
  };
  const step = (by: number) => choose((instruments[(at + by + instruments.length) % instruments.length] ?? current).id);
  return (
    <div className="flex h-full min-w-0 gap-5 p-4">
      <div className="flex w-52 shrink-0 flex-col gap-3">
        <span className="text-[11px] text-foreground-tertiary">{current.category}</span>
        <div className="flex items-stretch gap-1">
          <button type="button" aria-label="Previous instrument" onClick={() => step(-1)} className="flex w-8 items-center justify-center rounded-lg bg-background-glass-thin hover:bg-background-glass-thick">
            <ChevronLeft size={16} />
          </button>
          <button type="button" onClick={() => setBrowse(true)} className="min-h-14 min-w-0 flex-1 rounded-lg px-2 text-sm leading-tight font-bold text-ink-50" style={{ background: track.color }}>
            {current.name}
          </button>
          <button type="button" aria-label="Next instrument" onClick={() => step(1)} className="flex w-8 items-center justify-center rounded-lg bg-background-glass-thin hover:bg-background-glass-thick">
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex items-end gap-2">
          <Stepper label="Octave" className="flex-1" value={String(octave)} onStep={(by) => set({ octave: Math.min(7, Math.max(0, octave + by)) })} />
          <IconButton label="Play with the computer keyboard" keys="Ctrl+K" active={typing} onClick={() => set({ typing: !typing })}>
            <Keyboard size={17} />
          </IconButton>
        </div>
        <p className="text-xs leading-relaxed text-foreground-tertiary">{typing ? "The letter keys play notes. Z and X change the octave." : "Press record to capture what you play, or double click the timeline to draw notes."}</p>
      </div>
      <div ref={ref} className="min-w-0 flex-1">
        <PianoKeys trackId={track.id} from={(octave + 1) * 12 - (octaves > 3 ? 12 : 0)} count={octaves * 12 + 1} typing={typing ? (octave + 1) * 12 : null} scale={key === null ? null : scaleNotes(key, scale)} color={track.color} />
      </div>
      <ChordPads track={track} octave={octave} />
      <Browser open={browse} onClose={() => setBrowse(false)} title="Instruments" current={current.id} groups={[...new Set(instruments.map((i) => i.category))]} items={instruments.map((i) => ({ key: i.id, name: i.name, blurb: i.category, group: i.category, pick: () => choose(i.id) }))} />
    </div>
  );
}
