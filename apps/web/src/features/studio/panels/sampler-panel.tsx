import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from "react";
import { FolderOpen, Keyboard, X } from "lucide-react";
import { StudioPad, type StudioTrack } from "@runo/shared";
import { cn } from "@/lib/cn";
import { filled } from "@/lib/color";
import { audioFile, pickFiles, say } from "../actions";
import { IconButton, Knob, Stepper } from "../controls";
import { assetBuffer, bufferPeaks, useAssets } from "../engine/assets";
import { player } from "../engine/player";
import { padPitch } from "../engine/schedule";
import { songAsset, uploadAsset } from "../engine/uploads";
import { dragPointer } from "../frames";
import { MidiInput } from "../midi-menu";
import { clamp, dbToGain, formatDb, tint } from "../model";
import { useStudio } from "../studio-store";
import { drawWave } from "../timeline/region-canvas";
import { songDrag } from "../timeline/timeline";
import { fitCanvas } from "../timeline/view";
import { LabeledSwitch } from "../pop";
import { useBox } from "./audio-editor";
import { PianoKeys, useHeldNotes } from "./piano-keys";

const padKeys = ["4", "5", "6", "7", "R", "T", "Y", "U", "F", "G", "H", "J", "V", "B", "N", "M"];
const padAt = (cell: number) => (3 - Math.floor(cell / 4)) * 4 + (cell % 4);

