import type { HardwareInfo, LmSize, ModelQuality, ModelTier } from "@runo/shared";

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
