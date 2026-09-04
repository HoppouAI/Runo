import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ServerEvent } from "@opensuno/shared";
import { toast } from "@/components/ui/toaster";
import { engineKeys } from "@/features/engine/use-engine";

type Handler = (event: ServerEvent) => void;
const handlers = new Set<Handler>();

export function onServerEvent(handler: Handler) {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

export function useServerEvents() {
  const client = useQueryClient();
  useEffect(() => {
    let source: EventSource | null = null;
    let retry = 1000;
    let closed = false;

    const connect = () => {
      source = new EventSource("/api/events");
      source.onopen = () => {
        retry = 1000;
      };
      source.onmessage = () => undefined;
      for (const type of ["song", "songRemoved", "job", "engine", "download", "log", "progress", "toast"]) {
        source.addEventListener(type, (raw) => {
          const event = JSON.parse((raw as MessageEvent).data) as ServerEvent;
          dispatch(event);
        });
      }
      source.onerror = () => {
        source?.close();
        if (closed) return;
        setTimeout(connect, retry);
        retry = Math.min(retry * 2, 10000);
      };
    };

    const dispatch = (event: ServerEvent) => {
      if (event.type === "toast") toast[event.level](event.message);
      if (event.type === "engine") client.setQueryData(engineKeys.status, event.status);
      if (event.type === "song" || event.type === "songRemoved") {
        void client.invalidateQueries({ queryKey: ["songs"] });
        void client.invalidateQueries({ queryKey: ["playlists"] });
      }
      if (event.type === "job") void client.invalidateQueries({ queryKey: ["jobs"] });
      handlers.forEach((h) => h(event));
    };

    connect();
    return () => {
      closed = true;
      source?.close();
    };
  }, [client]);
}
