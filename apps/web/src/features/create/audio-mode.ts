import type { AudioMode } from "@runo/shared";
import { useModelEngine } from "@/features/setup/use-setup";
import { useCreateStore } from "./create-store";

export type CreateAudioMode = Extract<AudioMode, "cover" | "cover-v2" | "cover-v3" | "remix" | "sample" | "rerender" | "mashup" | "continue" | "remaster" | "extend" | "prepend" | "join" | "replace">;

export const engineAudioModes: Record<ReturnType<typeof useModelEngine>, CreateAudioMode[]> = {
  ace: ["cover", "cover-v2", "cover-v3", "remix", "sample", "rerender", "mashup", "remaster", "extend", "prepend", "join", "replace"],
  yue2: ["cover", "mashup", "continue"],
  flash: ["cover", "mashup", "extend", "sample", "replace"],
};

export function useAudioMode(): CreateAudioMode | null {
  const engine = useModelEngine();
  const mode = useCreateStore((s) => s.audio?.mode);
  if (!mode) return null;
  return engineAudioModes[engine].find((m) => m === mode) ?? "cover";
}
