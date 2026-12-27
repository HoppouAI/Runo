import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toaster";
import { engineKeys } from "@/features/engine/use-engine";
import { useProgress } from "@/features/engine/progress-store";
import { useStreams } from "@/features/player/stream-store";
import { api } from "@/lib/api";
import { markEventsSeen } from "@/lib/event-health";
import { applySongEvent, applySongRemoved } from "@/features/songs/use-songs";
import { ServerEvent, type Progress, type QueueSnapshot, type SongStream } from "@runo/shared";

type Handler = (event: ServerEvent) => void;
const handlers = new Set<Handler>();
const staleAfterMs = 12000;
const eventTypes = ServerEvent.options.map((o) => o.shape.type.value);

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
    let opened = 0;
    let lastSeen = Date.now();

    const refreshAll = () => {
      void client.invalidateQueries({ queryKey: ["songs"] });
      void client.invalidateQueries({ queryKey: ["jobs"] });
      void client.invalidateQueries({ queryKey: ["playlists"] });
      void client.invalidateQueries({ queryKey: engineKeys.status });
      void client.invalidateQueries({ queryKey: engineKeys.yue2 });
    };

    const connect = () => {
      source?.close();
      source = new EventSource("/api/events");
      lastSeen = Date.now();
      source.onopen = () => {
        retry = 1000;
        opened += 1;
        lastSeen = Date.now();
        if (opened > 1) {
          useProgress.getState().reset();
          refreshAll();
        }
        void api
          .get<{ progress: Progress[]; queue: QueueSnapshot; streams?: SongStream[] }>("/jobs")
          .then((data) => {
            useProgress.getState().seed(data.progress, data.queue);
            useStreams.getState().seed(data.streams ?? []);
          })
          .catch(() => undefined);
      };
      source.onmessage = () => undefined;
      const seen = () => {
        lastSeen = Date.now();
        markEventsSeen();
      };
      for (const type of ["hello", "ping"]) source.addEventListener(type, seen);
      for (const type of eventTypes) {
        source.addEventListener(type, (raw) => {
          seen();
          const event = JSON.parse((raw as MessageEvent).data) as ServerEvent;
          dispatch(event);
        });
      }
      source.onerror = () => {
        source?.close();
        if (closed) return;
        setTimeout(connect, retry);
        retry = Math.min(retry * 2, 3000);
      };
    };

    const watchdog = setInterval(() => {
      if (closed || Date.now() - lastSeen < staleAfterMs) return;
      connect();
    }, 3000);

    const dispatch = (event: ServerEvent) => {
      if (event.type === "toast") toast[event.level](event.message, { title: event.title });
      if (event.type === "engine") client.setQueryData(engineKeys.status, event.status);
      if (event.type === "yue2") client.setQueryData(engineKeys.yue2, event.status);
      if (event.type === "flash") client.setQueryData(engineKeys.flash, event.status);
      if (event.type === "songStream") useStreams.getState().set(event.stream);
      if (event.type === "songRemoved") useStreams.getState().remove(event.id);
      if (event.type === "progress") useProgress.getState().set(event.progress, event.jobId);
      if (event.type === "queue") useProgress.getState().setQueue(event.queue);
      if (event.type === "maintenance") void client.invalidateQueries({ queryKey: ["settings"] });
      if (event.type === "studio") void client.invalidateQueries({ queryKey: ["studio", "projects"] });
      if (event.type === "song") applySongEvent(event.song);
      if (event.type === "songRemoved") applySongRemoved(event.id);
      if (event.type === "job") {
        void client.invalidateQueries({ queryKey: ["jobs"] });
        if (event.job.stage === "done" || event.job.stage === "failed" || event.job.stage === "cancelled") {
          void client.invalidateQueries({ queryKey: ["songs", "list"] });
          void client.invalidateQueries({ queryKey: ["songs", "feed"] });
        }
      }
      handlers.forEach((h) => h(event));
    };

    let polling = false;
    const poll = setInterval(() => {
      if (closed || polling || document.hidden || Object.keys(useProgress.getState().jobs).length === 0) return;
      polling = true;
      void api
        .get<{ streams?: SongStream[] }>("/jobs")
        .then((data) => useStreams.getState().seed(data.streams ?? []))
        .catch(() => undefined)
        .finally(() => {
          polling = false;
        });
    }, 3000);

    connect();
    return () => {
      closed = true;
      clearInterval(watchdog);
      clearInterval(poll);
      source?.close();
    };
  }, [client]);
}
