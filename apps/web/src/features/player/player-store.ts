import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { isFullSong, toSongSummary, type SongSummary as Song } from "@runo/shared";

const slimSong = (song: Song) => (isFullSong(song) ? toSongSummary(song) : song);

export type RepeatMode = "off" | "all" | "one";

export type LiveStream = { live: boolean; buffered: number; waiting: boolean };

type PlayerState = {
  queue: Song[];
  index: number;
  playing: boolean;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  seekTo: number | null;
  stream: LiveStream | null;
  current: () => Song | null;
  play: (song: Song, queue?: Song[]) => void;
  playQueue: (queue: Song[], index?: number) => void;
  toggle: () => void;
  setPlaying: (playing: boolean) => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  consumeSeek: () => void;
  setProgress: (position: number, duration: number) => void;
  setStream: (stream: LiveStream | null) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  enqueue: (song: Song) => void;
  playNext: (song: Song) => void;
  removeFromQueue: (index: number) => void;
  updateSong: (song: Song) => void;
  removeSong: (id: string) => void;
  clear: () => void;
};

const pick = (queue: Song[], index: number, shuffle: boolean, repeat: RepeatMode, dir: 1 | -1) => {
  if (queue.length === 0) return -1;
  if (shuffle && queue.length > 1) {
    let r = index;
    while (r === index) r = Math.floor(Math.random() * queue.length);
    return r;
  }
  const next = index + dir;
  if (next >= 0 && next < queue.length) return next;
  if (repeat === "all") return (next + queue.length) % queue.length;
  return -1;
};

const safeStorage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      return;
    }
  },
  removeItem: (key: string) => localStorage.removeItem(key),
};

export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
      queue: [],
      index: -1,
      playing: false,
      position: 0,
      duration: 0,
      volume: 0.9,
      muted: false,
      shuffle: false,
      repeat: "off",
      seekTo: null,
      stream: null,
      current: () => get().queue[get().index] ?? null,
      play: (song, queue) => {
        const list = queue ? queue.map(slimSong) : get().queue.some((s) => s.id === song.id) ? get().queue : [...get().queue, slimSong(song)];
        const index = list.findIndex((s) => s.id === song.id);
        set({ queue: list, index, playing: true, position: 0, seekTo: 0 });
      },
      playQueue: (queue, index = 0) => set({ queue: queue.map(slimSong), index, playing: queue.length > 0, position: 0, seekTo: 0 }),
      toggle: () => set((s) => ({ playing: s.index >= 0 ? !s.playing : false })),
      setPlaying: (playing) => set({ playing }),
      next: () => {
        const s = get();
        if (s.repeat === "one") return set({ seekTo: 0, playing: true });
        const i = pick(s.queue, s.index, s.shuffle, s.repeat, 1);
        if (i < 0) return set({ playing: false, position: s.duration });
        set({ index: i, playing: true, position: 0, seekTo: 0 });
      },
      prev: () => {
        const s = get();
        if (s.position > 3) return set({ seekTo: 0 });
        const i = pick(s.queue, s.index, false, s.repeat, -1);
        if (i < 0) return set({ seekTo: 0 });
        set({ index: i, playing: true, position: 0, seekTo: 0 });
      },
      seek: (seconds) => set({ seekTo: seconds, position: seconds }),
      consumeSeek: () => set({ seekTo: null }),
      setProgress: (position, duration) => set({ position, duration }),
      setStream: (stream) => set({ stream }),
      setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)), muted: false }),
      toggleMute: () => set((s) => ({ muted: !s.muted })),
      toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
      cycleRepeat: () => set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" })),
      enqueue: (song) => set((s) => (s.queue.some((q) => q.id === song.id) ? {} : { queue: [...s.queue, slimSong(song)], index: s.index < 0 ? 0 : s.index })),
      playNext: (song) =>
        set((s) => {
          const queue = s.queue.filter((q) => q.id !== song.id);
          const at = Math.min(queue.length, Math.max(0, s.index + 1));
          queue.splice(at, 0, slimSong(song));
          return { queue, index: s.index < 0 ? 0 : s.index };
        }),
      removeFromQueue: (index) =>
        set((s) => {
          const queue = s.queue.filter((_, i) => i !== index);
          const current = s.index === index ? Math.min(index, queue.length - 1) : s.index > index ? s.index - 1 : s.index;
          return { queue, index: current, playing: queue.length ? s.playing : false };
        }),
      updateSong: (song) => set((s) => (s.queue.some((q) => q.id === song.id) ? { queue: s.queue.map((q) => (q.id === song.id ? slimSong(song) : q)) } : {})),
      removeSong: (id) => {
        const i = get().queue.findIndex((q) => q.id === id);
        if (i >= 0) get().removeFromQueue(i);
      },
      clear: () => set({ queue: [], index: -1, playing: false, position: 0, duration: 0 }),
    }),
    {
      name: "runo-player",
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ volume: s.volume, muted: s.muted, shuffle: s.shuffle, repeat: s.repeat, queue: s.queue, index: s.index }),
      merge: (saved, current) => {
        const state = (saved ?? {}) as Partial<PlayerState>;
        const queue = (state.queue ?? []).map((song) => {
          const { lyrics: _lyrics, requestJson: _request, ...rest } = song as Song & { lyrics?: string; requestJson?: string };
          return rest;
        });
        return { ...current, ...state, queue };
      },
    },
  ),
);
