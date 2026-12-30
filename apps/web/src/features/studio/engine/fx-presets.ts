import { studioPresetGroups, type StudioPresetGroup } from "@runo/shared";
import { hyperPresets } from "./fx-presets-hyper";

export type FxPreset = {
  name: string;
  blurb: string;
  category: StudioPresetGroup;
  effects: [string, Record<string, number>?][];
};

type Row = [name: string, blurb: string, ...effects: FxPreset["effects"]];
const group = (category: FxPreset["category"], rows: Row[]): FxPreset[] => rows.map(([name, blurb, ...effects]) => ({ name, blurb, category, effects }));

const lead = group("Lead Vocals", [
  ["Clear Lead", "Clean, bright and up front.", ["gate", { threshold: -52 }], ["eq3", { cut: 90, low: -1.5, mid: -2, sweep: 380, high: 2.5 }], ["compressor", { threshold: -24, ratio: 3.5, attack: 6, release: 120, makeup: 8 }], ["deess"], ["plate", { mix: 14, decay: 1.4 }]],
  ["Soft and Close", "Quiet and intimate.", ["eq3", { cut: 70, low: 1.5, high: 3.5 }], ["compressor", { threshold: -30, ratio: 3, attack: 10, release: 180, makeup: 11 }], ["deess", { amount: 70 }], ["plate", { mix: 18, decay: 2.2, tone: 55 }]],
  ["Dreamy", "Floating in a long shimmer.", ["eq3", { cut: 140, high: 2 }], ["even"], ["chorus", { mix: 22, depth: 30 }], ["pingpong", { mix: 22, feedback: 35 }], ["shimmer", { mix: 32, size: 60 }]],
  ["Radio Ready", "Polished pop with a small echo.", ["gate", { threshold: -50 }], ["eq3", { cut: 100, low: -2, mid: -2, sweep: 450, high: 3 }], ["compressor", { threshold: -26, ratio: 4, attack: 5, release: 110, makeup: 9.5 }], ["deess"], ["warmth", { amount: 20 }], ["delay", { time: 4, feedback: 18, tone: 3500, mix: 10 }], ["plate", { decay: 1.5, mix: 14 }]],
  ["Dry Booth", "Only cleaned up, no echo or reverb.", ["gate", { threshold: -50 }], ["eq3", { cut: 85, low: -1, mid: -1.5, sweep: 420, high: 1.5 }], ["compressor", { threshold: -23, ratio: 3, attack: 8, release: 130, makeup: 7.5 }], ["deess", { amount: 55 }]],
  ["Slow Ballad", "Long smooth plate behind the voice.", ["eq3", { cut: 80, low: 1, high: 2 }], ["compressor", { threshold: -25, ratio: 2.5, attack: 15, release: 220, makeup: 6 }], ["deess"], ["plate", { decay: 2.8, pre: 60, tone: 65, mix: 26 }]],
  ["Silk Sheets", "Smooth R&B with a light double.", ["eq3", { cut: 90, mid: -1.5, sweep: 600, high: 3 }], ["compressor", { threshold: -28, ratio: 3, attack: 15, release: 200, makeup: 10 }], ["deess", { amount: 70 }], ["doubler", { amount: 25, spread: 60 }], ["delay", { time: 3, feedback: 25, tone: 2800, mix: 12 }], ["plate", { decay: 2, mix: 16 }]],
  ["Breath and Air", "Light, airy and soft on top.", ["eq3", { cut: 120, low: -1.5 }], ["air", { amount: 60 }], ["compressor", { threshold: -27, ratio: 3, attack: 8, release: 160, makeup: 9.5 }], ["deess", { amount: 75 }], ["reverb", { size: 35, tone: 75, mix: 14 }]],
  ["Stadium Singer", "Big echo, big hall.", ["eq3", { cut: 130, low: -2, high: 3.5 }], ["compressor", { threshold: -28, ratio: 5, attack: 5, release: 120, makeup: 11.5 }], ["deess"], ["delay", { time: 4, feedback: 35, tone: 4000, mix: 18 }], ["reverb", { size: 80, pre: 40, mix: 26 }]],
  ["Sugar Pop", "Very bright, thin and doubled.", ["eq3", { cut: 160, low: -3, high: 5 }], ["compressor", { threshold: -28, ratio: 5, attack: 3, release: 80, makeup: 12 }], ["deess", { amount: 75 }], ["doubler", { amount: 35, spread: 70 }], ["plate", { decay: 1.1, tone: 85, mix: 10 }]],
  ["Bedroom Indie", "Warm, a bit dull, with tape echo.", ["eq3", { cut: 100, mid: 2, sweep: 1800, high: -2 }], ["warmth", { amount: 45 }], ["even", { amount: 45 }], ["tapeecho", { time: 3, feedback: 30, wear: 50, mix: 16 }], ["roomy", { amount: 25 }]],
  ["Rock Edge", "Gritty and pushed forward.", ["gate", { threshold: -46 }], ["compressor", { threshold: -28, ratio: 6, attack: 4, release: 90, makeup: 6 }], ["drive", { drive: 28, tone: 5200, level: -6.5, mix: 45 }], ["eq3", { cut: 120, mid: 2.5, sweep: 2600, high: 1 }], ["deess"], ["slap", { amount: 25 }]],
  ["Front Porch", "Natural folk voice in a small room.", ["eq3", { cut: 70, low: 1, high: 1 }], ["compressor", { threshold: -20, ratio: 2.5, attack: 15, release: 180, makeup: 3.5 }], ["roomy", { amount: 18 }]],
  ["Nashville Shine", "Crisp country lead with a short slap.", ["eq3", { cut: 90, mid: 1.5, sweep: 3000, high: 3 }], ["compressor", { threshold: -25, ratio: 4, attack: 7, release: 120, makeup: 9 }], ["deess"], ["slap", { amount: 28 }], ["plate", { decay: 1.6, mix: 12 }]],
  ["Midnight Latin", "Bright and rhythmic, echo in time.", ["gate", { threshold: -50 }], ["eq3", { cut: 110, low: -2, mid: -1.5, sweep: 500, high: 3.5 }], ["compressor", { threshold: -28, ratio: 5, attack: 4, release: 90, makeup: 12 }], ["deess", { amount: 70 }], ["delay", { time: 3, feedback: 28, tone: 3600, mix: 15 }], ["reverb", { size: 45, mix: 15 }]],
  ["Golden Hour", "Afro pop glow with movement.", ["eq3", { cut: 100, low: -1, high: 2.5 }], ["compressor", { threshold: -26, ratio: 3.5, attack: 8, release: 130, makeup: 9.5 }], ["deess"], ["chorus", { depth: 30, speed: 0.6, mix: 15 }], ["pingpong", { left: 3, right: 4, feedback: 28, tone: 4500, mix: 14 }], ["plate", { decay: 1.8, mix: 15 }]],
  ["Sunday Service", "Wide praise vocal with a soft shimmer.", ["eq3", { cut: 110, high: 2 }], ["compressor", { threshold: -27, ratio: 3, attack: 10, release: 180, makeup: 7.5 }], ["deess"], ["pingpong", { left: 4, right: 4, feedback: 30, tone: 3800, mix: 14 }], ["shimmer", { size: 65, shimmer: 30, mix: 20 }]],
  ["Late Set Jazz", "Close mic, warm tube, small club.", ["eq3", { cut: 60, low: 1.5, high: -0.5 }], ["warmth", { amount: 35 }], ["compressor", { threshold: -20, ratio: 2, attack: 20, release: 220, makeup: 2.5 }], ["roomy", { amount: 22 }]],
  ["Old Soul", "Round sixties tone with a dark plate.", ["eq3", { cut: 100, mid: 2, sweep: 900, high: -2 }], ["warmth", { amount: 65 }], ["compressor", { threshold: -24, ratio: 4, attack: 12, release: 180, makeup: 6 }], ["plate", { decay: 1.8, tone: 45, mix: 22 }]],
  ["Hushed", "Lifts a whisper until it is right in your ear.", ["eq3", { cut: 110, low: 1, high: 2.5 }], ["compressor", { threshold: -36, ratio: 4, attack: 3, release: 140, makeup: 16 }], ["deess", { amount: 80, threshold: -38 }], ["plate", { decay: 1.2, mix: 8 }], ["limiter", { drive: 0, ceiling: -3 }]],
]);

