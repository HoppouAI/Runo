import { Activity, AudioLines, AudioWaveform, Bookmark, CircleDot, Drum, FileMusic, Gauge, Ghost, Guitar, Layers, LayoutGrid, type LucideIcon, MicVocal, Music, Piano, Plug, Repeat, SlidersHorizontal, Sparkles, SprayCan, Timer, Wand2, Waves, Wind, Wrench, Zap } from "lucide-react";

const icons: Record<string, LucideIcon> = {
  All: LayoutGrid,
  "My Presets": Bookmark,
  "My SoundFonts": FileMusic,
  "VST Plugins": Plug,
  "Lead Vocals": MicVocal,
  Rap: AudioLines,
  "Backing and Adlibs": Layers,
  "Voice Effects": Wand2,
  Guitar,
  Bass: AudioWaveform,
  "Keys and Synths": Piano,
  Drums: Drum,
  "Rooms and Echoes": Waves,
  Mixing: SlidersHorizontal,
  Creative: Sparkles,
  Voice: MicVocal,
  "Hyperpop and Glitch": Ghost,
  "Hyperpop and Glitchcore": Ghost,
  "One Knob": CircleDot,
  "Clean Up": SprayCan,
  Dynamics: Gauge,
  EQ: SlidersHorizontal,
  "Amp and Distortion": Zap,
  Delay: Repeat,
  Reverb: Waves,
  Modulation: Wind,
  Pitch: Music,
  Rhythmic: Timer,
  Utility: Wrench,
};

const words: [RegExp, LucideIcon][] = [
  [/piano|key|organ/i, Piano],
  [/guitar/i, Guitar],
  [/bass|808/i, AudioWaveform],
  [/drum|perc/i, Drum],
  [/voice|choir|vocal/i, MicVocal],
  [/wind|brass|flute|reed/i, Wind],
  [/pad|synth|lead/i, Activity],
];

export const groupIcon = (name: string): LucideIcon => icons[name] ?? words.find(([word]) => word.test(name))?.[1] ?? Music;
