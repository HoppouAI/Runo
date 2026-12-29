import { useRef, useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { ChevronDown, Circle, Keyboard, Pause, Play, Redo2, Repeat, SkipBack, Timer, Undo2, WandSparkles } from "lucide-react";
import { studioNoteNames, type StudioScale } from "@runo/shared";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { isMobile } from "@/lib/use-mobile";
import { toggleCycle, togglePlay, toggleRecord } from "./actions";
import { IconButton, VolumeSlider } from "./controls";
import { masterLooks } from "./engine/graph";
import { player } from "./engine/player";
import { useFrame } from "./frames";
import { clamp, formatBars, formatDb, formatTime, scaleLabels, secondsPerBeat } from "./model";
import { useStudio } from "./studio-store";
import { TypeIn } from "./type-in";

export function Pop({ trigger, children, className, align = "center" }: { trigger: ReactNode; children: ReactNode; className?: string; align?: "start" | "center" | "end" }) {
  return (
    <Popover.Root>
      <Popover.Trigger render={trigger as React.ReactElement} />
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align={align} className="z-50">
          <Popover.Popup className={cn("popup p-4 text-foreground-primary", className)}>{children}</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const pill = "flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg bg-background-glass-thin px-2.5 font-mono text-xs tabular-nums hover:bg-background-glass-thick";

export function TempoBox() {
  const bpm = useStudio((s) => s.doc.bpm);
  const [draft, setDraft] = useState<string | null>(null);
  const text = String(Math.round(bpm * 100) / 100);
  const commit = () => {
    const value = Number(draft);
    if (draft !== null && Number.isFinite(value) && value > 0) useStudio.getState().setTempo(clamp(value, 20, 400));
    setDraft(null);
  };
  return (
    <label className={cn(pill, "cursor-text gap-1 pr-2")} title="Tempo">
      <input
        aria-label="Tempo"
        inputMode="decimal"
        value={draft ?? text}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(null);
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            useStudio.getState().setTempo(Math.round(bpm) + (e.key === "ArrowUp" ? 1 : -1));
          }
        }}
        className="w-11 bg-transparent text-right outline-none"
      />
      <span className="text-foreground-tertiary">bpm</span>
    </label>
  );
}

export function KeyPicker() {
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const edit = (patch: { key?: number | null; scale?: StudioScale }) => useStudio.getState().edit((doc) => ({ ...doc, ...patch }));
  const label = key === null ? "Key" : `${studioNoteNames[key]} ${scale === "major" ? "maj" : scale === "minor" ? "min" : scaleLabels[scale]}`;
  return (
    <Pop
      className="w-72 max-w-[calc(100vw-1rem)]"
      trigger={
        <button type="button" className={pill} title="Key">
          {label}
        </button>
      }
    >
      <div className="mb-3 grid grid-cols-2 rounded-lg bg-background-glass-thin p-0.5 text-sm">
        {(["major", "minor"] as const).map((s) => (
          <button key={s} type="button" onClick={() => edit({ scale: s, key: key ?? 0 })} className={cn("rounded-md py-1.5 font-medium", scale.startsWith(s) ? "bg-foreground-primary text-ink-50" : "text-foreground-secondary")}>
            {scaleLabels[s]}
          </button>
        ))}
      </div>
      <KeyButtons value={key} onChange={(k) => edit({ key: k })} />
      <button type="button" onClick={() => edit({ key: null })} className="mt-3 text-xs text-foreground-tertiary hover:text-foreground-primary">
        No key
      </button>
    </Pop>
  );
}

export function KeyButtons({ value, onChange, disabled }: { value: number | null; onChange: (key: number) => void; disabled?: boolean }) {
  const blacks = [1, 3, null, 6, 8, 10];
  const whites = [0, 2, 4, 5, 7, 9, 11];
  const button = (n: number) => (
    <button key={n} type="button" disabled={disabled} aria-pressed={value === n} onClick={() => onChange(n)} className={cn("h-8 flex-1 rounded-md text-xs font-semibold disabled:opacity-40", value === n ? "bg-accent-brand text-ink-50" : "bg-background-glass-thick hover:bg-background-glass-dense")}>
      {studioNoteNames[n]}
    </button>
  );
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-1 px-[7%]">{blacks.map((n, i) => (n === null ? <span key={`gap${i}`} className="flex-1" /> : button(n)))}</div>
      <div className="flex gap-1">{whites.map(button)}</div>
    </div>
  );
}

