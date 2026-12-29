import { sepFiles, type SepModel } from "@runo/shared";

export function cleanEngineUrl(raw: string) {
  const text = raw.trim().replace(/\/+$/, "");
  if (!text) return "";
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:" ? text : "";
  } catch {
    return "";
  }
}

export function missingRemoteSep(have: string[], models: SepModel[]) {
  return models.filter((m) => !sepFiles(m).some((f) => have.includes(f)));
}
