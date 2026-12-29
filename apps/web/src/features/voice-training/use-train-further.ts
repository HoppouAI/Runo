import { useNavigate } from "react-router";
import type { VoiceModel } from "@runo/shared";
import { useVoiceModels } from "@/features/voice-models/use-voice-models";
import { useVoiceStore } from "@/features/voice-models/voice-store";
import { useTrainStore } from "./train-store";
import { isTraining, useCanTrain, useVoiceTrainings } from "./use-voice-training";

function nextName(name: string, taken: string[]) {
  const [, stem = name, number] = /^(.*\S)\s+(\d{1,3})$/.exec(name) ?? [];
  for (let n = Number(number ?? 1) + 1; ; n++) {
    const next = `${stem.slice(0, 76)} ${n}`;
    if (!taken.includes(next)) return next;
  }
}

export function useTrainFurther() {
  const canTrain = useCanTrain();
  const trainings = useVoiceTrainings().data?.trainings ?? [];
  const voices = useVoiceModels().data?.voices ?? [];
  const navigate = useNavigate();
  if (!canTrain) return null;
  return (voice: VoiceModel) => {
    const usable = trainings.filter((t) => t.recordings && !isTraining(t));
    const before = usable.find((t) => t.voiceId === voice.id) ?? usable.find((t) => t.baseId === voice.id);
    const recordings = before ? { id: before.id, seconds: before.audioSeconds } : null;
    useTrainStore.getState().further({ voiceId: voice.id, speaker: 0, recordings }, nextName(voice.name, voices.map((v) => v.name)));
    useVoiceStore.getState().set({ panel: "training" });
    void navigate("/voice/train");
  };
}
