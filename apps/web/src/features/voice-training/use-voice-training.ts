import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { voiceTrainActive, type VoiceTrainClip, type VoiceTrainerStatus, type VoiceTraining, type VoiceTrainingList, type VoiceTrainRequest } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked, type Transfer } from "@/lib/chunked-upload";
import { onServerEvent } from "@/lib/use-server-events";
import { useIsStaff } from "@/features/auth/use-auth";

const key = ["voice-training"] as const;
const trainerKey = ["voice-trainer"] as const;

export const isTraining = (t: VoiceTraining) => voiceTrainActive.includes(t.status);

export function useVoiceTrainings() {
  const client = useQueryClient();
  useEffect(
    () =>
      onServerEvent((event) => {
        if (event.type !== "voiceTraining") return;
        const old = client.getQueryData<VoiceTrainingList>(key)?.trainings.find((t) => t.id === event.training.id);
        client.setQueryData<VoiceTrainingList>(key, (data) => data && { ...data, trainings: data.trainings.map((t) => (t.id === event.training.id ? event.training : t)) });
        if (!old || old.status === event.training.status) return;
        void client.invalidateQueries({ queryKey: key });
        if (event.training.voiceId && !isTraining(event.training)) void client.invalidateQueries({ queryKey: ["voice-models"] });
      }),
    [client],
  );
  return useQuery({ queryKey: key, queryFn: () => api.get<VoiceTrainingList>("/voice-training"), refetchInterval: (q) => (q.state.data?.trainings.some(isTraining) ? 15_000 : false) });
}

export function useCanTrain() {
  const staff = useIsStaff();
  const trainer = useVoiceTrainings().data?.trainer;
  return trainer === "ready" || (staff && (trainer === "missing" || trainer === "installing"));
}

export async function uploadClip(file: Blob, name: string, onProgress?: (t: Transfer) => void) {
  const chunkId = await uploadChunked(file, name, onProgress);
  return api.post<VoiceTrainClip>("/voice-training/clips", { chunkId });
}

export const dropClip = (id: string) => void api.del(`/voice-training/clips/${id}`).catch(() => undefined);

export function useTrainingMutations() {
  const client = useQueryClient();
  const onSuccess = () => void client.invalidateQueries({ queryKey: key });
  const start = useMutation({ mutationFn: (body: VoiceTrainRequest) => api.post<VoiceTraining>("/voice-training", body), onSuccess });
  const stop = useMutation({ mutationFn: (id: string) => api.post<VoiceTraining>(`/voice-training/${id}/stop`), onSuccess });
  const resume = useMutation({ mutationFn: (id: string) => api.post<VoiceTraining>(`/voice-training/${id}/resume`), onSuccess });
  const remove = useMutation({ mutationFn: (id: string) => api.del(`/voice-training/${id}`), onSuccess });
  return { start, stop, resume, remove };
}

export function useTrainer() {
  const client = useQueryClient();
  const status = useQuery({ queryKey: trainerKey, queryFn: () => api.get<VoiceTrainerStatus>("/voice-trainer"), refetchInterval: (q) => (q.state.data?.state === "installing" ? 1000 : false) });
  const state = status.data?.state;
  useEffect(() => {
    if (state) void client.invalidateQueries({ queryKey: key });
  }, [client, state]);
  const onSuccess = (data: VoiceTrainerStatus) => client.setQueryData(trainerKey, data);
  const install = useMutation({ mutationFn: () => api.post<VoiceTrainerStatus>("/voice-trainer/install"), onSuccess });
  const cancel = useMutation({ mutationFn: () => api.post<VoiceTrainerStatus>("/voice-trainer/cancel"), onSuccess });
  const remove = useMutation({ mutationFn: () => api.del<VoiceTrainerStatus>("/voice-trainer"), onSuccess });
  return { status: status.data, install, cancel, remove };
}
