import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceRange } from "@opensuno/shared";

export function useSegmentPlayer(url: string | null, ranges: VoiceRange[]) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const frame = useRef<number>(0);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState<number | null>(null);
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const key = sorted.map((r) => `${r.start}-${r.end}`).join(",");

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    audio.current?.pause();
    setPlaying(false);
    setPosition(null);
  }, []);

  useEffect(() => {
    if (!url) return;
    const el = new Audio(url);
    el.preload = "auto";
    audio.current = el;
    return () => {
      cancelAnimationFrame(frame.current);
      el.pause();
      el.src = "";
      audio.current = null;
    };
  }, [url]);

  useEffect(() => {
    stop();
  }, [key, stop]);

  const tick = useCallback(() => {
    const el = audio.current;
    if (!el) return;
    const t = el.currentTime;
    const current = sorted.find((r) => t >= r.start - 0.05 && t < r.end);
    if (!current) {
      const next = sorted.find((r) => r.start > t);
      if (next) el.currentTime = next.start;
      else {
        stop();
        return;
      }
    }
    setPosition(el.currentTime);
    frame.current = requestAnimationFrame(tick);
  }, [sorted, stop]);

  const play = useCallback(async () => {
    const el = audio.current;
    const first = sorted[0];
    if (!el || !first) return;
    el.currentTime = first.start;
    try {
      await el.play();
    } catch {
      return;
    }
    setPlaying(true);
    frame.current = requestAnimationFrame(tick);
  }, [sorted, tick]);

  const toggle = useCallback(() => {
    if (playing) stop();
    else void play();
  }, [playing, play, stop]);

  return { playing, position, toggle, stop };
}
