import { sepFiles, type DownloadItem, type SepModel, type StemPack, type StemSettings } from "@runo/shared";
import { config } from "../config";
import { missingSepModels } from "../engine/separate";
import { runoModelItem } from "./runo-manifest";

const packs: Record<StemPack, SepModel[]> = {
  small: ["fissionSmall"],
  large: ["fissionLarge"],
  uvr: ["multi", "vocals", "karaoke"],
};

const labels: Partial<Record<SepModel, string>> = {
  fissionSmall: "Stem Fission Small",
  fissionLarge: "Stem Fission Large",
  multi: "UVR six stem model",
  vocals: "UVR vocal model",
  karaoke: "UVR karaoke model",
  dereverb: "Reverb remover",
  deecho: "Echo remover",
};

const shared: SepModel[] = ["dereverb", "deecho"];

const itemsFor = (models: SepModel[]): DownloadItem[] => missingSepModels(models).map((m) => runoModelItem(sepFiles(m)[0] as string, labels[m] ?? "Stem model", config.modelsDir));

export const removerItems = () => itemsFor(shared);

export function stemItems(picked: StemPack[]): DownloadItem[] {
  return picked.length ? itemsFor([...new Set(picked.flatMap((p) => packs[p])), ...shared]) : [];
}

export function stemSettingsFor(current: StemSettings, picked: StemPack[]): StemSettings {
  const now: StemPack = current.separator === "uvr" ? "uvr" : current.size;
  const first = picked[0];
  if (!first || picked.includes(now) || missingSepModels(packs[now]).length === 0) return current;
  return first === "uvr" ? { ...current, separator: "uvr" } : { ...current, separator: "fission", size: first };
}