const rap = group("Rap", [
  ["Rap Upfront", "Dry, tight and loud.", ["gate", { threshold: -48 }], ["eq3", { cut: 100, low: -2, mid: 2.5, sweep: 3200, high: 2 }], ["compressor", { threshold: -28, ratio: 6, attack: 3, release: 80, makeup: 12 }], ["deess", { amount: 75 }], ["warmth", { amount: 30 }], ["slap", { amount: 10 }]],
  ["Trap Lead", "Bright, hard and a little wet.", ["gate", { threshold: -46 }], ["eq3", { cut: 110, low: -3, mid: -2.5, sweep: 500, high: 4 }], ["compressor", { threshold: -30, ratio: 8, attack: 2, release: 60, makeup: 15.5 }], ["deess", { amount: 70 }], ["delay", { time: 4, feedback: 22, tone: 3000, mix: 11 }], ["reverb", { size: 30, mix: 11 }]],
  ["Melodic Haze", "For sung rap with pitch correction on.", ["gate", { threshold: -48 }], ["eq3", { cut: 120, low: -2, mid: -2, sweep: 450, high: 3.5 }], ["compressor", { threshold: -29, ratio: 6, attack: 3, release: 80, makeup: 13 }], ["deess", { amount: 70 }], ["chorus", { depth: 30, speed: 0.5, mix: 18 }], ["delay", { time: 4, feedback: 30, tone: 3200, mix: 17 }], ["reverb", { size: 65, mix: 22 }]],
  ["Boom Bap Booth", "Thick, warm and almost dry.", ["gate", { threshold: -48 }], ["eq3", { cut: 90, low: 1, mid: 2, sweep: 1800, high: 0.5 }], ["warmth", { amount: 45 }], ["compressor", { threshold: -26, ratio: 5, attack: 6, release: 100, makeup: 9 }], ["roomy", { amount: 14 }]],
  ["Drill Dry", "No space at all, every word in front.", ["gate", { threshold: -42, release: 90 }], ["eq3", { cut: 120, low: -2, mid: 3, sweep: 2800, high: 1.5 }], ["compressor", { threshold: -30, ratio: 10, attack: 1.5, release: 60, makeup: 13.5 }], ["deess", { amount: 75 }], ["limiter", { drive: 1 }]],
  ["Rage Lead", "Driven top end and quick echoes.", ["gate", { threshold: -45 }], ["eq3", { cut: 130, low: -3, high: 4 }], ["drive", { drive: 32, tone: 7500, level: -4, mix: 35 }], ["compressor", { threshold: -28, ratio: 8, attack: 2, release: 60, makeup: 12 }], ["deess", { amount: 75 }], ["delay", { time: 2, feedback: 25, tone: 4000, mix: 13 }], ["reverb", { size: 50, mix: 16 }]],
  ["Cloud Nine", "Soft, high and drifting.", ["eq3", { cut: 150, low: -3, high: 3 }], ["compressor", { threshold: -28, ratio: 5, attack: 4, release: 90, makeup: 12 }], ["deess", { amount: 70 }], ["pingpong", { left: 3, right: 4, feedback: 35, tone: 4200, mix: 18 }], ["shimmer", { size: 60, shimmer: 35, mix: 20 }]],
  ["Basement Tape", "Dull, crunchy and close.", ["gate", { threshold: -44 }], ["filter", { mode: 0, cutoff: 6500, resonance: 0.7 }], ["warmth", { amount: 60 }], ["compressor", { threshold: -28, ratio: 6, attack: 4, release: 90, makeup: 10 }], ["roomy", { amount: 28 }]],
  ["Double Time", "Keeps fast words clear.", ["gate", { threshold: -45, attack: 1, release: 60 }], ["eq3", { cut: 130, low: -3, mid: 2.5, sweep: 3600, high: 2.5 }], ["compressor", { threshold: -30, ratio: 7, attack: 1, release: 40, makeup: 14.5 }], ["deess", { amount: 65 }]],
  ["Late Drive", "Dark, low lit verse with tape echo.", ["gate", { threshold: -48 }], ["eq3", { cut: 80, low: 1.5, mid: -1.5, sweep: 700, high: -1.5 }], ["compressor", { threshold: -27, ratio: 5, attack: 5, release: 110, makeup: 11.5 }], ["deess"], ["tapeecho", { time: 4, feedback: 32, wear: 45, mix: 14 }], ["plate", { decay: 1.6, tone: 35, mix: 14 }]],
  ["Blown Mic", "Clipped on purpose.", ["gate", { threshold: -42 }], ["eq3", { cut: 140, mid: 3, sweep: 1600 }], ["drive", { drive: 72, tone: 5000, level: -16.5 }], ["crush", { bits: 10, rate: 25, mix: 30 }], ["limiter", { drive: 0 }]],
  ["Hook Lift", "Wider and wetter than the verse.", ["gate", { threshold: -48 }], ["eq3", { cut: 130, low: -2, high: 3.5 }], ["compressor", { threshold: -28, ratio: 6, attack: 3, release: 80, makeup: 12.5 }], ["deess", { amount: 70 }], ["doubler", { amount: 55, spread: 85 }], ["pingpong", { left: 2, right: 4, feedback: 25, tone: 4500, mix: 14 }], ["reverb", { size: 45, mix: 16 }]],
  ["Storyteller", "Even and easy to follow.", ["gate", { threshold: -52 }], ["eq3", { cut: 85, mid: 1.5, sweep: 2400, high: 1 }], ["compressor", { threshold: -24, ratio: 3, attack: 8, release: 140, makeup: 7.5 }], ["deess", { amount: 55 }], ["plate", { decay: 1, mix: 7 }]],
  ["Club Verse", "Dense and loud over a busy beat.", ["gate", { threshold: -46 }], ["eq3", { cut: 120, low: -2, mid: 2, sweep: 3000, high: 2 }], ["compressor", { threshold: -28, ratio: 6, attack: 2, release: 70, makeup: 9 }], ["multiband", { low: 30, mid: 45, high: 45 }], ["deess", { amount: 70 }], ["delay", { time: 2, feedback: 15, tone: 3000, mix: 9 }]],
]);

