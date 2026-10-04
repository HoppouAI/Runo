import { modelTiers, tierInfo, turboMergeSteps, type ModelTier } from "@opensuno/shared";
import { useEngineStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCustomModels } from "@/features/create/use-custom-models";

export type StemModel = { value: string; label: string; description: string; modelTier: ModelTier; customModel: string };

export function useStemModels() {
  const status = useEngineStatus();
  const settings = useSettings();
  const customs = useCustomModels();
  const installed = status.data?.installedTiers ?? [];
  const merged = (customs.data ?? [])
    .filter((m) => tierInfo[m.tier].stems)
    .sort((a, b) => Number(b.turbo) - Number(a.turbo))
    .map((m) => ({ value: m.file, label: m.name, description: `Built on ${tierInfo[m.tier].label}${m.turbo ? `, ${turboMergeSteps} steps` : ""}`, modelTier: m.tier, customModel: m.file }));
  const plain = modelTiers
    .filter((t) => tierInfo[t].stems && installed.includes(t))
    .map((t) => ({ value: t, label: tierInfo[t].label, description: `${tierInfo[t].steps} steps`, modelTier: t, customModel: "" }));
  const models: StemModel[] = [...merged, ...plain];
  const current = settings.data?.customModel || settings.data?.modelTier;
  const preferred = models.find((m) => m.value === current) ?? models[0] ?? null;
  return { models, preferred, loading: status.isLoading || settings.isLoading || customs.isLoading };
}
