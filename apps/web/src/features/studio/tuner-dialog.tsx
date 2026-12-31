import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { studioNoteNames } from "@runo/shared";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { Stepper } from "./controls";
import { findPitch } from "./engine/pitch";
import { player } from "./engine/player";
import { useFrame } from "./frames";
import { MicPicker, useMic } from "./mic-picker";
import { clamp, noteName } from "./model";

type Tuning = { value: string; label: string; group?: string; strings: number[] };
type Setup = { tuning: string; a4: number };
type Reading = { target: number; cents: number; hz: number };

const tunings: Tuning[] = [
  { value: "all", label: "Any note", strings: [] },
  { value: "guitar", label: "Guitar", group: "Guitar", strings: [40, 45, 50, 55, 59, 64] },
  { value: "drop-d", label: "Guitar, drop D", group: "Guitar", strings: [38, 45, 50, 55, 59, 64] },
  { value: "half-down", label: "Guitar, half step down", group: "Guitar", strings: [39, 44, 49, 54, 58, 63] },
  { value: "seven", label: "Guitar, 7 strings", group: "Guitar", strings: [35, 40, 45, 50, 55, 59, 64] },
  { value: "bass", label: "Bass", group: "Bass", strings: [28, 33, 38, 43] },
  { value: "bass-five", label: "Bass, 5 strings", group: "Bass", strings: [23, 28, 33, 38, 43] },
  { value: "ukulele", label: "Ukulele", group: "Other", strings: [67, 60, 64, 69] },
  { value: "violin", label: "Violin", group: "Other", strings: [55, 62, 69, 76] },
  { value: "cello", label: "Cello", group: "Other", strings: [36, 43, 50, 57] },
];

const storageKey = "runo-studio-tuner";
const inTune = 5;
const readMs = 60;
const forgetMs = 1800;
const toneSeconds = 1.6;
const ticks = Array.from({ length: 21 }, (_, i) => i * 5 - 50);

function savedSetup(): Setup {
  const base = { tuning: "all", a4: 440 };
  try {
    return { ...base, ...(JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Partial<Setup>) };
  } catch {
    return base;
  }
}

const useSetup = create<Setup>(savedSetup);
const changeSetup = (patch: Partial<Setup>) => {
  useSetup.setState(patch);
  localStorage.setItem(storageKey, JSON.stringify(useSetup.getState()));
};

const middleOf = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] as number;
const nearest = (exact: number, strings: number[]) => (strings.length === 0 ? Math.round(exact) : strings.reduce((best, s) => (Math.abs(s - exact) < Math.abs(best - exact) ? s : best)));

async function playTone(hz: number) {
  const ctx = await player.prepare();
  const osc = new OscillatorNode(ctx, { type: "triangle", frequency: hz });
  const gain = new GainNode(ctx, { gain: 0 });
  const now = ctx.currentTime;
  gain.gain.setTargetAtTime(0.35, now, 0.01);
  gain.gain.setTargetAtTime(0, now + toneSeconds - 0.4, 0.09);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + toneSeconds);
}

function Scale({ cents, good }: { cents: number | null; good: boolean }) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="relative h-12 w-full overflow-hidden rounded-xl bg-background-base">
        <span className={cn("absolute inset-y-0 left-1/2 w-[10%] -translate-x-1/2 transition-colors", good ? "bg-accent-success/30" : "bg-background-glass-thin")} />
        {ticks.map((t) => (
          <span key={t} className={cn("absolute bottom-0 w-px -translate-x-1/2", t === 0 ? "h-full bg-foreground-tertiary" : t % 25 === 0 ? "h-4 bg-foreground-tertiary" : "h-2 bg-foreground-inactive")} style={{ left: `${50 + t * 0.96}%` }} />
        ))}
        {cents !== null && <span className={cn("absolute inset-y-1.5 w-1.5 -translate-x-1/2 rounded-full transition-[left] duration-75 ease-linear", good ? "bg-accent-success" : "bg-accent-brand")} style={{ left: `${50 + clamp(cents, -50, 50) * 0.96}%` }} />}
      </div>
      <div className="flex justify-between text-[11px] text-foreground-tertiary">
        <span>Too low</span>
        <span>Too high</span>
      </div>
    </div>
  );
}

const centsText = (cents: number) => `${Math.round(cents) > 0 ? "+" : ""}${Math.round(cents) || 0} cents`;
const advice =(cents: number) => (Math.abs(cents) < inTune ? "In tune" : cents < 0 ? "Too low, tune up" : "Too high, tune down");

