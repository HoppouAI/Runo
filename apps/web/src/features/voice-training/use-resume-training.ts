import type { VoiceModel } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { useVoiceStore } from "@/features/voice-models/voice-store";
import { useTrainingMutations, useVoiceTrainings } from "./use-voice-training";

export function useResumeTraining(voice: VoiceModel) {
  const training = useVoiceTrainings().data?.trainings.find((t) => t.voiceId === voice.id && t.canResume && t.step > 0 && t.step < t.steps);
  const { resume } = useTrainingMutations();
  if (!training) return null;
  const go = () =>
    resume.mutate(training.id, {
      onSuccess: () => {
        useVoiceStore.getState().set({ panel: "training" });
        toast.success(`${training.name} goes on from step ${training.step.toLocaleString("en-US")}`);
      },
      onError: (err) => toast.error(err.message),
    });
  return { training, go, busy: resume.isPending };
}
