import type { FxPreset } from "./fx-presets";

type Row = [name: string, blurb: string, ...effects: FxPreset["effects"]];
const group = (category: FxPreset["category"], rows: Row[]): FxPreset[] => rows.map(([name, blurb, ...effects]) => ({ name, blurb, category, effects }));

const hyper = group("Hyperpop and Glitchcore", [
  ["Hyperpop Lead", "High, hard tuned and shiny.", ["hypervoice", { pitch: 3, formant: 3, snap: 100, double: 45, shine: 45, crunch: 20 }], ["squash", { depth: 40, output: -4 }], ["pingpong", { mix: 14, feedback: 25 }], ["plate", { decay: 1.4, mix: 14 }], ["limiter", { drive: 1 }]],
  ["Sugar Rush", "A full octave up and sparkling.", ["hypervoice", { pitch: 12, formant: 5, snap: 100, double: 60, octave: 0, shine: 55, crunch: 10 }], ["chorus", { depth: 35, speed: 0.9, mix: 25 }], ["reverb", { size: 45, mix: 18 }], ["limiter", { drive: 0 }]],
  ["Glitchcore Vocal", "Stutters, rolls and tape stops on the beat.", ["hypervoice", { pitch: 4, formant: 3, double: 30, crunch: 25 }], ["glitch", { chance: 60, stutter: 85, roll: 45, jump: 50, tape: 30, crush: 35, crunch: 20 }], ["squash", { depth: 45, output: -4 }], ["limiter", { drive: 1 }]],
  ["System Crash", "Nearly everything breaks.", ["glitch", { size: 2, chance: 92, stutter: 100, roll: 80, reverse: 50, jump: 85, tape: 45, crush: 75, gap: 25, range: 19, speed: 75, crunch: 45, spread: 70 }], ["blowout", { drive: 20, tone: 7000, output: -9 }], ["limiter", { drive: 0 }]],
  ["Light Glitches", "A few small repeats now and then.", ["glitch", { chance: 24, stutter: 90, roll: 10, reverse: 15, jump: 20, tape: 10, crush: 10, gap: 0, range: 7, crunch: 0 }]],
  ["Blown Out 808", "Broken speakers with the low end left in.", ["blowout", { kind: 0, drive: 26, bass: 75, split: 110, tone: 5200, output: -8 }], ["limiter", { drive: 1 }]],
  ["Phone in a Blender", "Tiny, folded and angry.", ["filter", { mode: 1, cutoff: 500, resonance: 1 }], ["blowout", { kind: 2, drive: 22, bass: 0, tone: 4500, output: -8 }], ["limiter", { drive: 0 }]],
  ["Everything Louder", "Squashed until it glows.", ["squash", { depth: 75, high: 2, output: -5 }], ["blowout", { kind: 1, drive: 8, bass: 60, tone: 14000, output: -4 }], ["limiter", { drive: 1 }]],
  ["Hyper Pads", "Bright chords that pump on every beat.", ["squash", { depth: 50, output: -4 }], ["chorus", { depth: 40, speed: 0.6, mix: 35 }], ["sidechain", { amount: 90, release: 300 }], ["width", { width: 150 }]],
  ["Digital Angel", "Synth and voice at the same time.", ["synthesize", { octave: 4, unison: 7, detune: 35, cutoff: 5200, dry: 75, mix: 45, attack: 12 }], ["pingpong", { mix: 18, feedback: 35 }], ["reverb", { size: 70, mix: 30 }], ["limiter", { drive: 0 }]],
  ["Robot Pop Star", "A bright vocoder in the song key.", ["vocoder", { notes: 1, chord: 2, wave: 0, bands: 28, sharp: 60, detune: 25 }], ["squash", { depth: 35, output: -4 }], ["plate", { decay: 1.2, mix: 14 }], ["limiter", { drive: 0 }]],
  ["Chopped and Pitched", "Turns any vocal into a hook.", ["hypervoice", { pitch: 5, formant: 4, double: 0, crunch: 0 }], ["chop", { size: 4, melody: 8, rhythm: 3, gate: 75, spread: 45 }], ["pingpong", { mix: 20, feedback: 35 }], ["reverb", { size: 50, mix: 20 }], ["limiter", { drive: 0 }]],
]);

const voice = group("Voice Effects", [
  ["Broken Doll", "Small, flat and polite. Too polite.", ["doll", {}], ["compressor", { threshold: -22, ratio: 3, makeup: 3 }], ["reverb", { size: 25, mix: 8 }]],
  ["Possessed Doll", "The same voice with something much bigger under it.", ["doll", { twin: 80, double: 65, mood: 45, stutter: 45, metal: 20, digital: 18, low: 90 }], ["compressor", { threshold: -24, ratio: 4, makeup: 4 }], ["reverb", { size: 70, mix: 22 }], ["limiter", { drive: 0 }]],
  ["Music Box Doll", "Sings your melody in the song key, dark and perfectly flat.", ["doll", { mode: 1, slide: 1.5, rise: 110, stutter: 0, cut: 40, tone: 3800, metal: 15 }], ["reverb", { size: 40, mix: 14 }]],
  ["Doll Error", "Every word gets stuck.", ["doll", { stutter: 100, repeats: 5, every: 65, digital: 35, metal: 25, mood: 20 }], ["limiter", { drive: 0 }]],
  ["Vocal Chop Hook", "Chops that play a melody in your key.", ["chop", { melody: 9, rhythm: 0, fresh: 3, gate: 70 }], ["pingpong", { mix: 18 }], ["reverb", { size: 45, mix: 18 }]],
  ["Falling Chops", "Fast pieces that tumble down the scale.", ["chop", { size: 2, melody: 6, fresh: 3, gate: 85, spread: 60 }], ["reverb", { size: 60, mix: 24 }]],
  ["Classic Vocoder", "The robot voice, following your pitch.", ["vocoder", { notes: 0, chord: 1, bands: 20 }], ["compressor", { threshold: -22, ratio: 3, makeup: 4 }]],
  ["Whispering Machine", "No notes, only breath.", ["vocoder", { wave: 5, bands: 32, sharp: 60 }], ["reverb", { size: 55, mix: 24 }]],
  ["Sing a Synth", "Hum a line and hear a synth play it.", ["synthesize", { dry: 0, mix: 100 }], ["delay", { mix: 14 }]],
  ["Hum a Bass", "A deep square bass from your voice.", ["synthesize", { wave: 1, octave: 1, unison: 1, detune: 0, sub: 60, cutoff: 500, open: 50, drive: 25 }], ["limiter", { drive: 0 }]],
  ["Pulled Backwards", "Reverse reverb before every line.", ["riser", { length: 2, size: 80 }], ["plate", { decay: 1.8, mix: 14 }]],
  ["Big Riser", "Two bars of rising pitch into the first word.", ["riser", { length: 3, rise: 12, build: 70, open: 85, gap: 1500, level: -2 }], ["reverb", { size: 50, mix: 16 }]],
]);

const backing = group("Backing and Adlibs", [
  ["Choir in Key", "Third, fifth and octaves that fit the song.", ["harmonizer", { v1: 7, v2: 9, v3: 1, v4: 11, g1: 70, g2: 60, g3: 45, g4: 35, human: 45 }], ["reverb", { size: 65, mix: 26 }]],
  ["One Third Up", "The classic single harmony.", ["harmonizer", { v1: 7, v2: 0, g1: 75 }]],
]);

export const hyperPresets: FxPreset[] = [...hyper, ...voice, ...backing];