export function SamplerPanel({ track }: { track: StudioTrack }) {
  const [picked, setPicked] = useState(0);
  const keys = track.samplerMode === "keys";
  const index = keys ? 0 : picked;
  const pad = track.pads[index] ?? StudioPad.parse({});
  const { typing, octave, set } = useStudio();
  const held = useHeldNotes(track.id);
  const { editTrack } = useStudio.getState();
  const edit = (at: number, patch: Partial<StudioPad>, key?: string) =>
    editTrack(track.id, (t) => ({ ...t, pads: Array.from({ length: 16 }, (_, i) => ({ ...(t.pads[i] ?? StudioPad.parse({})), ...(i === at ? patch : {}) })) }), key);

  const fill = async (at: number, files: File[]) => {
    for (const [i, file] of files.filter(audioFile).slice(0, keys ? 1 : 16 - at).entries()) {
      const name = file.name.replace(/\.[^.]+$/, "");
      set({ busy: `Adding ${name}` });
      try {
        const { asset } = await uploadAsset(file, file.name);
        edit(at + i, { assetId: asset.id, name, start: 0, end: 1 });
      } catch (err) {
        say(err);
      }
    }
    set({ busy: "" });
  };
  const drop = async (e: DragEvent, at: number) => {
    e.preventDefault();
    e.stopPropagation();
    setPicked(at);
    const songs = e.dataTransfer.getData(songDrag);
    if (!songs) return fill(at, Array.from(e.dataTransfer.files));
    const song = (JSON.parse(songs) as { id: string; title: string }[])[0];
    if (!song) return;
    set({ busy: `Adding ${song.title}` });
    try {
      const asset = await songAsset(song.id);
      edit(at, { assetId: asset.id, name: song.title, start: 0, end: 1 });
    } catch (err) {
      say(err);
    }
    set({ busy: "" });
  };
  const browse = (at: number) => pickFiles("audio/*", !keys, (files) => void fill(at, files));
  const press = (at: number) => {
    setPicked(at);
    if (!track.pads[at]?.assetId) return;
    void player.noteOn(track.id, padPitch + at, 0.9).catch(say);
    window.addEventListener("pointerup", () => player.noteOff(track.id, padPitch + at), { once: true });
  };
  const over = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="flex h-full min-w-0 gap-5 p-4 max-md:flex-col max-md:overflow-y-auto" data-audio-drop>
      {keys ? (
        <div className="flex min-w-0 flex-1 flex-col gap-3 max-md:h-52 max-md:flex-none" onDragOver={over} onDrop={(e) => void drop(e, 0)}>
          <div className="flex items-end gap-2">
            <Stepper label="Octave" className="w-32" value={octave} min={0} max={7} step={1} format={String} onChange={(v) => set({ octave: Math.round(v) })} />
            <IconButton label="Play with the computer keyboard" keys="Ctrl+K" active={typing} onClick={() => set({ typing: !typing })}>
              <Keyboard size={17} />
            </IconButton>
          </div>
          <div className="min-h-0 flex-1">
            <PianoKeys trackId={track.id} from={(octave + 1) * 12} count={37} typing={typing ? (octave + 1) * 12 : null} scale={null} color={track.color} />
          </div>
        </div>
      ) : (
        <div className="grid aspect-[1.7] h-full shrink-0 grid-cols-4 gap-1.5 max-md:aspect-[1.4] max-md:h-auto max-md:w-full">
          {Array.from({ length: 16 }, (_, cell) => {
            const at = padAt(cell);
            const own = track.pads[at];
            const lit = held.has(padPitch + at);
            return (
              <button
                key={at}
                type="button"
                onPointerDown={() => press(at)}
                onDoubleClick={() => !own?.assetId && browse(at)}
                onDragOver={over}
                onDrop={(e) => void drop(e, at)}
                className={cn("relative flex min-w-0 touch-none flex-col items-start justify-between rounded-lg p-1.5 text-left", !own?.assetId && "bg-background-tertiary text-foreground-inactive", picked === at && "outline-2 outline-foreground-primary")}
                style={own?.assetId ? filled(lit ? "#f3efe6" : track.color) : undefined}
              >
                <span className="font-mono text-[10px] opacity-70">{typing ? padKeys[cell] : at + 1}</span>
                <span className="w-full truncate text-[11px] font-semibold">{own?.name || "Empty"}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-3 max-md:h-64 max-md:flex-none" onDragOver={over} onDrop={(e) => void drop(e, index)}>
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{pad.assetId ? pad.name : keys ? "No sound yet" : `Pad ${index + 1}`}</span>
          <MidiInput className="h-8 max-w-52" />
          <IconButton label="Pick a sound from this computer" onClick={() => browse(index)}>
            <FolderOpen size={16} />
          </IconButton>
          {pad.assetId && (
            <IconButton label="Take the sound off" onClick={() => edit(index, StudioPad.parse({}))}>
              <X size={16} />
            </IconButton>
          )}
        </div>
        {pad.assetId ? (
          <PadWave pad={pad} color={track.color} onRange={(patch) => edit(index, patch, "padrange")} />
        ) : (
          <button type="button" onClick={() => browse(index)} className="flex min-h-0 flex-1 items-center justify-center rounded-xl border-2 border-dashed border-border-secondary px-6 text-center text-sm text-foreground-secondary hover:border-accent-brand">
            Drop a sound here, drag a song from the library, or click to pick a file
          </button>
        )}
        <div className="flex items-center gap-4">
          <Knob label="Volume" size={38} min={-24} max={12} center={0} reset={0} value={pad.gain} color={track.color} onChange={(gain) => edit(index, { gain }, "padgain")} format={formatDb} />
          <Knob label="Pitch" size={38} min={-24} max={24} step={1} center={0} reset={0} value={pad.semitones} color={track.color} onChange={(semitones) => edit(index, { semitones }, "padpitch")} format={(v) => `${v > 0 ? "+" : ""}${v} st`} />
          {!keys && <LabeledSwitch label="Play to the end" checked={pad.oneShot} onChange={(oneShot) => edit(index, { oneShot })} />}
        </div>
      </div>
    </div>
  );
}

function PadWave({ pad, color, onRange }: { pad: StudioPad; color: string; onRange: (patch: Partial<StudioPad>) => void }) {
  const [ref, box] = useBox();
  const canvas = useRef<HTMLCanvasElement>(null);
  const version = useAssets((s) => s.version);
  useEffect(() => {
    const buffer = assetBuffer(pad.assetId);
    if (!canvas.current || !box.width) return;
    const g = fitCanvas(canvas.current, box.width, box.height);
    if (g && buffer) drawWave(g, bufferPeaks(buffer), buffer.sampleRate, box.width, box.height, tint(color, 0.15), dbToGain(pad.gain), (x) => (x / box.width) * buffer.duration);
  }, [pad.assetId, pad.gain, box, version, color]);
  const drag = (side: "start" | "end") => (e: PointerEvent) => {
    e.preventDefault();
    const from = pad[side];
    dragPointer(e, (dx) => onRange({ [side]: side === "start" ? clamp(from + dx / box.width, 0, pad.end - 0.005) : clamp(from + dx / box.width, pad.start + 0.005, 1) }));
  };
  return (
    <div ref={ref} className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-background-base">
      <canvas ref={canvas} className="absolute inset-0" />
      <span className="absolute inset-y-0 left-0 bg-background-base/75" style={{ width: `${pad.start * 100}%` }} />
      <span className="absolute inset-y-0 right-0 bg-background-base/75" style={{ width: `${(1 - pad.end) * 100}%` }} />
      <span title="Start" onPointerDown={drag("start")} className="absolute inset-y-0 w-2 cursor-ew-resize touch-none border-l-2 border-foreground-primary" style={{ left: `${pad.start * 100}%` }} />
      <span title="End" onPointerDown={drag("end")} className="absolute inset-y-0 w-2 -translate-x-full cursor-ew-resize touch-none border-r-2 border-foreground-primary" style={{ left: `${pad.end * 100}%` }} />
    </div>
  );
}
