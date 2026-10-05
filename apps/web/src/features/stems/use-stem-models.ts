import { modelTiers, tierFor, tierInfo, type ModelTier } from "@opensuno/shared";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCustomModels } from "@/features/create/use-custom-models";

export type StemModel = { value: string; label: string; description: string; modelTier: ModelTier; customModel: string; steps: number; turbo: boolean };

export function useStemModels({ extract = false } = {}) {
  const status = useEngineStatus();
  const settings = useSettings();
  const customs = useCustomModels();
  const installed = status.data?.installedTiers ?? [];
  const plain = modelTiers
    .filter((t) => tierInfo[t].stems && installed.includes(t))
    .map((t) => ({ value: t, label: tierInfo[t].label, description: `${tierInfo[t].steps} steps`, modelTier: t, customModel: "", steps: tierInfo[t].steps, turbo: tierFor(t, "").turboMerge }));
  const merged = (customs.data ?? [])
    .filter((m) => tierInfo[m.tier].stems)
    .map((m) => {
      const { steps, turboMerge } = tierFor(m.tier, m.file);
      return { value: m.file, label: m.name, description: `Built on ${tierInfo[m.tier].label}, ${steps} steps`, modelTier: m.tier, customModel: m.file, steps, turbo: turboMerge };
    });
  const models: StemModel[] = [...plain, ...merged].filter((m) => !extract || !m.turbo).sort((a, b) => a.steps - b.steps);
  const current = settings.data?.customModel || settings.data?.modelTier;
  const preferred = models.find((m) => m.value === current) ?? models[0] ?? null;
  return { models, preferred, loading: status.isLoading || settings.isLoading || customs.isLoading };
}