export function MetronomeMenu() {
  const { metronomeDb, countIn, set } = useStudio();
  const taps = useRef<number[]>([]);
  const tap = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 6000), now].slice(-8);
    const first = taps.current[0];
    if (first === undefined || taps.current.length < 3) return;
    if (now - (taps.current.at(-2) ?? now) > 2000) return void (taps.current = [now]);
    useStudio.getState().setTempo(Math.round(((taps.current.length - 1) * 60_000) / (now - first)));
  };
  const bpm = useStudio((s) => s.doc.bpm);
  return (
    <Pop
      className="flex w-64 flex-col gap-4"
      align="start"
      trigger={
        <button type="button" aria-label="Metronome settings" className="-ml-1 flex h-8 w-4 shrink-0 items-center justify-center rounded text-foreground-tertiary hover:text-foreground-primary">
          <ChevronDown size={13} />
        </button>
      }
    >
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Slower" onClick={() => useStudio.getState().setTempo(Math.round(bpm) - 1)} className="size-9 rounded-full bg-background-glass-thick">
          &minus;
        </button>
        <button type="button" onClick={tap} className="h-9 flex-1 rounded-full bg-foreground-primary text-sm font-semibold text-ink-50 active:scale-95">
          Tap the tempo
        </button>
        <button type="button" aria-label="Faster" onClick={() => useStudio.getState().setTempo(Math.round(bpm) + 1)} className="size-9 rounded-full bg-background-glass-thick">
          +
        </button>
      </div>
      <div className="flex flex-col gap-1">
        <span className="flex justify-between text-xs text-foreground-tertiary">
          Click volume <TypeIn label="Click volume" min={-60} max={6} value={metronomeDb} onChange={(v) => set({ metronomeDb: v })} format={formatDb} />
        </span>
        <VolumeSlider label="Click volume" bubble={false} value={metronomeDb} onChange={(v) => set({ metronomeDb: v })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-foreground-tertiary">Count in before recording</span>
        <div className="grid grid-cols-3 rounded-lg bg-background-glass-thin p-0.5 text-xs">
          {([0, 1, 2] as const).map((n) => (
            <button key={n} type="button" onClick={() => set({ countIn: n })} className={cn("rounded-md py-1.5 font-medium", countIn === n ? "bg-foreground-primary text-ink-50" : "text-foreground-secondary")}>
              {n === 0 ? "Off" : `${n} bar${n > 1 ? "s" : ""}`}
            </button>
          ))}
        </div>
      </div>
    </Pop>
  );
}

export function Clock() {
  const mode = useStudio((s) => s.timeMode);
  const out = useRef<HTMLSpanElement>(null);
  const shown = useRef("");
  useFrame(() => {
    const { doc, timeMode } = useStudio.getState();
    const beat = player.position();
    const text = timeMode === "time" ? formatTime(beat * secondsPerBeat(doc.bpm)) : formatBars(beat, doc.beatsPerBar);
    if (text === shown.current || !out.current) return;
    shown.current = text;
    out.current.textContent = text;
  });
  return (
    <button type="button" title="Switch between time and bars" onClick={() => useStudio.getState().set({ timeMode: mode === "time" ? "bars" : "time" })} className="h-9 w-26 shrink-0 rounded-lg bg-background-base text-center font-mono text-base text-foreground-primary tabular-nums">
      <span ref={out}>00:00.0</span>
    </button>
  );
}

export function MetronomeButton() {
  const { metronome, set } = useStudio();
  return (
    <IconButton label="Metronome" keys="M" active={metronome} onClick={() => set({ metronome: !metronome })}>
      <Timer size={17} />
    </IconButton>
  );
}