const backing = group("Backing and Adlibs", [
  ["Big Chorus", "Doubled and wide.", ["eq3", { cut: 120, high: 3 }], ["compressor", { threshold: -26, ratio: 4, makeup: 9 }], ["deess"], ["doubler", { amount: 60, spread: 80 }], ["reverb", { size: 45, mix: 24, tone: 70 }]],
  ["Wide Stack", "Spreads layered takes to the sides.", ["eq3", { cut: 180, low: -4, high: 2 }], ["compressor", { threshold: -31, ratio: 6, attack: 3, release: 90, makeup: 13 }], ["deess", { amount: 80 }], ["doubler", { amount: 80, spread: 100 }], ["reverb", { size: 45, mix: 18 }]],
  ["Behind the Lead", "Stays out of the way of the main voice.", ["eq3", { cut: 200, low: -4, mid: -3, sweep: 2600, high: -2 }], ["compressor", { threshold: -30, ratio: 5, attack: 4, release: 120, makeup: 11 }], ["deess", { amount: 80 }], ["width", { width: 160 }], ["reverb", { size: 60, mix: 28 }]],
  ["Adlib Throw", "Bounces off to both sides.", ["gate", { threshold: -44 }], ["eq3", { cut: 250, low: -5, high: 2 }], ["compressor", { threshold: -30, ratio: 8, attack: 2, release: 70, makeup: 13.5 }], ["pingpong", { left: 4, right: 4, feedback: 45, tone: 3800, mix: 38 }], ["reverb", { size: 55, mix: 18 }]],
  ["Phone Adlibs", "Thin and crunchy with an echo.", ["gate", { threshold: -42 }], ["filter", { mode: 1, cutoff: 520, resonance: 0.8 }], ["filter", { mode: 0, cutoff: 3200, resonance: 0.8 }], ["drive", { drive: 30, tone: 4000, level: -12.5 }], ["pingpong", { left: 2, right: 4, feedback: 30, tone: 3000, mix: 24 }]],
  ["Muffled Adlibs", "Like they come from the back of the room.", ["gate", { threshold: -44 }], ["filter", { mode: 0, cutoff: 1100, resonance: 1.2 }], ["compressor", { threshold: -32, ratio: 6, makeup: 12.5 }], ["chorus", { depth: 40, speed: 0.4, mix: 30 }], ["reverb", { size: 60, tone: 30, mix: 32 }]],
  ["Choir Loft", "Turns a few voices into many.", ["eq3", { cut: 150, low: -2, high: 1 }], ["even", { amount: 60 }], ["doubler", { amount: 70, spread: 90 }], ["chorus", { depth: 45, speed: 0.3, mix: 40 }], ["reverb", { size: 85, pre: 40, tone: 55, mix: 38 }]],
  ["Octave Under", "A second voice one octave down.", ["gate", { threshold: -46 }], ["octaver", { down: 55, up: 0, dry: 85 }], ["eq3", { cut: 60, mid: -2, sweep: 350, high: 2 }], ["compressor", { threshold: -28, ratio: 5, makeup: 12 }], ["plate", { decay: 1.4, mix: 12 }]],
  ["High Harmony", "Adds the octave above.", ["gate", { threshold: -46 }], ["pitch", { semitones: 12, mix: 45 }], ["eq3", { cut: 180, high: -1.5 }], ["compressor", { threshold: -28, ratio: 5, makeup: 13 }], ["deess", { amount: 80 }], ["reverb", { size: 50, mix: 24 }]],
  ["Fifth Above", "Adds a harmony seven steps up.", ["gate", { threshold: -46 }], ["pitch", { semitones: 7, mix: 38 }], ["eq3", { cut: 160, low: -2 }], ["compressor", { threshold: -28, ratio: 5, makeup: 13 }], ["deess", { amount: 70 }], ["plate", { decay: 1.8, mix: 20 }]],
  ["Whisper Layer", "Breath and texture under a lead.", ["gate", { threshold: -56 }], ["eq3", { cut: 300, low: -6 }], ["air", { amount: 65 }], ["compressor", { threshold: -36, ratio: 6, attack: 2, makeup: 16 }], ["deess", { amount: 60 }], ["doubler", { amount: 60, spread: 100 }], ["reverb", { size: 40, mix: 18 }]],
  ["Gang Shout", "A crowd yelling the hook.", ["eq3", { cut: 160, mid: 3, sweep: 2000 }], ["drive", { drive: 22, tone: 5000, level: -3, mix: 40 }], ["compressor", { threshold: -30, ratio: 8, attack: 3, release: 80, makeup: 9.5 }], ["doubler", { amount: 90, spread: 100 }], ["roomy", { amount: 42 }]],
  ["Ghost Notes", "Pale voices that fade in and out.", ["eq3", { cut: 300, low: -6, high: 2 }], ["tremolo", { time: 4, depth: 45 }], ["pingpong", { left: 5, right: 4, feedback: 45, tone: 3500, mix: 25 }], ["shimmer", { size: 80, shimmer: 55, mix: 42 }]],
  ["Side Swing", "Moves left and right with the beat.", ["gate", { threshold: -46 }], ["eq3", { cut: 180, low: -3, high: 2 }], ["compressor", { threshold: -30, ratio: 6, makeup: 11.5 }], ["autopan", { time: 6, depth: 85 }], ["delay", { time: 3, feedback: 25, mix: 14 }]],
  ["Far Away", "Mostly reverb, hardly any voice.", ["eq3", { cut: 200, low: -4, high: -5 }], ["compressor", { threshold: -28, ratio: 4, makeup: 6 }], ["reverb", { size: 85, pre: 0, tone: 40, mix: 62 }]],
]);