export function TunerDialog({ close }: { close: () => void }) {
  const mic = useMic();
  const { tuning, a4 } = useSetup();
  const { strings } = tunings.find((t) => t.value === tuning) ?? { strings: [] };
  const [reading, setReading] = useState<Reading | null>(null);
  const [toned, setToned] = useState<number | null>(null);
  const data = useRef(new Float32Array(8192));
  const recent = useRef<number[]>([]);
  const last = useRef(0);
  const heardAt = useRef(0);
  const deafUntil = useRef(0);
  const hzOf = (note: number) => a4 * 2 ** ((note - 69) / 12);

  const forget = () => {
    recent.current = [];
    setReading(null);
  };
  useEffect(forget, [mic.mic, tuning, a4]);
  useEffect(() => {
    if (toned === null) return;
    const timer = setTimeout(() => setToned(null), toneSeconds * 1000);
    return () => clearTimeout(timer);
  }, [toned]);

  useFrame(() => {
    const now = performance.now();
    if (!mic.mic || now - last.current < readMs || now < deafUntil.current) return;
    last.current = now;
    mic.mic.analyser.getFloatTimeDomainData(data.current);
    const heard = findPitch(data.current, mic.mic.ctx.sampleRate);
    if (!heard) {
      if (reading && now - heardAt.current > forgetMs) forget();
      return;
    }
    const exact = 69 + 12 * Math.log2(heard / a4);
    const near = recent.current.filter((x) => Math.abs(x - exact) < 1);
    recent.current = [...(near.length === 0 ? [] : near), exact].slice(-5);
    if (recent.current.length < 2) return;
    heardAt.current = now;
    const middle = middleOf(recent.current);
    const target = nearest(middle, strings);
    setReading((old) => {
      const cents = (middle - target) * 100;
      return { target, hz: hzOf(middle), cents: old?.target === target ? old.cents * 0.5 + cents * 0.5 : cents };
    });
  });

  const tone = (note: number) => {
    deafUntil.current = performance.now() + toneSeconds * 1000 + 200;
    forget();
    setToned(note);
    void playTone(hzOf(note)).catch(() => undefined);
  };
  const shown = toned ?? reading?.target ?? null;
  const good = toned === null && !!reading && Math.abs(reading.cents) < inTune;
  const waiting = mic.state === "on" ? "Play or sing a note" : mic.state === "opening" ? "Opening the microphone" : "Press Start to tune with your microphone";
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title="Tuner" className="max-h-[92dvh] max-w-lg">
      <div className="-mx-1 flex min-h-0 flex-col gap-5 overflow-y-auto px-1 pt-1 pb-0.5">
        <MicPicker mic={mic} />
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-24 items-center justify-center">
            {shown === null ? (
              <span className="text-sm text-foreground-tertiary">{waiting}</span>
            ) : (
              <span className={cn("flex items-baseline font-bold", good ? "text-accent-success" : "text-foreground-primary")}>
                <span className="text-7xl leading-none">{studioNoteNames[shown % 12]}</span>
                <span className="text-2xl text-foreground-tertiary tabular-nums">{Math.floor(shown / 12) - 1}</span>
              </span>
            )}
          </div>
          <Scale cents={toned === null ? (reading?.cents ?? null) : null} good={good} />
          <div className="flex h-10 flex-col items-center text-sm" aria-live="polite">
            {toned !== null ? (
              <span className="text-foreground-secondary">Playing {noteName(toned)}</span>
            ) : (
              reading && (
                <>
                  <span className={cn("font-medium", good && "text-accent-success")}>{advice(reading.cents)}</span>
                  <span className="text-xs text-foreground-tertiary tabular-nums">
                    {reading.hz.toFixed(1)} Hz, {centsText(reading.cents)}
                  </span>
                </>
              )
            )}
          </div>
        </div>
        {strings.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              {strings.map((note) => (
                <button
                  key={note}
                  type="button"
                  title={`Play ${noteName(note)}`}
                  onClick={() => tone(note)}
                  className={cn("h-11 min-w-0 flex-1 rounded-lg text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60", shown === note ? (good ? "bg-accent-success text-ink-50" : "bg-accent-brand text-ink-50") : "bg-background-glass-thin hover:bg-background-glass-thick")}
                >
                  {noteName(note)}
                </button>
              ))}
            </div>
            <span className="text-xs text-foreground-tertiary">Click a string to hear how it should sound.</span>
          </div>
        )}
        <div className="grid grid-cols-2 items-end gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[13px] text-foreground-secondary">Tuning</span>
            <Select ariaLabel="Tuning" size="sm" className="h-8 w-full rounded-lg px-3" value={tuning} options={tunings.map(({ value, label, group }) => ({ value, label, group }))} onChange={(value) => changeSetup({ tuning: value })} />
          </div>
          <Stepper label="A4" value={a4} min={415} max={466} step={1} format={(v) => `${Math.round(v)} Hz`} onChange={(v) => changeSetup({ a4: clamp(Math.round(v), 415, 466) })} />
        </div>
      </div>
    </Dialog>
  );
}
