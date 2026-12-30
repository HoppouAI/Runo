import { createContext, useContext } from "react";
import { useStore } from "zustand";
import { tierInfo, type CustomModel, type ModelTier } from "@runo/shared";
import { useSettings } from "@/features/setup/use-setup";
import { useCreateStore, type CreateState } from "./create-store";
import { useActiveCustomModel } from "./use-custom-models";

export type FormStore = typeof useCreateStore;

type Scope = { store: FormStore; tier: ModelTier | null; hidden: ("clips" | "tempo" | "follow")[] };

export const FormScope = createContext<Scope>({ store: useCreateStore, tier: null, hidden: [] });

export const useFormScope = () => useContext(FormScope);

export const useFormStore = () => useFormScope().store;

export function useForm<T>(pick: (s: CreateState) => T): T {
  return useStore(useFormStore(), pick);
}

export function useFormTier(): ModelTier {
  const { tier } = useFormScope();
  const picked = useSettings().data?.modelTier ?? "fast";
  return tier ?? picked;
}

export const useFormEngine = () => tierInfo[useFormTier()].engine;

export function useFormCustomModel(): CustomModel | null {
  const { tier } = useFormScope();
  const custom = useActiveCustomModel();
  return tier ? null : custom;
}
