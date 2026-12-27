import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ConnectorAnswer, ConnectorAskView, ConnectorKeyCreate, ConnectorNewKey, ConnectorState } from "@runo/shared";
import { api } from "@/lib/api";

const stateKey = ["connector"] as const;

export function useConnector() {
  return useQuery({ queryKey: stateKey, queryFn: () => api.get<ConnectorState>("/connector"), refetchOnWindowFocus: true });
}

export function useNewConnectorKey() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (body: ConnectorKeyCreate) => api.post<ConnectorNewKey>("/connector/keys", body), onSuccess: () => void client.invalidateQueries({ queryKey: stateKey }) });
}

export function useRemoveGrant() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api.del(`/connector/grants/${id}`), onSuccess: () => void client.invalidateQueries({ queryKey: stateKey }) });
}

export function useConnectorAsk(search: string) {
  return useQuery({ queryKey: ["connector-ask", search], queryFn: () => api.get<ConnectorAskView>(`/connector/ask${search}`), retry: false });
}

export function useAnswerAsk() {
  return useMutation({ mutationFn: (body: ConnectorAnswer) => api.post<{ url: string }>("/connector/answer", body), onSuccess: ({ url }) => window.location.assign(url) });
}
