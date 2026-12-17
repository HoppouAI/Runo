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

export type EngineCard = { id: ModelEngine; label: string; version: string; body: string; strengths: string[]; needs: number };

export const engineCards: EngineCard[] = [
  {
    id: "flash",
    label: "ACE Music Flash",
    version: "v1",
    body: "Plans the song, writes a score, then the music. Covers follow the source melody and can carry over its voice and sound.",
    strengths: ["Best covers", "Plans whole songs", "Remix and extend"],
    needs: 10,
  },
  {
    id: "ace",
    label: "ACE-Step",
    version: "v1.5",
    body: "Renders a full song in seconds and does the most: covers, extend, stems, adding parts and LoRAs.",
    strengths: ["Fastest", "Most features", "Runs on 6 GB"],
    needs: 6,
  },
  {
    id: "yue2",
    label: "YuE2",
    version: "3B",
    body: "Writes a lead sheet first and then sings it. Covers sing the original melody with new words or a new style.",
    strengths: ["Strong vocals", "Melody covers", "Live streaming"],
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

export function recommendedYue2(hw: HardwareInfo | undefined): Yue2SetupModel {
  return bestVram(hw) >= 12 ? "ftw" : "3b";
}
