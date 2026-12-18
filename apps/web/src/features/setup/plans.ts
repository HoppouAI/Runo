import { ArrowRightToLine, AudioLines, Combine, Disc3, FileMusic, Layers, ListPlus, Puzzle, Radio, Scissors, Shuffle, type LucideIcon } from "lucide-react";
import type { FlashLmPrecision, HardwareInfo, LmSize, ModelEngine, ModelQuality, ModelTier, Yue2SetupModel } from "@runo/shared";

export const skipSetupKey = "runo-setup-skipped";

export type PresetId = "starter" | "balanced" | "studio" | "custom";

export type Preset = { id: Exclude<PresetId, "custom">; label: string; body: string; tiers: ModelTier[]; lm: LmSize; needs: number };

export function bestVram(hw: HardwareInfo | undefined) {
  return Math.max(0, ...(hw?.gpus.map((g) => g.vramGb) ?? []));
}

export function presets(vram: number): Preset[] {
  return [
    { id: "starter", label: "Starter", body: "One fast model and the small composer. Good for 6 GB cards, laptops and trying Runo out.", tiers: ["fast"], lm: "0.6B", needs: 0 },
    { id: "balanced", label: "Balanced", body: vram >= 10 ? "XL Fast for richer sound in 8 steps, with the balanced composer for lyrics and structure." : "Fast in 8 steps with the balanced composer for better lyrics and structure.", tiers: [vram >= 10 ? "xl-fast" : "fast"], lm: "1.7B", needs: 6 },
    { id: "studio", label: "Studio", body: "XL Fast plus XL Studio for stems and adding parts, with the large composer. Wants a 12 GB card or more.", tiers: ["xl-fast", "xl-studio"], lm: "4B", needs: 12 },
  ];
}

export function recommendedPreset(hw: HardwareInfo | undefined): Preset["id"] {
  const vram = bestVram(hw);
  if (!hw || hw.backend === "cpu" || vram < 7) return "starter";
  return vram >= 16 ? "studio" : "balanced";
}

export function recommendedQuality(hw: HardwareInfo | undefined): ModelQuality {
  const vram = bestVram(hw);
  if (!hw || hw.backend === "cpu" || vram >= 8) return "Q8_0";
  return vram >= 6 ? "Q6_K" : "Q5_K_M";
}

export type EngineFeature = { label: string; icon: LucideIcon };

export type EngineCard = { id: ModelEngine; label: string; version: string; body: string; strengths: string[]; features: EngineFeature[]; needs: number };

const feature = {
  stream: { label: "Live streaming", icon: Radio },
  covers: { label: "Covers", icon: Disc3 },
  melodyCovers: { label: "Melody covers", icon: Disc3 },
  remix: { label: "Remix", icon: Shuffle },
  mashup: { label: "Mashup", icon: Combine },
  extend: { label: "Extend", icon: ArrowRightToLine },
  continueMelody: { label: "Continue melody", icon: ArrowRightToLine },
  sample: { label: "Sample", icon: AudioLines },
  replace: { label: "Replace section", icon: Scissors },
  stems: { label: "Stems", icon: Layers },
  addParts: { label: "Add parts", icon: ListPlus },
  loras: { label: "LoRAs", icon: Puzzle },
  score: { label: "Writes a score", icon: FileMusic },
} satisfies Record<string, EngineFeature>;

export const engineCards: EngineCard[] = [
  {
    id: "flash",
    label: "ACE Music Flash",
    version: "v1",
    body: "The best model here. It plans the whole song and writes a score before making the music, so songs hold together better and covers follow the original melody.",
    strengths: ["Best covers", "Plans whole songs"],
    features: [feature.stream, feature.covers, feature.remix, feature.mashup, feature.extend, feature.sample, feature.replace, feature.loras],
    needs: 10,
  },
  {
    id: "ace",
    label: "ACE-Step",
    version: "v1.5",
    body: "The classic model. The fastest of the three, runs on smaller cards and has the most editing tools, like stems and adding parts.",
    strengths: ["Fastest", "Runs on 6 GB"],
    features: [feature.covers, feature.remix, feature.mashup, feature.extend, feature.sample, feature.replace, feature.stems, feature.addParts, feature.loras],
    needs: 6,
  },
  {
    id: "yue2",
    label: "YuE2",
    version: "3B",
    body: "Writes a lead sheet and then sings it. Covers keep the original tune and swap in new words or a new style.",
    strengths: ["Strong vocals", "Keeps the tune"],
    features: [feature.stream, feature.melodyCovers, feature.mashup, feature.continueMelody, feature.score],
    needs: 8,
  },
];

