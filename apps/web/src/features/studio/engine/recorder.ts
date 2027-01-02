import { create } from "zustand";
import type { StudioLiveNote, StudioNote } from "@runo/shared";
import { cutOut, newNote, newRegion, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { recordedRegion, stackTakes } from "../takes";
import { gainNode, worklet } from "./fx-core";
import { masterLag } from "./master";
import { peakStep, type Peaks } from "./peaks";
import { player } from "./player";
import { saveBlob, wavBlob } from "./render";
import { addRecording, saveRecording } from "./uploads";
import { encodeWav } from "./wav";

type Chunk = { frame: number; channels: Float32Array[] };
type Settings = { deviceId: string; stereo: boolean; monitor: boolean; clean: boolean; delayMs: number };

const storageKey = "runo-studio-input";
const saved = (): Settings => {
  const base: Settings = { deviceId: "", stereo: false, monitor: false, clean: false, delayMs: 0 };
  try {
    return { ...base, ...(JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Partial<Settings>) };
  } catch {
    return base;
  }
};

export const useInput = create<Settings & { open: boolean; devices: { id: string; label: string }[]; error: string; live: { start: number; peaks: Peaks; version: number } | null; change: (patch: Partial<Settings>) => void }>((set, get) => ({
  ...saved(),
  open: false,
  devices: [],
  error: "",
  live: null,
  change: (patch) => {
    set(patch);
    const { deviceId, stereo, monitor, clean, delayMs } = get();
    localStorage.setItem(storageKey, JSON.stringify({ deviceId, stereo, monitor, clean, delayMs }));
    if (session) {
      session.monitor.gain.value = monitor ? 1 : 0;
      player.monitor(monitor ? session.trackId : "");
    }
    if (session && ("deviceId" in patch || "stereo" in patch || "clean" in patch)) openInput(true).catch(() => undefined);
  },
}));

type Session = { stream: MediaStream; source: MediaStreamAudioSourceNode; capture: AudioWorkletNode; monitor: GainNode; meter: AnalyserNode; trackId: string };
let session: Session | null = null;
let chunks: Chunk[] | null = null;
let take: { trackId: string; time: number; beat: number; midi: boolean; notes: StudioNote[]; held: Map<number, { beat: number; velocity: number }> } | null = null;
let stopNotes: (() => void) | null = null;
const meterData = new Float32Array(1024);

let closed = 0;

export function closeInput() {
  closed++;
  session?.stream.getTracks().forEach((t) => t.stop());
  session?.capture.port.postMessage("stop");
  session?.source.disconnect();
  session?.capture.disconnect();
  session?.monitor.disconnect();
  if (session) player.monitor("");
  session = null;
  if (useInput.getState().open) useInput.setState({ open: false });
}

let opening: Promise<unknown> = Promise.resolve();

export function openInput(again = false): Promise<Session | null> {
  const next = opening.then(() => connectInput(again));
  opening = next.catch(() => undefined);
  return next;
}

const micErrors: Record<string, string> = {
  NotAllowedError: "The browser is blocking the microphone. Allow it for this page and try again.",
  NotReadableError: "Another program is using that microphone. Close it and try again.",
};

export async function listMics() {
  const found = (await navigator.mediaDevices?.enumerateDevices()) ?? [];
  const devices = found.filter((d) => d.kind === "audioinput" && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || `Input ${i + 1}` }));
  if (devices.length > 0) useInput.setState({ devices });
}

export async function micStream({ stereo, clean }: { stereo: boolean; clean: boolean }) {
  const { deviceId } = useInput.getState();
  const constraints = { deviceId: deviceId ? { ideal: deviceId } : undefined, channelCount: stereo ? 2 : 1, echoCancellation: clean, noiseSuppression: clean, autoGainControl: false };
  try {
    if (!navigator.mediaDevices) throw new DOMException("", "SecurityError");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints });
    await listMics();
    useInput.setState({ error: "" });
    return stream;
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    const error = name === "SecurityError" ? "Browsers only allow the microphone on https pages." : (micErrors[name] ?? "No microphone was found");
    useInput.setState({ error });
    throw new Error(error);
  }
}

