import { create } from "zustand";
import type { StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { useStudio } from "../studio-store";
import { player } from "./player";
import { padPitch } from "./schedule";

type Settings = { on: boolean; deviceId: string; shift: number; even: boolean };
type MidiState = Settings & {
  status: "off" | "asking" | "ready" | "blocked" | "unseen" | "missing";
  devices: { id: string; name: string }[];
  heardAt: number;
  change: (patch: Partial<Settings>) => void;
};

export const firefox = navigator.userAgent.includes("Firefox/");
const lookAgainMs = 3000;
const storageKey = "runo-studio-midi";
const evenLoudness = 0.8;
const padCount = 16;
const drums = { kick: 36, snare: 37, clap: 38, tom: 39, hat: 40, open: 41, perc: 42, crash: 43 };
const drumOf: Record<number, number> = {
  35: drums.kick, 36: drums.kick, 37: drums.perc, 38: drums.snare, 39: drums.clap, 40: drums.snare, 41: drums.tom, 42: drums.hat, 43: drums.tom, 44: drums.hat, 45: drums.tom, 46: drums.open,
  47: drums.tom, 48: drums.tom, 49: drums.crash, 50: drums.tom, 51: drums.open, 52: drums.crash, 53: drums.open, 54: drums.perc, 55: drums.crash, 56: drums.perc, 57: drums.crash, 58: drums.perc, 59: drums.open,
};

const saved = (): Settings => {
  const base: Settings = { on: false, deviceId: "", shift: 0, even: false };
  try {
    return { ...base, ...(JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Partial<Settings>) };
  } catch {
    return base;
  }
};

export const useMidi = create<MidiState>((set, get) => ({
  ...saved(),
  status: "off",
  devices: [],
  heardAt: 0,
  change: (patch) => {
    releaseAll();
    set(patch);
    const { on, deviceId, shift, even } = get();
    localStorage.setItem(storageKey, JSON.stringify({ on, deviceId, shift, even } satisfies Settings));
  },
}));

const held = new Map<string, { trackId: string; pitch: number }>();
const waiting = new Set<string>();
const pedals = new Set<string>();
let access: MIDIAccess | null = null;
let visit = 0;
let looking: ReturnType<typeof setInterval> | undefined;

function release(key: string) {
  const note = held.get(key);
  held.delete(key);
  waiting.delete(key);
  if (note && ![...held.values()].some((n) => n.trackId === note.trackId && n.pitch === note.pitch)) player.noteOff(note.trackId, note.pitch);
}

function releaseAll(from = "") {
  for (const key of [...held.keys()]) if (key.startsWith(from)) release(key);
  for (const pedal of [...pedals]) if (pedal.startsWith(from)) pedals.delete(pedal);
}

function pitchFor(track: StudioTrack, note: number, shift: number) {
  if (track.type === "drums") return drumOf[note] ?? padPitch + (((note - padPitch) % 8) + 8) % 8;
  if (track.type === "sampler" && track.samplerMode === "pads") return padPitch + (((note - padPitch) % padCount) + padCount) % padCount;
  return note + shift * 12;
}

function press(source: string, note: number, loudness: number) {
  const { doc, trackId } = useStudio.getState();
  const { shift, even } = useMidi.getState();
  const track = doc.tracks.find((t) => t.id === trackId);
  if (!track || track.type === "audio") return void toast.info("Pick an instrument, drum or sampler track to play it with your MIDI keyboard");
  if (navigator.userActivation?.hasBeenActive === false) toast.warning("Click anywhere in Studio to hear your keyboard. Browsers keep a page silent until you click it.");
  const pitch = pitchFor(track, note, shift);
  if (pitch < 0 || pitch > 127) return;
  const key = `${source}${note}`;
  release(key);
  held.set(key, { trackId: track.id, pitch });
  player.noteOn(track.id, pitch, even ? evenLoudness : loudness / 127).catch((err: unknown) => toast.error(err instanceof Error ? err.message : "That note did not play"));
}

function hear(port: MIDIInput, data: Uint8Array | null) {
  const [status = 0, first = 0, second = 0] = data ?? [];
  const { deviceId } = useMidi.getState();
  if (status < 0x80 || status >= 0xf0 || (deviceId && deviceId !== port.id && access?.inputs.has(deviceId))) return;
  const source = `${port.id}|${status & 0x0f}|`;
  const kind = status & 0xf0;
  const key = `${source}${first}`;
  if (kind === 0x90 && second > 0) {
    useMidi.setState({ heardAt: performance.now() });
    press(source, first, second);
  } else if (kind === 0x80 || kind === 0x90) {
    if (pedals.has(source)) waiting.add(key);
    else release(key);
  } else if (kind === 0xb0 && first === 64) {
    if (second >= 64) return void pedals.add(source);
    pedals.delete(source);
    for (const note of [...waiting]) if (note.startsWith(source)) release(note);
  } else if (kind === 0xb0 && first >= 120) releaseAll(source);
}

function readPorts(tell: boolean) {
  if (!access) return;
  const before = new Set(useMidi.getState().devices.map((d) => d.id));
  const ports = [...access.inputs.values()].filter((p) => p.state === "connected");
  const devices = ports.map((p, i) => ({ id: p.id, name: p.name || `MIDI keyboard ${i + 1}` }));
  for (const port of ports) port.onmidimessage = (e) => hear(port, e.data);
  for (const id of before) if (!devices.some((d) => d.id === id)) releaseAll(`${id}|`);
  if (tell) for (const { id, name } of devices) if (!before.has(id)) toast.success(`${name} is connected`);
  useMidi.setState({ devices });
}

const permission = () =>
  navigator.permissions.query({ name: "midi" as PermissionName }).then(
    (p) => p.state,
    () => "prompt" as const,
  );

const lookAgain = () => void (document.visibilityState === "visible" && navigator.requestMIDIAccess().catch(() => undefined));

export async function connectMidi() {
  const mine = visit;
  if (typeof navigator.requestMIDIAccess !== "function") return void useMidi.setState({ status: "missing" });
  if (access || useMidi.getState().status === "asking") return;
  useMidi.setState({ status: "asking" });
  try {
    const opened = await navigator.requestMIDIAccess();
    if (mine !== visit) return;
    access = opened;
  } catch {
    const state = await permission();
    if (mine === visit) useMidi.setState({ status: firefox && state !== "denied" ? "unseen" : "blocked" });
    return;
  }
  readPorts(false);
  access.onstatechange = () => readPorts(true);
  if (firefox) looking = setInterval(lookAgain, lookAgainMs);
  useMidi.setState({ status: "ready" });
  useMidi.getState().change({ on: true });
}

function hangUp() {
  visit++;
  clearInterval(looking);
  releaseAll();
  if (access) {
    access.onstatechange = null;
    for (const port of access.inputs.values()) port.onmidimessage = null;
  }
  access = null;
  useMidi.setState({ status: "off", devices: [], heardAt: 0 });
}

export function stopMidi() {
  hangUp();
  useMidi.getState().change({ on: false });
}

export function watchMidi() {
  const mine = visit;
  if (useMidi.getState().on && typeof navigator.requestMIDIAccess === "function") {
    void permission().then((state) => void (state === "granted" && mine === visit && connectMidi()));
  }
  return hangUp;
}