export const yue2Options: { value: Yue2SetupModel; label: string; body: string; needs: number }[] = [
  { value: "3b", label: "YuE2 3B", body: "The release model, fits an 8 GB card", needs: 8 },
  { value: "ftw", label: "YuE2 FTW 4.6B", body: "A bigger fine-tune that makes better songs, wants 10 GB or more", needs: 10 },
];

export const flashOptions: { value: FlashLmPrecision; label: string; needs: number }[] = [
  { value: "16", label: "16 bit", needs: 12 },
  { value: "8", label: "8 bit", needs: 10 },
  { value: "4", label: "4 bit", needs: 9 },
];

export function recommendedEngine(hw: HardwareInfo | undefined): ModelEngine {
  const vram = bestVram(hw);
  return !hw || hw.backend === "cpu" || vram < 10 ? "ace" : "flash";
}

export function recommendedFlashBits(hw: HardwareInfo | undefined): FlashLmPrecision {
  const vram = bestVram(hw);
  return vram >= 20 ? "16" : vram >= 14 ? "8" : "4";
}

export function recommendedYue2(hw: HardwareInfo | undefined, besideFlash = false): Yue2SetupModel {
  const vram = bestVram(hw);
  if (besideFlash && vram <= 12) return "3b";
  return vram >= 12 ? "ftw" : "3b";
}

export function recommendedYue2Render(hw: HardwareInfo | undefined, backend: string) {
  const vram = bestVram(hw);
  return backend !== "cpu" && vram > 0 && vram <= 12;
}

export function cardAdvice(hw: HardwareInfo | undefined, backend: string): { title: string; lines: string[] } {
  const vram = bestVram(hw);
  if (!hw) return { title: "Checking your card", lines: [] };
  if (backend === "cpu" || !hw.gpus.length) return { title: "No graphics card in use", lines: ["ACE-Step works, a song takes several minutes instead of seconds.", "Flash and YuE2 need a graphics card to be usable."] };
  if (vram < 7) return { title: `What a ${vram} GB card runs`, lines: ["ACE-Step with the fast model and the small composer runs well.", "Flash and YuE2 want 8 GB or more, they would run out of memory here."] };
  if (vram < 10) return { title: `What a ${vram} GB card runs`, lines: ["ACE-Step runs everything, the balanced composer fits.", "YuE2 3B fits and streams songs while it writes them.", "Flash wants 10 GB, it may run out of memory here."] };
  if (vram <= 12)
    return {
      title: `What a ${vram} GB card runs`,
      lines: ["Flash runs with its 4 bit composer, the best songs and covers here.", "Flash's own renderer does not fit next to its composer on this card, so setup has Flash songs rendered by YuE2 instead. They start playing within seconds while Flash writes.", "ACE-Step and YuE2 both run well too."],
    };
  if (vram < 20) return { title: `What a ${vram} GB card runs`, lines: ["Flash runs with its 8 bit composer and streams songs with its own renderer.", "ACE-Step XL models and YuE2 FTW both fit.", "Everything runs, pick by what you want to make."] };
  return { title: `What a ${vram} GB card runs`, lines: ["Everything runs at full precision, Flash with its 16 bit composer.", "Several models can stay loaded at once, so switching between them is quick."] };
}

export const glossary: { term: string; body: string }[] = [
  { term: "Video memory", body: "The memory on your graphics card. Models have to fit in it to run fast, which is why setup picks sizes for your card." },
  { term: "Composer", body: "The part that writes the lyrics, the song plan and the music notes. Flash and ACE-Step both have one." },
  { term: "Renderer", body: "The part that turns what the composer wrote into actual sound." },
  { term: "Streaming", body: "The song starts playing while it is still being made, instead of after it is finished." },
  { term: "Bits and quality", body: "Smaller files use less video memory and sound almost the same. 4 bit and Q5 are the smallest, 16 bit and Q8_0 the closest to the original." },
  { term: "LoRA", body: "A small add-on that teaches a model a style or a voice. You can train your own in the LoRA Lab." },
  { term: "Load at startup", body: "Models picked here load when Runo starts, so your first song does not wait for them." },
];