const voice = group("Voice Effects", [
  ["Phone Call", "Small, thin and crunchy.", ["filter", { mode: 2, cutoff: 1500, resonance: 0.6 }], ["drive", { drive: 45, tone: 3400, level: -11.5 }]],
  ["Old Radio", "Warm, narrow and worn.", ["eq3", { cut: 260, high: -9, mid: 4, sweep: 1400 }], ["crush", { bits: 10, rate: 55, mix: 45 }], ["warmth", { amount: 80 }], ["width", { width: 0 }], ["gain", { gain: -3 }]],
  ["Monster", "Pitched down and mean.", ["pitch", { semitones: -7, mix: 100 }], ["drive", { drive: 30, level: -9.5 }], ["reverb", { size: 55, mix: 25, tone: 35 }]],
  ["Megaphone", "Loud and honky, outside.", ["filter", { mode: 1, cutoff: 600, resonance: 0.9 }], ["compressor", { threshold: -34, ratio: 12, attack: 1, release: 60, makeup: 8 }], ["drive", { drive: 70, tone: 3200, level: -10 }], ["slap", { amount: 18 }]],
  ["Voice Memo", "Recorded on a phone, played back in mono.", ["filter", { mode: 1, cutoff: 200, resonance: 0.7 }], ["filter", { mode: 0, cutoff: 5200, resonance: 0.8 }], ["compressor", { threshold: -32, ratio: 8, attack: 2, release: 120, makeup: 15 }], ["width", { width: 0 }], ["limiter", { drive: 0, ceiling: -3 }]],
  ["Walkie Talkie", "Narrow, broken and buzzing.", ["gate", { threshold: -40, release: 60 }], ["filter", { mode: 2, cutoff: 1700, resonance: 1.2 }], ["crush", { bits: 7, rate: 45, mix: 80 }], ["drive", { drive: 40, tone: 4000, level: -9.5 }]],
  ["Android", "Metal voice, no emotion.", ["compressor", { threshold: -30, ratio: 8, makeup: 12.5 }], ["flanger", { depth: 20, speed: 0.05, feedback: 82, mix: 60 }], ["crush", { bits: 9, rate: 30, mix: 50 }], ["eq3", { cut: 180, high: 2 }]],
  ["Helium", "Small and squeaky.", ["pitch", { semitones: 8, mix: 100 }], ["eq3", { cut: 200, high: -1 }], ["compressor", { threshold: -26, ratio: 4, makeup: 10 }]],
  ["Demon Choir", "Your voice with something lower behind it.", ["pitch", { semitones: -12, mix: 55 }], ["chorus", { depth: 60, speed: 0.3, mix: 40 }], ["drive", { drive: 25, tone: 3500, level: -10, mix: 50 }], ["reverb", { size: 85, tone: 25, mix: 35 }]],
  ["Alien Signal", "Wobbling and swirling.", ["vibrato", { depth: 30, speed: 7 }], ["phaser", { depth: 90, speed: 0.6, feedback: 70, mix: 60 }], ["pingpong", { left: 1, right: 2, feedback: 40, mix: 28 }]],
  ["Dream Scene", "A memory from long ago.", ["eq3", { cut: 180, high: -1.5 }], ["chorus", { depth: 55, speed: 0.4, mix: 40 }], ["tapeecho", { time: 4, feedback: 45, wear: 60, mix: 22 }], ["shimmer", { size: 80, shimmer: 40, mix: 32 }]],
  ["Next Door", "Heard through the wall.", ["filter", { mode: 0, cutoff: 480, resonance: 0.8 }], ["roomy", { amount: 40 }], ["gain", { gain: 4 }]],
  ["Gramophone", "A hundred years old.", ["filter", { mode: 1, cutoff: 350, resonance: 0.8 }], ["filter", { mode: 0, cutoff: 3000, resonance: 1.1 }], ["vibrato", { depth: 9, speed: 0.6 }], ["warmth", { amount: 90 }], ["crush", { bits: 11, rate: 40, mix: 35 }], ["width", { width: 0 }], ["gain", { gain: -3 }]],
  ["Canyon", "Long echoes that slowly disappear.", ["eq3", { cut: 150 }], ["delay", { time: 6, feedback: 58, tone: 2500, mix: 38 }], ["reverb", { size: 85, mix: 24 }]],
  ["Rockabilly", "One hard slapback.", ["compressor", { threshold: -25, ratio: 4, makeup: 5.5 }], ["eq3", { cut: 110, mid: 2, sweep: 1500, high: 1 }], ["warmth", { amount: 35 }], ["slap", { amount: 72 }]],
  ["Dub Plate", "Tape echoes that keep feeding back.", ["eq3", { cut: 140, high: -1 }], ["tapeecho", { time: 3, feedback: 72, wear: 70, mix: 38 }], ["filter", { mode: 1, cutoff: 180, resonance: 0.7 }], ["reverb", { size: 45, tone: 45, mix: 20 }]],
  ["Lava Lamp", "Slow psychedelic swirl.", ["phaser", { depth: 75, speed: 0.2, feedback: 40, mix: 40 }], ["chorus", { depth: 50, speed: 0.5, mix: 30 }], ["autopan", { time: 7, depth: 45 }], ["delay", { time: 5, feedback: 30, tone: 3500, mix: 18 }]],
  ["Ring Announcer", "Deep, loud and echoing around an arena.", ["eq3", { cut: 70, low: 4, high: 2 }], ["compressor", { threshold: -28, ratio: 8, attack: 3, release: 90, makeup: 12 }], ["delay", { time: 2, feedback: 30, tone: 2800, mix: 18 }], ["reverb", { size: 85, mix: 26 }]],
  ["Bad Connection", "Drops out and falls apart.", ["crush", { bits: 6, rate: 45, mix: 65 }], ["chopper", { pattern: 3, depth: 85 }], ["pingpong", { left: 0, right: 2, feedback: 30, mix: 20 }]],
]);

