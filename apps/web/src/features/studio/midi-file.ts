import { museKit, museSound, type StudioNote } from "@runo/shared";
import { newNote, newRegion } from "./model";
import { addTrack } from "./actions";
import { useStudio } from "./studio-store";

type Part = { name: string; notes: StudioNote[]; drums: boolean; program: number };

export function readMidi(data: ArrayBuffer) {
  const view = new DataView(data);
  let at = 0;
  const text = (n: number) => String.fromCharCode(...new Uint8Array(data, at, n));
  if (text(4) !== "MThd") throw new Error("That MIDI file could not be read");
  const tracks = view.getUint16(10);
  const division = view.getUint16(12);
  if (division & 0x8000) throw new Error("That MIDI file uses a timing format that is not supported");
  at = 8 + view.getUint32(4);
  const parts: (Part & { channel: number })[] = [];
  const spare = new Map<number, number>();
  let bpm = 0;
  let meter = 0;
  for (let t = 0; t < tracks && at + 8 <= data.byteLength; t++) {
    const end = at + 8 + view.getUint32(at + 4);
    at += 8;
    let tick = 0;
    let status = 0;
    let name = "";
    const programs = new Map<number, number>();
    const channels = new Map<number, StudioNote[]>();
    const open = new Map<number, { tick: number; velocity: number }>();
    const varint = () => {
      let value = 0;
      for (;;) {
        const b = view.getUint8(at++);
        value = (value << 7) | (b & 127);
        if (!(b & 128)) return value;
      }
    };
    while (at < end) {
      tick += varint();
      if (view.getUint8(at) & 128) status = view.getUint8(at++);
      const kind = status >> 4;
      const channel = status & 15;
      if (status === 0xff) {
        const type = view.getUint8(at++);
        const size = varint();
        if (type === 3) name = new TextDecoder().decode(new Uint8Array(data, at, size));
        if (type === 0x51 && size === 3) bpm ||= 60_000_000 / Math.max(1, (view.getUint8(at) << 16) | view.getUint16(at + 1));
        if (type === 0x58 && size >= 2) meter ||= (view.getUint8(at) * 4) / 2 ** view.getUint8(at + 1);
        at += size;
      } else if (kind === 0xf) at += varint();
      else {
        const pitch = view.getUint8(at++);
        const value = kind === 0xc || kind === 0xd ? 0 : view.getUint8(at++);
        if (kind === 0xc && !channels.has(channel)) programs.set(channel, pitch & 127);
        const key = channel * 128 + pitch;
        if (kind === 9 && value > 0) open.set(key, { tick, velocity: value / 127 });
        else if (kind === 8 || kind === 9) {
          const start = open.get(key);
          open.delete(key);
          if (start) channels.set(channel, [...(channels.get(channel) ?? []), newNote(pitch, start.tick / division, Math.max(0.05, (tick - start.tick) / division), start.velocity)]);
        }
      }
    }
    at = end;
    for (const [channel, program] of programs) if (!spare.has(channel)) spare.set(channel, program);
    for (const [channel, notes] of channels) parts.push({ name, notes, channel, drums: channel === 9, program: programs.get(channel) ?? -1 });
  }
  return { parts: parts.map(({ channel, ...part }): Part => ({ ...part, program: part.program >= 0 ? part.program : (spare.get(channel) ?? 0) })), bpm, beats: Number.isInteger(meter) && meter <= 16 ? meter : 0 };
}

export function addMidiFile(data: ArrayBuffer, fallback: string, beat: number) {
  const { parts, bpm, beats } = readMidi(data);
  if (parts.length === 0) throw new Error("There are no notes in that MIDI file");
  const ownTempo = bpm >= 20 && bpm <= 400 ? { bpm: Math.round(bpm * 100) / 100, beats } : undefined;
  const { beatsPerBar } = useStudio.getState().doc;
  for (const part of parts) {
    const last = Math.max(...part.notes.map((n) => n.start + n.length));
    const name = part.name.trim() || fallback;
    const region = newRegion({ kind: "midi", name, start: beat, length: Math.max(beatsPerBar, Math.ceil(last / beatsPerBar) * beatsPerBar), notes: part.notes, ...(ownTempo ? { ownTempo } : {}) });
    addTrack("instrument", { name, instrument: part.drums ? museKit(part.program) : museSound(part.program), regions: [region] }, "all");
  }
}

export function midiBlob(notes: StudioNote[], bpm: number) {
  const division = 480;
  const events = notes
    .flatMap((n) => [
      { tick: Math.round(n.start * division), data: [0x90, n.pitch, Math.max(1, Math.round(n.velocity * 127))], order: 1 },
      { tick: Math.round((n.start + n.length) * division), data: [0x80, n.pitch, 0], order: 0 },
    ])
    .sort((a, b) => a.tick - b.tick || a.order - b.order);
  const varint = (value: number) => {
    const out = [value & 127];
    for (let v = value >> 7; v > 0; v >>= 7) out.unshift((v & 127) | 128);
    return out;
  };
  const tempo = Math.round(60_000_000 / bpm);
  const body = [0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255];
  let last = 0;
  for (const e of events) {
    body.push(...varint(e.tick - last), ...e.data);
    last = e.tick;
  }
  body.push(0, 0xff, 0x2f, 0);
  const long = (n: number) => [(n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  return new Blob([new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, division >> 8, division & 255, 0x4d, 0x54, 0x72, 0x6b, ...long(body.length), ...body])], { type: "audio/midi" });
}
