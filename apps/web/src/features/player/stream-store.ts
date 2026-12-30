import { create } from "zustand";
import type { Song, SongStream } from "@runo/shared";
import { formatDuration } from "@/lib/format";

type StreamState = {
  streams: Record<string, SongStream>;
  set: (stream: SongStream) => void;
  seed: (list: SongStream[]) => void;
  remove: (songId: string) => void;
};

export const useStreams = create<StreamState>((set) => ({
  streams: {},
  set: (stream) => set((s) => ({ streams: { ...s.streams, [stream.songId]: stream } })),
  seed: (list) =>
    set((s) => {
      const fresh = list.filter((l) => {
        const had = s.streams[l.songId];
        return !had || l.chunks > had.chunks || (l.final && !had.final) || (!!l.plan && !had.plan);
      });
      return fresh.length ? { streams: { ...s.streams, ...Object.fromEntries(fresh.map((l) => [l.songId, l])) } } : {};
    }),
  remove: (songId) =>
    set((s) => {
      if (!s.streams[songId]) return {};
      const { [songId]: _, ...rest } = s.streams;
      return { streams: rest };
    }),
}));

export function streamable(song: Pick<Song, "id" | "status"> | null, stream: SongStream | null | undefined) {
  if (!song || !stream || stream.chunks === 0) return false;
  return song.status !== "done" && song.status !== "failed" && song.status !== "cancelled";
}

export function useSongStream(song: Pick<Song, "id" | "status"> | null) {
  const stream = useStreams((s) => (song ? s.streams[song.id] : undefined));
  return streamable(song, stream) ? (stream ?? null) : null;
}

export function streamText(stream: SongStream, waiting = false) {
  if (stream.final) return "Finishing up";
  if (waiting) return "Waiting for the next part";
  return `Streaming, ${formatDuration(stream.seconds)} ready`;
}

export function pendingText(song: Pick<Song, "status">, stream: SongStream | null, waiting = false) {
  if (stream) return streamText(stream, waiting);
  if (song.status === "failed") return "Failed";
  if (song.status === "cancelled") return "Cancelled";
  return "Generating...";
}
