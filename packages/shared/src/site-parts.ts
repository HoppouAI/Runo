import { z } from "zod";

export const siteParts = ["create", "library", "studio", "voice", "notes", "guide", "connector"] as const;
export const SitePart = z.enum(siteParts);
export type SitePart = z.infer<typeof SitePart>;

export const sitePartLabels: Record<SitePart, string> = {
  create: "Create",
  library: "Library",
  studio: "Studio",
  voice: "Voice Conversion",
  notes: "Notes",
  guide: "Guide",
  connector: "Connector",
};

const inOrder = (parts: readonly SitePart[]) => siteParts.filter((part) => parts.includes(part));

export const SiteParts = z.array(SitePart).min(1, "Pick at least one part of the site").transform(inOrder);

export const allSiteParts = (): SitePart[] => [...siteParts];

export const seesEverything = (parts: readonly SitePart[]) => parts.length >= siteParts.length;

export function listSiteParts(parts: readonly SitePart[]) {
  const names = inOrder(parts).map((part) => sitePartLabels[part]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "");
}
