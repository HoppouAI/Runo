import { create } from "zustand";
import { peakStep, type Peaks } from "./peaks";

export type LivePiece = { at: number; buffer: AudioBuffer };
export type LiveStem = { frames: number; rate: number; filled: number; pieces: LivePiece[]; peaks: Peaks; hear: Set<(piece: LivePiece) => void> };

const stems = new Map<string, LiveStem>();

export const useLive = create<{ filled: Record<string, number> }>(() => ({ filled: {} }));

export const liveStem = (id: string) => stems.get(id) ?? null;

function widen({ min, max }: Peaks, at: number, buffer: AudioBuffer) {
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let k = 0; k < data.length; k++) {
      const i = Math.floor((at + k) / peakStep);
      const x = data[k] as number;
      if (x < (min[i] as number)) min[i] = x;
      else if (x > (max[i] as number)) max[i] = x;
    }
  }
}

export function addPiece(id: string, seconds: number, buffer: AudioBuffer) {
  const rate = buffer.sampleRate;
  let stem = stems.get(id);
  const fresh = !stem;
  if (!stem) {
    const frames = Math.max(1, Math.round(seconds * rate));
    const count = Math.ceil(frames / peakStep);
    stem = { frames, rate, filled: 0, pieces: [], peaks: { min: new Float32Array(count), max: new Float32Array(count) }, hear: new Set() };
    stems.set(id, stem);
  }
  const piece = { at: stem.filled, buffer };
  stem.pieces.push(piece);
  widen(stem.peaks, piece.at, buffer);
  stem.filled += buffer.length;
  for (const hear of [...stem.hear]) hear(piece);
  const filled = stem.filled / rate;
  useLive.setState((s) => ({ filled: { ...s.filled, [id]: filled } }));
  return fresh;
}

export function wholeStem(id: string): { buffer: AudioBuffer; peaks: Peaks } | null {
  const stem = stems.get(id);
  if (!stem || stem.filled !== stem.frames) return null;
  const buffer = new AudioBuffer({ numberOfChannels: 2, length: stem.frames, sampleRate: stem.rate });
  for (const { at, buffer: piece } of stem.pieces) for (let c = 0; c < 2; c++) buffer.copyToChannel(piece.getChannelData(Math.min(c, piece.numberOfChannels - 1)), c, at);
  return { buffer, peaks: stem.peaks };
}

export function dropLive(ids?: string[]) {
  for (const id of ids ?? [...stems.keys()]) stems.delete(id);
  useLive.setState((s) => ({ filled: Object.fromEntries(Object.entries(s.filled).filter(([id]) => stems.has(id))) }));
}
