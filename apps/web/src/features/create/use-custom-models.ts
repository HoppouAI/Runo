import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CustomLm, CustomModel } from "@opensuno/shared";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/toaster";
import { useEngineStatus } from "@/features/engine/use-engine";
import { settingsKeys, useSettings } from "@/features/setup/use-setup";

const customModelKeys = { all: ["custom-models"] as const };

export function useCustomModels() {
  const engine = useEngineStatus();
  const dits = engine.data?.models.dit.join("|") ?? "";
  return useQuery({ queryKey: [...customModelKeys.all, dits], queryFn: () => api.get<CustomModel[]>("/custom-models"), staleTime: 30000 });
}

export function useCustomLms() {
  const engine = useEngineStatus();
  const lms = engine.data?.models.lm.join("|") ?? "";
  return useQuery({ queryKey: ["custom-lms", lms], queryFn: () => api.get<CustomLm[]>("/custom-lms"), staleTime: 30000 });
}

export function useActiveCustomModel() {
  const settings = useSettings();
  const customs = useCustomModels();
  const tier = settings.data?.modelTier ?? "fast";
  return (customs.data ?? []).find((m) => m.file === settings.data?.customModel && m.tier === tier) ?? null;
}

export function useDeleteCustomModel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (model: CustomModel) => api.del<CustomModel[]>(`/custom-models/${encodeURIComponent(model.file)}`),
    onSuccess: (_res, model) => {
      void client.invalidateQueries({ queryKey: customModelKeys.all });
      void client.invalidateQueries({ queryKey: settingsKeys.all });
      toast.success(`Deleted ${model.name}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
  });
}
