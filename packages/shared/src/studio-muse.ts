import { museSound } from "./studio";

export type MuseSound = { id: string; name: string; category: string; bank: number; program: number };

export const kitBank = 128;

const families: [string, string[]][] = [
  ["Piano", ["Grand Piano", "Bright Grand Piano", "Electric Grand", "Honky Tonk Piano", "Tine Electric Piano", "FM Electric Piano", "Harpsichord", "Clavinet"]],
  ["Bells and Mallets", ["Celesta", "Glockenspiel", "Music Box", "Vibraphone", "Marimba", "Xylophone", "Tubular Bells", "Dulcimer"]],
  ["Organ", ["Drawbar Organ", "Percussive Organ", "Rock Organ", "Church Organ", "Reed Organ", "Accordion", "Harmonica", "Bandoneon"]],
  ["Guitar", ["Nylon Guitar", "Steel Guitar", "Jazz Guitar", "Clean Guitar", "Palm Muted Guitar", "Overdrive Guitar", "Distortion Guitar", "Guitar Harmonics"]],
  ["Bass", ["Acoustic Bass", "Fingered Bass", "Picked Bass", "Fretless Bass", "Slap Bass", "Pop Bass", "Synth Bass 1", "Synth Bass 2"]],
  ["Strings", ["Violin", "Viola", "Cello", "Contrabass", "Tremolo Strings", "Pizzicato Strings", "Harp", "Timpani"]],
  ["Ensemble", ["Strings", "Slow Strings", "Synth Strings 1", "Synth Strings 2", "Choir Aahs", "Voice Oohs", "Synth Voice", "Orchestra Hit"]],
  ["Brass", ["Trumpet", "Trombone", "Tuba", "Muted Trumpet", "French Horns", "Brass Section", "Synth Brass 1", "Synth Brass 2"]],
  ["Reeds", ["Soprano Sax", "Alto Sax", "Tenor Sax", "Baritone Sax", "Oboe", "English Horn", "Bassoon", "Clarinet"]],
  ["Flutes", ["Piccolo", "Flute", "Recorder", "Pan Flute", "Blown Bottle", "Shakuhachi", "Whistle", "Ocarina"]],
  ["Synth Leads", ["Square Lead", "Saw Lead", "Calliope Lead", "Chiffer Lead", "Charang", "Solo Vox", "Fifth Saw Wave", "Bass and Lead"]],
  ["Synth Pads", ["Fantasia", "Warm Pad", "Polysynth", "Space Voice", "Bowed Glass", "Metal Pad", "Halo Pad", "Sweep Pad"]],
  ["Synth Textures", ["Ice Rain", "Soundtrack", "Crystal", "Atmosphere", "Brightness", "Goblin", "Echo Drops", "Star Theme"]],
  ["World", ["Sitar", "Banjo", "Shamisen", "Koto", "Kalimba", "Bagpipe", "Fiddle", "Shenai"]],
  ["Percussion", ["Tinker Bell", "Agogo", "Steel Drums", "Woodblock", "Taiko Drum", "Melodic Tom", "Synth Drum", "Reverse Cymbal"]],
  ["Sound Effects", ["Fret Noise", "Breath Noise", "Sea Shore", "Bird Tweet", "Telephone", "Helicopter", "Applause", "Gun Shot"]],
];

const variations: [number, string][] = [[0, "Mellow Grand Piano"], [6, "Coupled Harpsichord"], [19, "Church Organ 2"], [21, "Italian Accordion"], [24, "Ukulele"], [25, "12 String Guitar"], [26, "Hawaiian Guitar"], [28, "Funk Guitar"], [30, "Feedback Guitar"], [38, "Synth Bass 3"], [39, "Synth Bass 4"], [40, "Slow Violin"], [48, "Orchestral Pad"], [50, "Synth Strings 3"], [61, "Brass Section 2"], [80, "Sine Wave"], [107, "Taisho Koto"], [115, "Castanets"], [116, "Concert Bass Drum"], [118, "808 Tom"]];
const kits: [number, string][] = [[0, "Standard Drums"], [8, "Room Drums"], [16, "Power Drums"], [24, "Electronic Drums"], [25, "TR-808 Drums"], [32, "Jazz Drums"], [40, "Brush Drums"], [48, "Orchestra Drums"]];

const familyOf = (program: number) => families[program >> 3]?.[0] ?? "Piano";
const sound = (bank: number, program: number, name: string, category: string): MuseSound => ({ id: museSound(program, bank), name, category, bank, program });

const plain = families.flatMap(([, names], f) => names.map((name, i) => sound(0, f * 8 + i, name, familyOf(f * 8))));
const others = variations.map(([program, name]) => sound(8, program, name, familyOf(program)));

export const museSounds: MuseSound[] = [...families.flatMap(([family]) => [...plain, ...others].filter((s) => s.category === family)), ...kits.map(([program, name]) => sound(kitBank, program, name, "Drum Kits"))];

const byId = new Map(museSounds.map((s) => [s.id, s]));
export const museSoundById = (id: string) => byId.get(id) ?? null;

export const museGrand = museSound(0);
export const museDrums = museSound(0, kitBank);
export const museKit = (program: number) => (byId.has(museSound(program, kitBank)) ? museSound(program, kitBank) : museDrums);
