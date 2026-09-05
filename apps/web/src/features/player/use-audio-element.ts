import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { songAudioUrl } from "@/lib/format";
import { onServerEvent } from "@/lib/use-server-events";
import { songKeys } from "@/features/songs/use-songs";
import { usePlayer } from "./player-store";

export function useAudioElement() {
  const ref = useRef<HTMLAudioElement | null>(null);
  const client = useQueryClient();
  const current = usePlayer((s) => s.queue[s.index] ?? null);
  const playing = usePlayer((s) => s.playing);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const seekTo = usePlayer((s) => s.seekTo);
  const countedRef = useRef<string | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    ref.current = audio;
    const store = usePlayer.getState;
    const onTime = () => store().setProgress(audio.currentTime, Number.isFinite(audio.duration) ? audio.duration : 0);
    const onEnded = () => store().next();
    const onPlay = () => store().setPlaying(true);
    const onPause = () => {
      if (!audio.ended) store().setPlaying(false);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("durationchange", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("durationchange", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      ref.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    if (!current || current.status !== "done") {
      audio.removeAttribute("src");
      audio.load();
      return;
    }
    const full = new URL(songAudioUrl(current.id), window.location.origin).href;
    if (audio.src !== full) {
      audio.src = full;
      audio.load();
      if (countedRef.current !== current.id) {
        countedRef.current = current.id;
        void api
          .post(`/songs/${current.id}/play`)
          .then(() => client.invalidateQueries({ queryKey: songKeys.all }))
          .catch(() => undefined);
      }
    }
  }, [current, client]);

  useEffect(() => {
    const audio = ref.current;
    if (!audio || !audio.src) return;
    if (playing) void audio.play().catch(() => usePlayer.getState().setPlaying(false));
    else audio.pause();
  }, [playing, current]);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    const audio = ref.current;
    if (!audio || seekTo === null) return;
    audio.currentTime = seekTo;
    usePlayer.getState().consumeSeek();
  }, [seekTo]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (event.type === "song") usePlayer.getState().updateSong(event.song);
      if (event.type === "songRemoved") usePlayer.getState().removeSong(event.id);
    });
  }, []);
}
