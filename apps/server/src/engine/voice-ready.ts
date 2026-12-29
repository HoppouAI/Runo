import { existsSync } from "node:fs";
import type { VoiceSetup } from "@runo/shared";
import { runoInstalled, voiceSharedPath } from "../setup/runo-manifest";
import type { EngineSupervisor } from "./supervisor";

export function voiceSetupHere(engine: EngineSupervisor): VoiceSetup {
  if (!runoInstalled()) return "engine";
  if (!engine.features().voice) return "update";
  return existsSync(voiceSharedPath()) ? "ready" : "model";
}