const guitar = group("Guitar", [
  ["Sparkling Clean", "Glassy electric guitar.", ["compressor", { threshold: -24, ratio: 3, makeup: 4 }], ["amp", { model: 0, gain: 30, treble: 3, level: -7 }], ["chorus", { mix: 30 }], ["reverb", { mix: 22 }]],
  ["Bar Band Crunch", "Edge of breakup.", ["amp", { model: 1, gain: 50, middle: 2, level: -13 }], ["roomy", { amount: 25 }]],
  ["Solo Lead", "Singing sustain with an echo.", ["amp", { model: 2, gain: 65, middle: 4, level: -15 }], ["delay", { time: 4, feedback: 30, mix: 24 }], ["reverb", { mix: 18 }]],
  ["Heavy Rhythm", "Tight and scooped.", ["gate", { threshold: -44, release: 60 }], ["amp", { model: 3, gain: 70, bass: 3, treble: 2, level: -16 }]],
  ["Campfire", "Acoustic, natural and close.", ["eq3", { cut: 80, low: -1.5, high: 2.5 }], ["compressor", { threshold: -20, ratio: 2.5, attack: 18, release: 180, makeup: 4.5 }], ["roomy", { amount: 18 }]],
  ["Wide Strums", "Acoustic rhythm on both sides.", ["eq3", { cut: 120, low: -3, high: 3 }], ["compressor", { threshold: -23, ratio: 3, attack: 14, makeup: 6.5 }], ["doubler", { amount: 45, spread: 100 }], ["plate", { decay: 1.3, mix: 12 }]],
  ["Fingerpicked", "Every note the same level, soft hall.", ["eq3", { cut: 70, mid: -1.5, sweep: 350, high: 2 }], ["compressor", { threshold: -28, ratio: 3, attack: 12, release: 160, makeup: 10 }], ["reverb", { size: 45, tone: 65, mix: 18 }]],
  ["Surf Wax", "Drippy reverb and a fast tremolo.", ["amp", { model: 0, gain: 28, bass: -2, treble: 3, level: -9.5 }], ["tremolo", { time: 2, depth: 35 }], ["reverb", { size: 35, tone: 85, pre: 5, mix: 36 }]],
  ["Smoky Corner", "Dark hollow body for jazz.", ["compressor", { threshold: -24, ratio: 2.5, attack: 15, makeup: 3 }], ["amp", { model: 0, gain: 22, bass: 2, middle: 2, treble: -6, level: -5 }], ["reverb", { size: 30, tone: 40, mix: 14 }]],
  ["Blues Bender", "Breaks up when you dig in.", ["amp", { model: 1, gain: 42, bass: 1, middle: 4, level: -13.5 }], ["warmth", { amount: 25 }], ["plate", { decay: 1.3, tone: 55, mix: 14 }]],
  ["Garage Fuzz", "Ragged and loud.", ["fuzz", { fuzz: 65, tone: 3800, level: -16 }], ["amp", { model: 1, gain: 32, middle: 2, level: -15 }], ["roomy", { amount: 30 }]],
  ["Wall of Haze", "Fuzz drowned in chorus and reverb.", ["fuzz", { fuzz: 40, tone: 3000, level: -20.5 }], ["chorus", { depth: 65, speed: 0.5, mix: 50 }], ["delay", { time: 4, feedback: 45, tone: 3500, mix: 28 }], ["reverb", { size: 90, tone: 55, mix: 45 }]],
  ["Arena Power", "Big chords, doubled.", ["gate", { threshold: -46 }], ["amp", { model: 2, gain: 58, bass: 2, treble: 2, level: -14.5 }], ["doubler", { amount: 55, spread: 100 }], ["reverb", { size: 60, mix: 16 }]],
  ["Down Tuned", "Modern metal, very tight.", ["gate", { threshold: -40, attack: 0.5, release: 50 }], ["eq3", { cut: 100, mid: 2, sweep: 900 }], ["amp", { model: 3, gain: 85, bass: 2, middle: -2, treble: 3, level: -16.5 }]],
  ["Three Chords", "Fast punk rhythm.", ["gate", { threshold: -45, release: 70 }], ["amp", { model: 2, gain: 50, bass: -1, middle: 4, treble: 2, level: -14.5 }], ["roomy", { amount: 16 }]],
  ["Slow Swirl", "Clean with a slow phaser and echo.", ["amp", { model: 0, gain: 30, level: -9.5 }], ["phaser", { depth: 70, speed: 0.18, feedback: 35, mix: 50 }], ["delay", { time: 3, feedback: 32, tone: 4000, mix: 20 }], ["reverb", { size: 50, mix: 18 }]],
  ["Eighties Clean", "Compressed and chorused.", ["compressor", { threshold: -28, ratio: 5, attack: 8, makeup: 6 }], ["amp", { model: 0, gain: 22, treble: 4, level: -5 }], ["chorus", { depth: 60, speed: 0.9, mix: 50 }], ["plate", { decay: 1.8, mix: 18 }]],
  ["Slow Swells", "Clean guitar that turns into a pad.", ["compressor", { threshold: -30, ratio: 5, makeup: 6 }], ["amp", { model: 0, gain: 25 }], ["pingpong", { left: 5, right: 4, feedback: 55, tone: 3800, mix: 38 }], ["shimmer", { size: 85, shimmer: 40, mix: 42 }]],
  ["Funk Chops", "Short, bright and squeezed.", ["gate", { threshold: -42, release: 50 }], ["compressor", { threshold: -30, ratio: 6, attack: 12, release: 70, makeup: 7 }], ["amp", { model: 0, gain: 25, bass: -4, treble: 4 }], ["phaser", { depth: 45, speed: 0.5, mix: 25 }]],
  ["Offbeat Skank", "Thin reggae chords with tape echo.", ["amp", { model: 0, gain: 25, bass: -5, middle: 3, level: -10.5 }], ["tapeecho", { time: 3, feedback: 38, wear: 45, mix: 20 }], ["reverb", { size: 30, tone: 75, mix: 18 }]],
  ["Desert Slide", "Dusty slide with a long tail.", ["amp", { model: 1, gain: 45, middle: 3, level: -13.5 }], ["tapeecho", { time: 4, feedback: 35, wear: 55, mix: 22 }], ["reverb", { size: 75, tone: 50, mix: 26 }]],
  ["Worn Cassette", "Lofi guitar loop.", ["filter", { mode: 0, cutoff: 3800, resonance: 0.8 }], ["warmth", { amount: 70 }], ["vibrato", { depth: 16, speed: 0.8 }], ["roomy", { amount: 22 }]],
]);

