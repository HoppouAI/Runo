import { create } from "zustand";
import { persist } from "zustand/middleware";
import { StudioExportFormat } from "@runo/shared";
import { quietStorage } from "@/lib/quiet-storage";

export const exportFormats: { value: StudioExportFormat; label: string; about: string }[] = [
  { value: "wav", label: "WAV", about: "Full quality, big files. Best for more editing." },
  { value: "mp3", label: "MP3", about: "Small files at 320 kbps. Plays everywhere." },
  { value: "m4a", label: "M4A", about: "Small files at 256 kbps AAC. Good for Apple devices." },
];

type Pick = { format: StudioExportFormat };
export const useExportFormat = create<Pick>()(persist((): Pick => ({ format: "wav" }), { name: "runo-studio-export", version: 1, storage: quietStorage(), merge: (kept) => ({ format: StudioExportFormat.catch("wav").parse((kept as Partial<Pick> | undefined)?.format) }) }));
