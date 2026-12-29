import { useEffect, useState } from "react";
import { Piano } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { Stepper } from "./controls";
import { connectMidi, stopMidi, useMidi } from "./engine/midi-input";
import { LabeledSwitch, Pop } from "./pop";

const litMs = 160;

function useLit() {
  const heardAt = useMidi((s) => s.heardAt);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!heardAt) return;
    setLit(true);
    const timer = setTimeout(() => setLit(false), litMs);
    return () => clearTimeout(timer);
  }, [heardAt]);
  return lit;
}

const notes = {
  off: "Plug in a MIDI keyboard or pads and play the selected track with it.",
  asking: "Click Allow in your browser.",
  blocked: "The browser is blocking MIDI. Allow it for this page in the address bar and try again.",
  missing: "This browser can't use MIDI keyboards. Chrome, Edge and Firefox can.",
};

export function MidiMenu() {
  const { status, devices, deviceId, shift, even, change } = useMidi();
  const lit = useLit();
  const ready = status === "ready" && devices.length > 0;
  return (
    <Pop
      className="flex w-72 max-w-[calc(100vw-1rem)] flex-col gap-4"
      align="start"
      trigger={
        <button type="button" aria-label="MIDI keyboard" title="MIDI keyboard" className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary", ready && "text-accent-brand hover:text-accent-brand", lit && "bg-background-glass-thick")}>
          <Piano size={17} />
        </button>
      }
    >
      <span className="text-sm font-semibold">MIDI keyboard</span>
      {status !== "ready" ? (
        <>
          <p className="text-[13px] leading-relaxed text-foreground-secondary">{notes[status]}</p>
          {status !== "missing" && (
            <Button size="sm" variant="primary" disabled={status === "asking"} onClick={() => void connectMidi()}>
              {status === "blocked" ? "Try again" : "Connect"}
            </Button>
          )}
        </>
      ) : (
        <>
          {devices.length > 0 ? (
            <Select ariaLabel="MIDI keyboard to use" size="sm" className="h-9 w-full rounded-lg px-3" value={devices.some((d) => d.id === deviceId) ? deviceId : ""} options={[{ value: "", label: devices.length === 1 ? (devices[0]?.name ?? "") : "All of them" }, ...(devices.length > 1 ? devices.map((d) => ({ value: d.id, label: d.name })) : [])]} onChange={(id) => change({ deviceId: id })} />
          ) : (
            <p className="text-[13px] leading-relaxed text-foreground-secondary">Nothing is plugged in. Your keyboard shows up here as soon as you connect it.</p>
          )}
          <Stepper label="Move by octaves" value={shift} min={-4} max={4} step={1} format={(v) => (v > 0 ? `+${v}` : String(v))} onChange={(v) => change({ shift: Math.round(v) })} />
          <LabeledSwitch label="Play every note equally loud" checked={even} onChange={(on) => change({ even: on })} />
          <p className="text-xs leading-relaxed text-foreground-tertiary">It plays the selected track. Press record to keep what you play.</p>
          <Button size="sm" variant="standard" onClick={stopMidi}>
            Turn off
          </Button>
        </>
      )}
    </Pop>
  );
}