const bass = group("Bass", [
  ["Solid Bass", "Even and full.", ["compressor", { threshold: -26, ratio: 5, attack: 18, makeup: 6 }], ["weight", { amount: 45 }], ["warmth", { amount: 35 }]],
  ["Fuzz Bass", "Huge and buzzing.", ["octaver", { down: 40, up: 0 }], ["fuzz", { fuzz: 55, tone: 2600, level: -17 }], ["limiter", { drive: 0 }]],
  ["Round Fingers", "Soft attack, warm low end.", ["eq3", { cut: 30, low: 2, high: -4 }], ["compressor", { threshold: -24, ratio: 4, attack: 25, release: 160, makeup: 6.5 }], ["warmth", { amount: 25 }]],
  ["Pick Attack", "Clear click on every note.", ["eq3", { cut: 40, mid: 3, sweep: 1800, high: 2 }], ["compressor", { threshold: -26, ratio: 6, attack: 12, release: 90, makeup: 6 }], ["drive", { drive: 22, tone: 4000, level: -3, mix: 35 }]],
  ["Thumb and Pop", "Scooped and snappy slap.", ["compressor", { threshold: -26, ratio: 5, attack: 8, release: 80, makeup: 8 }], ["graphic", { b60: 3, b400: -4, b2500: 3, b6000: 3 }], ["limiter", { drive: 1 }]],
  ["Flatwounds", "Old studio thump.", ["filter", { mode: 0, cutoff: 1800, resonance: 0.7 }], ["eq3", { cut: 35, low: 2, mid: 2, sweep: 500 }], ["compressor", { threshold: -24, ratio: 4, attack: 20, makeup: 6 }], ["warmth", { amount: 45 }]],
  ["Only Sub", "Keeps just the deepest part.", ["filter", { mode: 0, cutoff: 130, resonance: 0.7 }], ["compressor", { threshold: -26, ratio: 6, attack: 15, makeup: 7.5 }], ["limiter", { drive: 2 }]],
  ["808 Grit", "Makes an 808 audible on small speakers.", ["drive", { drive: 48, tone: 2800, level: -17, mix: 45 }], ["weight", { amount: 20 }], ["limiter", { drive: 0 }]],
  ["Synth Bass Glue", "Dense, centered and steady.", ["multiband", { low: 55, mid: 45, high: 30, gain: -1 }], ["warmth", { amount: 40 }], ["width", { width: 0 }], ["limiter", { drive: 0 }]],
  ["Low End Metal", "Grinding and tight.", ["gate", { threshold: -44, release: 70 }], ["compressor", { threshold: -30, ratio: 8, attack: 8, makeup: 6 }], ["amp", { model: 3, gain: 40, bass: 5, middle: 1, level: -9 }], ["eq3", { cut: 40, low: 3 }]],
  ["Fretless Glide", "Smooth chorus with a little room.", ["compressor", { threshold: -24, ratio: 4, attack: 20, makeup: 6.5 }], ["chorus", { depth: 40, speed: 0.5, mix: 35 }], ["eq3", { cut: 35, mid: 2, sweep: 800 }], ["reverb", { size: 35, mix: 8 }]],
  ["Dub Weight", "Nothing but low end and a dark echo.", ["filter", { mode: 0, cutoff: 480, resonance: 0.8 }], ["weight", { amount: 50 }], ["compressor", { threshold: -24, ratio: 5, attack: 15, makeup: 6.5 }], ["tapeecho", { time: 3, feedback: 30, wear: 60, mix: 10 }]],
  ["Octave Dirt", "Adds an octave below, then drives it.", ["octaver", { down: 45, up: 0, dry: 90 }], ["drive", { drive: 38, tone: 3000, level: -6, mix: 60 }], ["compressor", { threshold: -24, ratio: 5, attack: 12, makeup: 6.5 }]],
  ["Rubber Band", "Bouncy seventies mids.", ["compressor", { threshold: -25, ratio: 4, attack: 18, release: 100, makeup: 7.5 }], ["eq3", { cut: 50, low: 1, mid: 4, sweep: 650, high: -2 }], ["roomy", { amount: 8 }], ["limiter", { drive: 0, ceiling: -2 }]],
  ["Auto Wah Bass", "The filter opens with the beat.", ["compressor", { threshold: -26, ratio: 5, makeup: 8 }], ["autofilter", { time: 4, cutoff: 500, depth: 65, resonance: 5 }], ["weight", { amount: 40 }]],
]);

const keys = group("Keys and Synths", [
  ["Wide Keys", "Gentle movement and space.", ["chorus", { depth: 35, mix: 35 }], ["width", { width: 145 }], ["reverb", { mix: 24 }]],
  ["Pumping Pad", "Ducks with the beat.", ["filter", { mode: 0, cutoff: 5200 }], ["pumper", { depth: 80 }], ["reverb", { size: 60, mix: 30 }]],
  ["Sweeping Synth", "Opens and closes over a bar.", ["autofilter", { depth: 70, cutoff: 1100 }], ["pingpong", { mix: 24 }]],
  ["Lofi Keys", "Wobbly and soft.", ["vibrato", { depth: 22, speed: 1.1 }], ["warmth", { amount: 70 }], ["filter", { mode: 0, cutoff: 3400 }], ["roomy", { amount: 25 }]],
  ["Concert Grand", "Clear piano on a big stage.", ["eq3", { cut: 35, mid: -1, sweep: 400, high: 1.5 }], ["compressor", { threshold: -18, ratio: 2, attack: 25, release: 250, makeup: 3 }], ["reverb", { size: 65, pre: 30, tone: 65, mix: 20 }]],
  ["Upright in the Hall", "Woody and a little worn.", ["eq3", { cut: 70, mid: 2, sweep: 1100, high: -1.5 }], ["warmth", { amount: 25 }], ["roomy", { amount: 28 }]],
  ["Felt Piano", "Muted, soft and near.", ["filter", { mode: 0, cutoff: 2400, resonance: 0.6 }], ["compressor", { threshold: -26, ratio: 2.5, attack: 12, makeup: 7.5 }], ["reverb", { size: 45, tone: 35, mix: 20 }]],
  ["Suitcase", "Electric piano that moves side to side.", ["warmth", { amount: 35 }], ["autopan", { time: 4, depth: 50 }], ["chorus", { depth: 25, speed: 0.6, mix: 20 }], ["plate", { decay: 1.5, mix: 14 }]],
  ["Spinning Organ", "Rotating speaker, slightly driven.", ["drive", { drive: 22, tone: 5000, level: -8 }], ["cab", { size: 1, room: 25 }], ["vibrato", { depth: 18, speed: 6 }], ["tremolo", { time: 0, depth: 22 }], ["width", { width: 140 }]],
  ["Glass Pad", "Thin, bright and endless.", ["eq3", { cut: 220, low: -4, high: 3 }], ["chorus", { depth: 45, speed: 0.4, mix: 40 }], ["shimmer", { size: 80, shimmer: 50, mix: 38 }]],
  ["Main Stage Lead", "Wide, loud and echoing.", ["eq3", { cut: 140, high: 2 }], ["doubler", { amount: 50, spread: 100 }], ["delay", { time: 3, feedback: 32, tone: 5000, mix: 20 }], ["reverb", { size: 55, mix: 20 }], ["limiter", { drive: 0 }]],
  ["Arp Bounce", "Every note jumps to the other side.", ["eq3", { cut: 160 }], ["pingpong", { left: 3, right: 2, feedback: 40, tone: 5000, mix: 35 }], ["reverb", { size: 40, mix: 16 }]],
  ["Retro Poly", "Eighties chorus and a slow phase.", ["chorus", { depth: 60, speed: 0.7, mix: 50 }], ["phaser", { depth: 50, speed: 0.15, feedback: 25, mix: 25 }], ["plate", { decay: 2, mix: 20 }]],
  ["Dark Matter", "Low, filtered and huge.", ["filter", { mode: 0, cutoff: 900, resonance: 1.5 }], ["chorus", { depth: 50, speed: 0.2, mix: 40 }], ["reverb", { size: 95, tone: 20, mix: 45 }]],
  ["String Stage", "Puts strings in a real hall.", ["eq3", { cut: 60, mid: -1.5, sweep: 2600, high: 1 }], ["compressor", { threshold: -20, ratio: 2, attack: 30, release: 300, makeup: 2.5 }], ["reverb", { size: 78, pre: 35, tone: 55, mix: 30 }]],
  ["Falling Stars", "Plucks with a glowing trail.", ["delay", { time: 3, feedback: 45, tone: 6000, mix: 30 }], ["shimmer", { size: 75, shimmer: 60, mix: 34 }]],
  ["Horn Section", "Bright and punchy brass.", ["eq3", { cut: 90, mid: 2, sweep: 2200, high: 1.5 }], ["compressor", { threshold: -22, ratio: 3, attack: 10, makeup: 6 }], ["plate", { decay: 1.4, mix: 14 }]],
  ["Handheld", "Eight bit game sound.", ["crush", { bits: 6, rate: 42 }], ["filter", { mode: 0, cutoff: 6500 }], ["delay", { time: 2, feedback: 20, mix: 12 }]],
]);

