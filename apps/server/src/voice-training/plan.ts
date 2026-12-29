import { voiceBatch, voicePresetInfo, type VoiceModel, type VoiceTraining } from "@runo/shared";
import { newId, nowIso } from "../db/database";
import type { StoredTraining, TrainRequest } from "../db/repos/voice-trainings";

export const planned = ({ training, request }: StoredTraining): TrainRequest => ({ ...request, settings: { ...request.settings, steps: training.steps, batch: request.settings.batch || voiceBatch[request.kind] } });

export const pretrainedNeed = ({ kind, settings }: TrainRequest) => (kind === "rvc" ? (settings.rate ? `${settings.pretrained}:${settings.rate}` : settings.pretrained) : undefined);

export const needOf = (request: TrainRequest) => ({ further: !!request.base, pretrained: pretrainedNeed(request) });

export function newTraining(request: TrainRequest, about: { sources: number; seconds: number; base?: VoiceModel; pretrained?: string }): VoiceTraining {
  return {
    id: newId(),
    name: request.name,
    kind: request.kind,
    pretrained: request.kind === "rvc" ? (about.pretrained ?? request.settings.pretrained) : "",
    rate: request.kind === "rvc" ? request.settings.rate : 0,
    patience: 0,
    preset: request.preset,
    status: "waiting",
    message: "",
    percent: 0,
    secondsLeft: null,
    step: 0,
    steps: request.settings.steps || voicePresetInfo[request.preset].steps,
    sources: about.sources,
    audioSeconds: about.seconds,
    warnings: [],
    points: [],
    keptStep: 0,
    early: false,
    autoStop: request.settings.autoStop,
    reason: "",
    gainStep: 0,
    epoch: 0,
    stepMs: 0,
    memoryMb: 0,
    cardMb: 0,
    card: "",
    seconds: 0,
    stopping: false,
    canResume: false,
    voiceId: null,
    baseId: about.base?.id ?? null,
    baseName: about.base?.name ?? "",
    startScore: null,
    recordings: false,
    serverId: "",
    where: "",
    createdAt: nowIso(),
  };
}