async function connectInput(again: boolean) {
  if (session && !again) return session;
  if (chunks) return session;
  closeInput();
  const mine = closed;
  const ctx = await player.prepare();
  const { stereo, clean, monitor } = useInput.getState();
  const stream = await micStream({ stereo, clean });
  if (closed !== mine) {
    stream.getTracks().forEach((t) => t.stop());
    return null;
  }
  const source = ctx.createMediaStreamSource(stream);
  const capture = worklet(ctx, "runo-capture", { numberOfOutputs: 1, channelCount: stereo ? 2 : 1, channelCountMode: "explicit" });
  const meter = ctx.createAnalyser();
  meter.fftSize = 1024;
  const quiet = gainNode(ctx, 0);
  source.connect(capture).connect(quiet).connect(ctx.destination);
  source.connect(meter);
  const monitorGain = gainNode(ctx, monitor ? 1 : 0);
  source.connect(monitorGain);
  const trackId = useStudio.getState().trackId ?? "";
  monitorGain.connect(player.strip(trackId)?.input ?? ctx.destination);
  player.monitor(monitor ? trackId : "");
  capture.port.onmessage = (e: MessageEvent<Chunk>) => {
    if (session?.capture === capture) receive(e.data, ctx.sampleRate);
  };
  session = { stream, source, capture, monitor: monitorGain, meter, trackId };
  useInput.setState({ open: true });
  return session;
}

export function inputLevel() {
  if (!session) return 0;
  session.meter.getFloatTimeDomainData(meterData);
  let peak = 0;
  for (const x of meterData) peak = Math.max(peak, Math.abs(x));
  return peak;
}

export const inputOpen = () => session !== null;

export const knownDelay = () => (player.ctx ? (player.ctx.outputLatency || 0) + player.ctx.baseLatency : 0);
const latency = () => knownDelay() + useInput.getState().delayMs / 1000;

function receive(chunk: Chunk, sampleRate: number) {
  if (!chunks || !take) return;
  if ((chunk.frame + 128) / sampleRate < take.time) return;
  chunks.push(chunk);
  if (chunks.length % 8 !== 0) return;
  const live = useInput.getState().live;
  if (!live) return;
  const step = peakStep / 128;
  const index = Math.floor(chunks.length / step);
  for (let i = Math.max(0, index - 8 / step); i < index && i < live.peaks.max.length; i++) {
    let low = 0;
    let high = 0;
    for (let k = i * step; k < (i + 1) * step; k++) {
      for (const x of chunks[k]?.channels[0] ?? []) {
        if (x < low) low = x;
        if (x > high) high = x;
      }
    }
    live.peaks.min[i] = low;
    live.peaks.max[i] = high;
  }
  useInput.setState({ live: { ...live, version: index } });
}

export async function startRecording() {
  const state = useStudio.getState();
  const track = state.doc.tracks.find((t) => t.id === state.trackId);
  if (!track || state.recording) return;
  const midi = track.type !== "audio";
  if (!midi) await openInput(session?.trackId !== track.id);
  if (player.playing) player.stop();
  state.set({ recording: true });
  const started = await player.play(state.countIn, midi ? "" : track.id).catch((err: unknown) => {
    state.set({ recording: false });
    throw err;
  });
  if (!started) return state.set({ recording: false });
  take = { trackId: track.id, time: started.time, beat: started.beat, midi, notes: [], held: new Map() };
  if (midi) {
    stopNotes = player.onNote((note) => {
      if (!take || note.trackId !== take.trackId) return;
      const beat = Math.max(take.beat, player.beatAt(note.time - masterLag() - (player.ctx?.outputLatency ?? 0)));
      if (note.on) take.held.set(note.pitch, { beat, velocity: note.velocity });
      else finishNote(note.pitch, beat);
    });
    return;
  }
  chunks = [];
  const size = Math.ceil((60 * 30 * (player.ctx?.sampleRate ?? 48000)) / peakStep);
  useInput.setState({ live: { start: started.beat, peaks: { min: new Float32Array(size), max: new Float32Array(size) }, version: 0 } });
}

export function liveNotes() {
  if (!take?.midi) return null;
  const { trackId, beat: start, notes, held } = take;
  const now = player.position();
  return {
    trackId,
    start,
    now,
    played: notes.map((n): StudioLiveNote => ({ pitch: n.pitch, start: start + n.start, length: n.length })),
    held: [...held].map(([pitch, { beat }]): StudioLiveNote => ({ pitch, start: beat, length: Math.max(0.05, now - beat) })),
  };
}