const drums = group("Drums", [
  ["Punchy Drums", "More hit, more energy.", ["snap", { amount: 60 }], ["eq3", { low: 2, mid: -2, sweep: 420, high: 2 }], ["limiter", { drive: 3 }]],
  ["Smashed Room", "Loud, crushed and roomy.", ["compressor", { threshold: -30, ratio: 12, attack: 2, release: 70, makeup: 16.5, mix: 60 }], ["roomy", { amount: 55 }], ["limiter", { drive: 0 }]],
  ["Dusty Tape", "Dark and crunchy.", ["crush", { bits: 11, rate: 60, mix: 60 }], ["warmth", { amount: 85 }], ["filter", { mode: 0, cutoff: 7500 }]],
  ["Tight Kit", "Short tails, clear hits.", ["shaper", { attack: 35, sustain: -45, gain: -1.5 }], ["eq3", { cut: 30, mid: -2, sweep: 380, high: 1.5 }], ["limiter", { drive: 0 }]],
  ["Big Live Kit", "A real drummer in a good room.", ["shaper", { attack: 10, sustain: 25 }], ["compressor", { threshold: -18, ratio: 2.5, attack: 12, release: 120, makeup: 4 }], ["reverb", { size: 45, pre: 10, mix: 16 }], ["limiter", { drive: 0 }]],
  ["Trap Knock", "Heavy kick, bright hats.", ["weight", { amount: 25 }], ["air", { amount: 25 }], ["limiter", { drive: 0 }]],
  ["Crate Digger", "Sampled off old vinyl.", ["crush", { bits: 12, rate: 28, mix: 45 }], ["warmth", { amount: 60 }], ["compressor", { threshold: -22, ratio: 4, attack: 12, release: 80, makeup: 6, mix: 60 }], ["filter", { mode: 0, cutoff: 9500 }]],
  ["Four to the Floor", "Club kit with room in the middle.", ["eq3", { cut: 28, low: 3, mid: -3, sweep: 450, high: 3 }], ["compressor", { threshold: -20, ratio: 3, attack: 25, release: 90, makeup: 3 }], ["limiter", { drive: 3 }]],
  ["Brushes", "Light jazz kit.", ["eq3", { cut: 40, high: 2 }], ["compressor", { threshold: -22, ratio: 2, attack: 12, release: 200, makeup: 5.5 }], ["roomy", { amount: 25 }], ["limiter", { drive: 0 }]],
  ["Hat Sheen", "For hats, shakers and cymbals.", ["filter", { mode: 1, cutoff: 320, resonance: 0.7 }], ["air", { amount: 50 }], ["width", { width: 140 }], ["limiter", { drive: 0 }]],
  ["Snare Crack", "Snappy with a short bright tail.", ["snap", { amount: 50 }], ["eq3", { cut: 90, mid: 3, sweep: 3200, high: 1 }], ["plate", { decay: 0.8, pre: 10, tone: 80, mix: 14 }], ["limiter", { drive: 2.5 }]],
  ["Gated Eighties", "Big reverb that stops dead.", ["snap", { amount: 40 }], ["reverb", { size: 70, pre: 0, tone: 70, mix: 48 }], ["gate", { threshold: -26, attack: 1, release: 110 }], ["limiter", { drive: 4 }]],
  ["Breakbeat Grit", "Driven, fast and mean.", ["drive", { drive: 34, tone: 8000, level: -3, mix: 45 }], ["compressor", { threshold: -22, ratio: 5, attack: 4, release: 50, makeup: 7 }], ["eq3", { cut: 35, low: 1.5, high: 1.5 }], ["limiter", { drive: 0 }]],
  ["Before the Drop", "Thin and swirling, for a buildup.", ["filter", { mode: 1, cutoff: 450, resonance: 1.4 }], ["flanger", { depth: 70, speed: 0.12, feedback: 60, mix: 45 }], ["delay", { time: 0, feedback: 35, mix: 18 }], ["reverb", { size: 65, mix: 25 }], ["limiter", { drive: 4 }]],
  ["Pulverized", "Completely destroyed.", ["drive", { drive: 80, tone: 6500, level: -12.5 }], ["crush", { bits: 8, rate: 30, mix: 50 }], ["limiter", { drive: 0 }]],
  ["Hand Percussion", "Clear and a bit further back.", ["eq3", { cut: 120, low: -2, mid: 1.5, sweep: 2800 }], ["shaper", { attack: 15, sustain: 0, gain: 1 }], ["reverb", { size: 35, mix: 20 }], ["limiter", { drive: 0 }]],
]);