export function BeatsPicker() {
  const beats = useStudio((s) => s.doc.beatsPerBar);
  return (
    <Pop
      className="flex w-56 flex-col gap-2"
      trigger={
        <button type="button" className={pill} title="Beats in a bar">
          {beats}/4
        </button>
      }
    >
      <span className="text-xs text-foreground-tertiary">Beats in a bar</span>
      <div className="grid grid-cols-4 gap-1">
        {[2, 3, 4, 5, 6, 7, 9, 12].map((n) => (
          <button key={n} type="button" onClick={() => useStudio.getState().edit((doc) => ({ ...doc, beatsPerBar: n }))} className={cn("rounded-md py-2 font-mono text-xs", n === beats ? "bg-accent-brand text-ink-50" : "bg-background-glass-thick")}>
            {n}/4
          </button>
        ))}
      </div>
    </Pop>
  );
}

export function PlayButtons() {
  const { playing, recording } = useStudio();
  const cycle = useStudio((s) => s.doc.cycle.on);
  return (
    <>
      <IconButton label="Back to the start" keys="Enter" onClick={() => player.seek(0)}>
        <SkipBack size={18} fill="currentColor" />
      </IconButton>
      <button type="button" aria-label={playing ? "Stop" : "Play"} title={`${playing ? "Stop" : "Play"} (Space)`} onClick={togglePlay} className="flex size-9 items-center justify-center rounded-full bg-foreground-primary text-ink-50 hover:bg-ink-800">
        {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
      </button>
      <button type="button" aria-label={recording ? "Stop recording" : "Record"} title="Record (R)" onClick={toggleRecord} className={cn("flex size-9 items-center justify-center rounded-full", recording ? "animate-pulse bg-accent-error text-white" : "bg-background-glass-thick text-accent-error hover:bg-background-glass-dense")}>
        <Circle size={14} fill="currentColor" />
      </button>
      <IconButton label="Cycle" keys="C" active={cycle} onClick={toggleCycle}>
        <Repeat size={17} />
      </IconButton>
    </>
  );
}

export function MasteringButton() {
  const { side, set } = useStudio();
  const preset = useStudio((s) => s.doc.master.preset);
  const look = masterLooks.find((l) => l.id === preset);
  return (
    <button type="button" onClick={() => set({ side: side === "master" ? null : "master", ...(isMobile() ? { bottom: null } : {}) })} className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold", look ? "bg-accent-brand text-ink-50" : "glass-border text-foreground-secondary hover:text-foreground-primary")}>
      <WandSparkles size={14} />
      {look ? look.name : "Mastering"}
    </button>
  );
}

const levels = [() => player.levels()[0], () => player.levels()[1]];

export function Transport() {
  const { typing, set } = useStudio();
  const master = useStudio((s) => s.doc.master);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  return (
    <div className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border-primary bg-background-secondary px-3">
      <div className="flex min-w-0 items-center gap-1">
        <IconButton label="Undo" keys="Ctrl+Z" disabled={!canUndo} onClick={() => useStudio.getState().undo()}>
          <Undo2 size={17} />
        </IconButton>
        <IconButton label="Redo" keys="Ctrl+Shift+Z" disabled={!canRedo} onClick={() => useStudio.getState().redo()}>
          <Redo2 size={17} />
        </IconButton>
        <span className="mx-1 h-5 w-px bg-border-primary" />
        <IconButton label="Play notes with the keyboard" keys="Ctrl+K" active={typing} onClick={() => set({ typing: !typing })}>
          <Keyboard size={17} />
        </IconButton>
        <MetronomeButton />
        <MetronomeMenu />
        <TempoBox />
        <BeatsPicker />
        <KeyPicker />
      </div>
      <div className="flex items-center gap-1.5">
        <PlayButtons />
        <Clock />
      </div>
      <div className="flex min-w-0 items-center justify-end gap-3">
        <MasteringButton />
        <VolumeSlider label="Master volume" bubble={false} className="w-32" value={master.volume} meters={levels} onChange={(volume) => useStudio.getState().edit((doc) => ({ ...doc, master: { ...doc.master, volume } }), "master")} />
        <TypeIn label="Master volume" min={-60} max={6} value={master.volume} onChange={(volume) => useStudio.getState().edit((doc) => ({ ...doc, master: { ...doc.master, volume } }), "master")} format={formatDb} className="w-16 text-right font-mono text-[11px] text-foreground-tertiary" />
      </div>
    </div>
  );
}

export function LabeledSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground-secondary">
      <Switch size="sm" checked={checked} onChange={onChange} label={label} />
      {label}
    </label>
  );
}
