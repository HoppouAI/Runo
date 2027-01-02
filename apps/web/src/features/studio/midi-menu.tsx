import { useEffect, useState } from "react";
import { Piano } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { Stepper } from "./controls";
import { connectMidi, firefox, stopMidi, useMidi } from "./engine/midi-input";
import { LabeledSwitch, Pop } from "./pop";

const litMs = 160;
const offValue = "off";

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
  asking: firefox ? "Firefox asks to install a small add-on for this site. Click Continue to Installation, then Add." : "Click Allow in your browser.",
  blocked: "The browser is blocking MIDI. Allow it for this page in the address bar and try again.",
  unseen: "Firefox said no. It does that without asking when it can't find a MIDI keyboard. Plug yours in, restart Firefox and try again.",
  missing: "This browser can't use MIDI keyboards. Chrome, Edge and Firefox can.",
};

const askNow = () => void (useMidi.getState().status === "off" && connectMidi());

export function MidiPicker({ className }: { className?: string }) {
  const { devices, deviceId, change } = useMidi();
  const lit = useLit();
  const [first] = devices;
  if (!first) return null;
  const options = [...(devices.length > 1 ? [{ value: "", label: "All MIDI keyboards" }] : []), ...devices.map((d) => ({ value: d.id, label: d.name })), { value: offValue, label: "Off" }];
  const picked = devices.length === 1 ? first.id : devices.some((d) => d.id === deviceId) ? deviceId : "";
  return <Select ariaLabel="MIDI input" size="sm" icon={<Piano className={cn(lit && "text-accent-brand")} />} className={cn("h-9 rounded-lg px-3", className)} valueClassName="flex-1 text-left" value={picked} options={options} onChange={(id) => (id === offValue ? stopMidi() : change({ deviceId: id }))} />;
}

function MidiSettings() {
  const { status, devices, heardAt, shift, even, change } = useMidi();
  return (
    <>
      <span className="text-sm font-semibold">MIDI keyboard</span>
      {status !== "ready" ? (
        <>
          <p className="text-[13px] leading-relaxed text-foreground-secondary">{notes[status]}</p>
          {status !== "missing" && (
            <Button size="sm" variant="primary" disabled={status === "asking"} onClick={() => void connectMidi()}>
              {status === "off" ? "Connect" : status === "asking" ? "Waiting" : "Try again"}
            </Button>
          )}
        </>
      ) : (
        <>
          {devices.length > 0 ? <MidiPicker className="w-full" /> : <p className="text-[13px] leading-relaxed text-foreground-secondary">Nothing is plugged in. Your keyboard shows up here as soon as you connect it.</p>}
          <Stepper label="Move by octaves" value={shift} min={-4} max={4} step={1} format={(v) => (v > 0 ? `+${v}` : String(v))} onChange={(v) => change({ shift: Math.round(v) })} />
          <LabeledSwitch label="Play every note equally loud" checked={even} onChange={(on) => change({ even: on })} />
          <p className="text-xs leading-relaxed text-foreground-tertiary">{devices.length > 0 && !heardAt ? "Hit a key to test it. If nothing plays, close other music programs, they can hold on to the keyboard." : "It plays the selected track. Press record to keep what you play."}</p>
          <Button size="sm" variant="standard" onClick={stopMidi}>
            Turn off
          </Button>
        </>
      )}
    </>
  );
}

const popClass = "flex w-72 max-w-[calc(100vw-1rem)] flex-col gap-4";

export function MidiMenu() {
  const ready = useMidi((s) => s.devices.length > 0);
  const lit = useLit();
  return (
    <Pop
      className={popClass}
      align="start"
      trigger={
        <button type="button" aria-label="MIDI keyboard" title="MIDI keyboard" onClick={askNow} className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary", ready && "text-accent-brand hover:text-accent-brand", lit && "bg-background-glass-thick")}>
          <Piano size={17} />
        </button>
      }
    >
      <MidiSettings />
    </Pop>
  );
}

export function MidiInput({ className }: { className?: string }) {
  const { status, devices } = useMidi();
  if (devices.length > 0) return <MidiPicker className={className} />;
  return (
    <Pop
      className={popClass}
      align="start"
      trigger={
        <button type="button" onClick={askNow} className={cn("flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-background-glass-thin px-3 text-xs font-medium hover:bg-background-glass-thick", className)}>
          <Piano size={14} /> {status === "ready" ? "No MIDI keyboard found" : "Connect MIDI Keyboard"}
        </button>
      }
    >
      <MidiSettings />
    </Pop>
  );
}

export function useMidiHint() {
  return useMidi((s) => (s.devices.length === 0 ? "" : s.heardAt ? "Your MIDI keyboard plays this track. Press record to keep it." : "Hit a key on your MIDI keyboard to test it."));
}
