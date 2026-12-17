import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { songAudioUrl } from "@/lib/format";
import { onServerEvent } from "@/lib/use-server-events";
import { songKeys } from "@/features/songs/use-songs";
import { usePlayer } from "./player-store";
import { StreamPlayer, audioContext, unlockAudio } from "./stream-player";
import { streamable, useStreams } from "./stream-store";
import { setVisualElement } from "./visualizer-tap";

const store = usePlayer.getState;

const unlock = () => {
  if (Object.keys(useStreams.getState().streams).length > 0) audioContext();
  unlockAudio();
};

export function useAudioElement() {
  const ref = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<StreamPlayer | null>(null);
  const client = useQueryClient();
  const current = usePlayer((s) => s.queue[s.index] ?? null);
  const playing = usePlayer((s) => s.playing);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const seekTo = usePlayer((s) => s.seekTo);
  const stream = useStreams((s) => (current ? s.streams[current.id] : undefined));
  const countedRef = useRef<string | null>(null);

  const count = (id: string) => {
    if (countedRef.current === id) return;
    countedRef.current = id;
    void api
      .post(`/songs/${id}/play`)
      .then(() => client.invalidateQueries({ queryKey: songKeys.all }))
      .catch(() => undefined);
  };

  const playElement = (audio: HTMLAudioElement) => {
    void audio.play().catch(() => {
      if (audio.paused && store().playing) store().setPlaying(false);
    });
  };

  const load = (id: string, at?: number) => {
    const audio = ref.current;
    if (!audio) return;
    const full = new URL(songAudioUrl(id), window.location.origin).href;
    if (audio.src !== full) {
      audio.src = full;
      audio.load();
      count(id);
    }
    if (at !== undefined) audio.currentTime = at;
  };

  const drop = () => {
    streamRef.current?.dispose();
    streamRef.current = null;
    store().setStream(null);
  };

  const migrate = (at?: number) => {
    const live = streamRef.current;
    if (!live) return;
    const pos = at ?? live.position();
    drop();
    load(live.songId, pos);
    if (ref.current && store().playing) playElement(ref.current);
  };

  const startStream = (id: string) => {
    let waiting = false;
    const player = new StreamPlayer(id, {
      time: (position, buffered, final) => {
        store().setProgress(position, final ? buffered : 0);
        const view = store().stream;
        if (!view || view.buffered !== buffered || view.live !== !final || view.waiting !== waiting) store().setStream({ live: !final, buffered, waiting });
      },
      waiting: (w) => {
        waiting = w;
        const view = store().stream;
        if (view) store().setStream({ ...view, waiting: w });
      },
      ended: () => store().next(),
    });
    player.setVolume(store().volume, store().muted);
    streamRef.current = player;
    store().setStream({ live: true, buffered: 0, waiting: false });
    if (store().playing) player.play();
    count(id);
    return player;
  };

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    ref.current = audio;
    setVisualElement(audio);
    const onTime = () => {
      if (!streamRef.current) store().setProgress(audio.currentTime, Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const onEnded = () => store().next();
    const onState = () => {
      if (audio.ended || streamRef.current) return;
      if (store().playing !== !audio.paused) store().setPlaying(!audio.paused);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("durationchange", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onState);
    audio.addEventListener("pause", onState);
    document.addEventListener("pointerdown", unlock, true);
    document.addEventListener("keydown", unlock, true);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("durationchange", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onState);
      audio.removeEventListener("pause", onState);
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("keydown", unlock, true);
      streamRef.current?.dispose();
      streamRef.current = null;
      ref.current = null;
      setVisualElement(null);
    };
  }, []);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    const clear = () => {
      if (!audio.hasAttribute("src")) return;
      audio.removeAttribute("src");
      audio.load();
    };
    if (streamRef.current && streamRef.current.songId !== current?.id) drop();
    if (!current) return clear();
    if (current.status === "done") {
      if (streamRef.current?.active) return;
      if (streamRef.current) migrate();
      else load(current.id);
      return;
    }
    if (stream && streamable(current, stream)) {
      clear();
      (streamRef.current ?? startStream(current.id)).update(stream.chunks, stream.final);
      return;
    }
    if (streamRef.current) {
      drop();
      store().setPlaying(false);
    }
    clear();
  }, [current, stream]);

  useEffect(() => {
    const live = streamRef.current;
    if (live && current && live.songId === current.id) {
      if (playing) live.play();
      else {
        live.pause();
        if (current.status === "done") migrate();
      }
      return;
    }
    const audio = ref.current;
    if (!audio || !audio.src) return;
    if (playing) {
      if (audio.paused) playElement(audio);
    } else if (!audio.paused) audio.pause();
  }, [playing, current]);

  useEffect(() => {
    streamRef.current?.setVolume(volume, muted);
    const audio = ref.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    if (seekTo === null) return;
    const live = streamRef.current;
    if (live && current && live.songId === current.id) {
      if (current.status === "done") migrate(seekTo);
      else {
        live.seek(seekTo);
        if (store().playing) live.play();
      }
    } else if (ref.current) ref.current.currentTime = seekTo;
    store().consumeSeek();
  }, [seekTo, current]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (event.type === "song") usePlayer.getState().updateSong(event.song);
      if (event.type === "songRemoved") usePlayer.getState().removeSong(event.id);
    });
  }, []);
}
