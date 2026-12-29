import { existsSync } from "node:fs";
import type { VoiceSetup } from "@runo/shared";
import { missingVoiceFiles, runoInstalled, voiceSharedPath } from "../setup/runo-manifest";
import type { EngineSupervisor } from "./supervisor";

export function voiceSetupHere(engine: EngineSupervisor): VoiceSetup {
  if (!runoInstalled()) return "engine";
  if (!engine.features().voice) return "update";
  return existsSync(voiceSharedPath()) ? "ready" : "model";
}

export function rvcReadyHere(engine: EngineSupervisor) {
  return voiceSetupHere(engine) === "ready" && engine.features().rvc && !missingVoiceFiles(engine.features()).length;
}