function finishNote(pitch: number, beat: number) {
  const held = take?.held.get(pitch);
  if (!take || !held) return;
  take.held.delete(pitch);
  if (beat <= held.beat) return;
  take.notes.push(newNote(pitch, held.beat - take.beat, Math.max(0.05, beat - held.beat), held.velocity));
}

export async function stopRecording() {
  const state = useStudio.getState();
  if (!state.recording) return;
  const done = take;
  const parts = chunks;
  const ctx = player.ctx;
  const endBeat = player.position();
  if (done?.midi) for (const pitch of [...done.held.keys()]) finishNote(pitch, endBeat);
  player.stop();
  if (done && endBeat < done.beat && !state.doc.cycle.on) player.seek(done.beat);
  stopNotes?.();
  stopNotes = null;
  take = null;
  chunks = null;
  state.set({ recording: false });
  useInput.setState({ live: null });
  if (!done || !ctx) return;
  if (done.midi) return addNotes(done.trackId, done.beat, done.notes, endBeat);
  const spb = secondsPerBeat(state.doc.bpm);
  const first = parts?.[0];
  if (!parts || !first) return;
  const skip = Math.max(0, Math.round((done.time + masterLag() + latency()) * ctx.sampleRate) - first.frame);
  const length = parts.reduce((sum, p) => sum + (p.channels[0]?.length ?? 0), 0) - skip;
  if (length < ctx.sampleRate * 0.1) return;
  const channels = first.channels.map((_, c) => {
    const all = new Float32Array(length);
    let at = -skip;
    for (const part of parts) {
      const data = part.channels[c] ?? part.channels[0];
      if (!data) continue;
      if (at >= 0) all.set(data, at);
      else if (at + data.length > 0) all.set(data.subarray(-at), 0);
      at += data.length;
    }
    return all;
  });
  const track = state.doc.tracks.find((t) => t.id === done.trackId);
  const count = (track?.regions.length ?? 0) + 1;
  const name = `${track?.name ?? "Take"} ${count}`;
  const buffer = new AudioBuffer({ numberOfChannels: channels.length, length, sampleRate: ctx.sampleRate });
  channels.forEach((c, i) => buffer.copyToChannel(c, i));
  const assetId = addRecording(buffer);
  const region = stackTakes(track?.regions ?? [], recordedRegion({ name, assetId, start: done.beat, length: buffer.duration / spb }, state.doc.cycle, spb), spb);
  state.editTrack(done.trackId, (t) => ({ ...t, regions: [...t.regions.flatMap((r) => cutOut(r, region.start, region.start + region.length, spb)), region] }));
  state.selectRegion(region.id);
  state.set({ busy: "Saving your take" });
  await new Promise((r) => setTimeout(r, 30));
  const blob = wavBlob(encodeWav(channels, ctx.sampleRate));
  try {
    await saveRecording(assetId, blob, `${name}.wav`);
  } catch {
    saveBlob(blob, `${name}.wav`);
    throw new Error("Your take could not be saved to the server, so it was downloaded to this computer. Import that file before you leave the page.");
  } finally {
    useStudio.getState().set({ busy: "" });
  }
}

function addNotes(trackId: string, beat: number, notes: StudioNote[], endBeat: number) {
  if (notes.length === 0) return;
  const { doc, addRegion, editRegion, selectRegion } = useStudio.getState();
  const bar = doc.beatsPerBar;
  const start = Math.floor(beat / bar) * bar;
  const last = Math.max(endBeat, ...notes.map((n) => beat + n.start + n.length));
  const length = Math.max(bar, Math.ceil((last - start) / bar - 0.05) * bar);
  const track = doc.tracks.find((t) => t.id === trackId);
  const under = track?.regions.find((r) => r.kind === "midi" && !r.loop && r.start <= beat && r.start + r.length > beat);
  if (under) {
    const shift = beat - under.start + under.offset;
    const end = Math.ceil((last - under.start) / bar - 0.05) * bar;
    editRegion(under.id, (r) => ({ ...r, length: Math.max(r.length, end), notes: [...r.notes, ...notes.map((n) => ({ ...n, start: n.start + shift }))] }));
    return selectRegion(under.id);
  }
  addRegion(trackId, newRegion({ kind: "midi", name: track?.name ?? "Notes", start, length, notes: notes.map((n) => ({ ...n, start: n.start + beat - start })) }));
}
