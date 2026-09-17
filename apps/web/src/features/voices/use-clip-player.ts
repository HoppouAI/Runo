import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceRange } from "@opensuno/shared";
import { usePlayer } from "@/features/player/player-store";

type Mode = { kind: "free" } | { kind: "until"; end: number } | { kind: "parts"; parts: VoiceRange[]; index: number };

export type ClipPlayer = {
  playing: boolean;
  position: number;
  mode: Mode["kind"];
  seek: (t: number) => void;
  playFrom: (t?: number) => void;
  playRange: (r: VoiceRange) => void;
  playParts: (parts: VoiceRange[]) => void;
  pause: () => void;
  toggle: () => void;
};

export function useClipPlayer(url: string | null, duration: number): ClipPlayer {
  const audio = useRef<HTMLAudioElement | null>(null);
  const frame = useRef(0);
  const modeRef = useRef<Mode>({ kind: "free" });
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [mode, setMode] = useState<Mode>({ kind: "free" });

  const pause = useCallback(() => {
    cancelAnimationFrame(frame.current);
    audio.current?.pause();
    setPlaying(false);
  }, []);

  useEffect(() => {
    if (!url) return;
    const el = new Audio(url);
    el.preload = "auto";
    audio.current = el;
    setPosition(0);
    setPlaying(false);
    return () => {
      cancelAnimationFrame(frame.current);
      el.pause();
      el.src = "";
      audio.current = null;
    };
  }, [url]);

  useEffect(() => {
    if (!playing) return;
    return usePlayer.subscribe((s, prev) => {
      if (s.playing && !prev.playing) pause();
    });
  }, [playing, pause]);

  const setModeBoth = (m: Mode) => {
    modeRef.current = m;
    setMode(m);
  };

  const tick = useCallback(() => {
    const el = audio.current;
    if (!el) return;
    const m = modeRef.current;
    let t = el.currentTime;
    if (m.kind === "until" && t >= m.end - 0.03) {
      el.pause();
      setPosition(m.end);
      setPlaying(false);
      return;
    }
    if (m.kind === "parts") {
      const cur = m.parts[m.index];
      if (!cur || t >= cur.end - 0.03) {
        const next = m.parts[m.index + 1];
        if (!next) {
          el.pause();
          setPosition(cur?.end ?? t);
          setPlaying(false);
          return;
        }
        setModeBoth({ ...m, index: m.index + 1 });
        el.currentTime = next.start;
        t = next.start;
      }
    }
    if (el.ended || (duration > 0 && t >= duration)) {
      setPosition(duration);
      setPlaying(false);
      return;
    }
    setPosition(t);
    frame.current = requestAnimationFrame(tick);
  }, [duration]);

  const start = useCallback(
    async (from: number, m: Mode) => {
      const el = audio.current;
      if (!el) return;
      cancelAnimationFrame(frame.current);
      setModeBoth(m);
      el.currentTime = Math.max(0, Math.min(from, duration));
      setPosition(el.currentTime);
      if (usePlayer.getState().playing) usePlayer.getState().setPlaying(false);
      try {
        await el.play();
      } catch {
        return;
      }
      setPlaying(true);
      frame.current = requestAnimationFrame(tick);
    },
    [duration, tick],
  );

  const seek = useCallback(
    (t: number) => {
      const el = audio.current;
      const clamped = Math.max(0, Math.min(t, duration));
      setPosition(clamped);
      if (el) el.currentTime = clamped;
      if (modeRef.current.kind !== "free") setModeBoth({ kind: "free" });
    },
    [duration],
  );

  const playFrom = useCallback((t?: number) => void start(t ?? audio.current?.currentTime ?? 0, { kind: "free" }), [start]);
  const playRange = useCallback((r: VoiceRange) => void start(r.start, { kind: "until", end: r.end }), [start]);
  const playParts = useCallback(
    (parts: VoiceRange[]) => {
      const sorted = [...parts].sort((a, b) => a.start - b.start);
      const first = sorted[0];
      if (first) void start(first.start, { kind: "parts", parts: sorted, index: 0 });
    },
    [start],
  );

  const toggle = useCallback(() => {
    if (playing) pause();
    else {
      const el = audio.current;
      const at = el && el.currentTime < duration - 0.05 ? el.currentTime : 0;
      void start(at, { kind: "free" });
    }
  }, [playing, pause, start, duration]);

  return { playing, position, mode: mode.kind, seek, playFrom, playRange, playParts, pause, toggle };
}