const spaces = group("Rooms and Echoes", [
  ["Tiled Bathroom", "Small, hard and bright.", ["reverb", { size: 16, tone: 95, pre: 2, mix: 36 }]],
  ["Practice Room", "Four walls, nothing fancy.", ["roomy", { amount: 45 }]],
  ["Concert Hall", "Big and natural.", ["reverb", { size: 75, tone: 58, pre: 35, mix: 30 }]],
  ["Cathedral", "Enormous and dark, with a gap before it starts.", ["reverb", { size: 100, tone: 35, pre: 70, mix: 42 }]],
  ["Silver Plate", "Bright and dense, good on a voice.", ["plate", { decay: 2.4, tone: 85, mix: 28 }]],
  ["Deep Cave", "Dark echoes in a dark space.", ["delay", { time: 5, feedback: 45, tone: 1200, mix: 22 }], ["reverb", { size: 90, tone: 10, mix: 38 }]],
  ["Quarter Echo", "One repeat per beat.", ["delay", { time: 4, feedback: 32, tone: 4500, mix: 26 }]],
  ["Dotted Eighths", "The classic galloping echo.", ["delay", { time: 3, feedback: 40, tone: 5000, mix: 32 }]],
  ["Side to Side", "Echoes that trade places.", ["pingpong", { left: 4, right: 2, feedback: 42, tone: 5000, mix: 32 }]],
  ["Tired Tape", "Each repeat gets darker and shakier.", ["tapeecho", { time: 4, feedback: 55, wear: 80, mix: 32 }]],
  ["Frozen Lake", "Sparkling and never ending.", ["shimmer", { size: 95, shimmer: 65, mix: 45 }]],
  ["Total Wash", "Almost only reverb.", ["reverb", { size: 100, tone: 55, pre: 0, mix: 80 }], ["gain", { gain: -3 }]],
]);

const mixing = group("Mixing", [
  ["Gentle Glue", "Holds a group of tracks together.", ["compressor", { threshold: -16, ratio: 2, attack: 20, release: 250, knee: 12, makeup: 4 }]],
  ["Bus Punch", "Denser and more exciting.", ["multiband", { low: 45, mid: 35, high: 45, gain: 1 }], ["limiter", { drive: 1 }]],
  ["Turn It Up", "Louder without clipping.", ["limiter", { drive: 7, ceiling: -1, release: 90 }]],
  ["Clear the Mud", "Less boxy low mids.", ["graphic", { b150: -1.5, b400: -4, b1000: -1, b6000: 1 }]],
  ["Take the Edge Off", "Less harsh and piercing.", ["graphic", { b2500: -3, b6000: -2 }], ["deess", { amount: 45 }]],
  ["Leave Room for Vocals", "Dips the beat where a voice sits.", ["graphic", { b1000: -2.5, b2500: -3.5, b6000: -1 }], ["width", { width: 125 }]],
  ["Open Top", "Adds air and nothing else.", ["air", { amount: 45 }]],
  ["Hold It Steady", "Evens out loud and quiet parts.", ["compressor", { threshold: -24, ratio: 2.5, attack: 8, release: 200, knee: 12, makeup: 11 }], ["limiter", { drive: 0 }]],
  ["Room Noise Cleanup", "Silence between phrases, no rumble.", ["eq3", { cut: 80 }], ["gate", { threshold: -48, attack: 2, release: 220 }]],
  ["Wider", "Pushes a stereo track outward.", ["width", { width: 155 }]],
  ["Tape Finish", "Rounds off the top and thickens the rest.", ["warmth", { amount: 45 }], ["eq3", { cut: 30, low: 1, high: -1 }], ["compressor", { threshold: -16, ratio: 2, attack: 20, release: 200, makeup: 3 }]],
]);

const creative = group("Creative", [
  ["Chopped Up", "Turns anything into a rhythm.", ["chopper", { pattern: 2 }], ["pingpong", { mix: 25 }]],
  ["Underwater", "Muffled and swirling.", ["filter", { mode: 0, cutoff: 620, resonance: 2 }], ["chorus", { depth: 80, speed: 0.4 }], ["reverb", { size: 65, mix: 35, tone: 25 }], ["gain", { gain: -1.5 }]],
  ["Broken Console", "Crunchy game sound.", ["crush", { bits: 4, rate: 22 }], ["tremolo", { time: 0, depth: 40 }]],
  ["Seasick", "The pitch won't sit still.", ["vibrato", { depth: 65, speed: 0.8 }], ["chorus", { depth: 60, speed: 0.3, mix: 40 }], ["reverb", { size: 45, mix: 20 }]],
  ["Game Over", "Pitched down and falling apart.", ["pitch", { semitones: -5, mix: 100 }], ["crush", { bits: 5, rate: 50, mix: 70 }], ["filter", { mode: 0, cutoff: 4500 }]],
  ["Helicopter", "Fast cuts that circle around you.", ["tremolo", { time: 0, depth: 100 }], ["autopan", { time: 4, depth: 90 }], ["limiter", { drive: 2 }]],
  ["Jet Engine", "One long whoosh.", ["flanger", { depth: 95, speed: 0.07, feedback: 80, mix: 55 }]],
  ["Time Tunnel", "Echoes that pile up and spin.", ["pingpong", { left: 2, right: 3, feedback: 68, tone: 4000, mix: 42 }], ["phaser", { depth: 80, speed: 0.25, feedback: 50, mix: 45 }], ["reverb", { size: 80, mix: 28 }]],
  ["Between Stations", "Tuning an old radio.", ["autofilter", { time: 6, cutoff: 1400, depth: 80, resonance: 6 }], ["crush", { bits: 8, rate: 40, mix: 60 }], ["filter", { mode: 1, cutoff: 350, resonance: 0.8 }]],
  ["Heartbeat", "Dark and pumping hard.", ["filter", { mode: 0, cutoff: 1600, resonance: 1.4 }], ["pumper", { time: 4, depth: 100 }], ["weight", { amount: 30 }]],
  ["Gate Machine", "Chops with holes in them, echoed.", ["chopper", { pattern: 3 }], ["delay", { time: 3, feedback: 35, mix: 22 }], ["reverb", { size: 50, mix: 18 }]],
  ["Haunted House", "Low, shaky and far too big.", ["pitch", { semitones: -12, mix: 40 }], ["vibrato", { depth: 25, speed: 3.5 }], ["reverb", { size: 95, tone: 20, mix: 50 }]],
  ["Half Asleep", "Soft, slow and blurry.", ["filter", { mode: 0, cutoff: 1500, resonance: 0.8 }], ["chorus", { depth: 55, speed: 0.25, mix: 45 }], ["tapeecho", { time: 4, feedback: 50, wear: 65, mix: 28 }], ["gain", { gain: -1 }]],
]);

export const effectPresets: FxPreset[] = [...lead, ...rap, ...backing, ...voice, ...guitar, ...bass, ...keys, ...drums, ...spaces, ...mixing, ...creative, ...hyperPresets].sort((a, b) => studioPresetGroups.indexOf(a.category) - studioPresetGroups.indexOf(b.category));
