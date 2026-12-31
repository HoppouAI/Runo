import { kitBank, museSoundById } from "@runo/shared";
import { drumBuffer, drumKits, type DrumKey } from "./drums";

type Piece = { name: string; key: DrumKey; semis: number; gain: number };

const piece = (name: string, key: DrumKey, semis = 0, gain = 1): Piece => ({ name, key, semis, gain });

const pieces: Record<number, Piece> = {
  35: piece("Low Kick", "kick", -2),
  36: piece("Kick", "kick"),
  37: piece("Side Stick", "perc", 5, 0.8),
  38: piece("Snare", "snare"),
  39: piece("Clap", "clap"),
  40: piece("Snare 2", "snare", 2),
  41: piece("Low Tom", "tom", -7),
  42: piece("Closed Hat", "hat"),
  43: piece("Floor Tom", "tom", -5),
  44: piece("Pedal Hat", "hat", -2, 0.7),
  45: piece("Mid Low Tom", "tom", -2),
  46: piece("Open Hat", "open"),
  47: piece("Mid Tom", "tom"),
  48: piece("High Tom", "tom", 3),
  49: piece("Crash", "crash"),
  50: piece("Top Tom", "tom", 6),
  51: piece("Ride", "crash", 7, 0.4),
  52: piece("China", "crash", -3),
  53: piece("Ride Bell", "crash", 11, 0.45),
  54: piece("Tambourine", "hat", 4),
  55: piece("Splash", "crash", 9, 0.8),
  56: piece("Cowbell", "perc", -3),
  57: piece("Crash 2", "crash", 2),
  59: piece("Ride 2", "crash", 6, 0.4),
  69: piece("Cabasa", "hat", 3, 0.7),
  70: piece("Maracas", "hat", 6, 0.7),
  82: piece("Shaker", "hat", 5, 0.7),
};

const other = (pitch: number) => piece("", "perc", Math.max(-12, Math.min(12, (pitch - 64) / 2)), 0.9);

const midiNames: Record<number, string> = { 58: "Vibraslap", 60: "High Bongo", 61: "Low Bongo", 62: "Muted Conga", 63: "Open Conga", 64: "Low Conga", 65: "High Timbale", 66: "Low Timbale", 67: "High Agogo", 68: "Low Agogo", 71: "Short Whistle", 72: "Long Whistle", 73: "Short Guiro", 74: "Long Guiro", 75: "Claves", 76: "High Woodblock", 77: "Low Woodblock", 78: "Muted Cuica", 79: "Open Cuica", 80: "Muted Triangle", 81: "Triangle" };

export const isOwnKit = (instrument: string) => drumKits.some((k) => k.id === instrument);
export const isKit = (instrument: string) => isOwnKit(instrument) || museSoundById(instrument)?.bank === kitBank;
export const firstKey = (instrument: string, octave: number) => (isKit(instrument) ? Math.max(0, octave - 1) : octave + 1) * 12;
export const kitPieceName = (instrument: string, pitch: number) => pieces[pitch]?.name ?? (isOwnKit(instrument) ? "" : (midiNames[pitch] ?? ""));

export function kitSample(ctx: BaseAudioContext, kit: string, pitch: number, velocity: number) {
  const { key, semis, gain } = pieces[pitch] ?? other(pitch);
  return { buffer: drumBuffer(ctx, kit, key), rate: 2 ** (semis / 12), gain: velocity * velocity * 0.85 * gain };
}
