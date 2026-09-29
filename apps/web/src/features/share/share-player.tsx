import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Pause, Play, RotateCcw, RotateCw, Volume1, Volume2, VolumeX } from "lucide-react";
import type { SharedSong } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { songArtUrl } from "@/lib/format";
import { ProgressBar } from "@/features/player/progress-bar";

const volumeKey = "opensuno-share-volume";
const defaultVolume = 0.6;

function storedVolume() {
  try {
    const raw = localStorage.getItem(volumeKey);
    const v = raw === null ? defaultVolume : Number(raw);
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : defaultVolume;
  } catch {
    return defaultVolume;
  }
}

export type ShareAudio = ReturnType<typeof useShareAudio>;

export function useShareAudio(song: SharedSong, start: number) {
  const ref = useRef<HTMLAudioElement>(null);
  const counted = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(song.duration);
  const [volume, setVolumeState] = useState(storedVolume);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (ref.current) ref.current.volume = muted ? 0 : volume;
  }, [volume, muted]);

  const toggle = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.paused) return el.pause();
    void el.play().catch(() => toast.error("The browser blocked playback, press play again"));
    if (!counted.current) {
      counted.current = true;
      void api.post(`/share/${song.token}/play`).catch(() => undefined);
    }
  }, [song.token]);

  const seek = useCallback((seconds: number) => {
    const el = ref.current;
    const at = Math.max(0, Math.min(seconds, el && Number.isFinite(el.duration) ? el.duration : seconds));
    if (el) el.currentTime = at;
    setPosition(at);
  }, []);

  const setVolume = (v: number) => {
    const next = Math.min(1, Math.max(0, v));
    setVolumeState(next);
    setMuted(false);
    try {
      localStorage.setItem(volumeKey, String(next));
    } catch {
      return;
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(target.tagName))) return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowRight") seek((ref.current?.currentTime ?? 0) + 5);
      else if (e.key === "ArrowLeft") seek((ref.current?.currentTime ?? 0) - 5);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, seek]);

  const element = (
    <audio
      ref={ref}
      src={`/media/share/${song.token}.mp3`}
      preload="metadata"
      onLoadedMetadata={(e) => {
        const el = e.currentTarget;
        el.volume = muted ? 0 : volume;
        if (Number.isFinite(el.duration)) setDuration(el.duration);
        if (start > 0 && start < el.duration) {
          el.currentTime = start;
          setPosition(start);
        }
      }}
      onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)}
    />
  );

  return { element, playing, position, duration, volume, muted, toggle, seek, setVolume, toggleMute: () => setMuted((m) => !m) };
}

export function SharePlayerBar({ song, audio }: { song: SharedSong; audio: ShareAudio }) {
  const { playing, position, duration, volume, muted, toggle, seek, setVolume, toggleMute } = audio;
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return (
    <footer className="fixed inset-x-0 bottom-0 z-20 overflow-hidden bg-background-secondary text-sm font-medium after:pointer-events-none after:absolute after:inset-x-0 after:top-0 after:border-t after:border-border-primary">
      <div aria-hidden="true" className="absolute inset-0 overflow-clip">
        <div className="absolute inset-0 scale-125 bg-cover bg-center blur-2xl" style={{ backgroundImage: `url(${songArtUrl(song.artSeed)})` }} />
        <div className="absolute inset-0 bg-background-secondary/85" />
      </div>
      <ProgressBar position={position} duration={duration} onSeek={seek} className="relative px-4 pt-2 sm:hidden" />
      <div className="relative flex h-16 items-center gap-2 px-4 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <img src={songArtUrl(song.artSeed)} alt="" className="size-10 shrink-0 rounded-md object-cover" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm leading-5 font-medium">{song.title}</span>
            <span className="truncate text-xs leading-4 text-foreground-tertiary">{song.owner.displayName}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-1 sm:w-[min(36rem,45vw)]">
          <div className="flex items-center gap-2">
            <Button variant="inherit" size="icon-xs" aria-label="Back 10 seconds" onClick={() => seek(position - 10)} className="hidden sm:inline-flex">
              <RotateCcw size={16} strokeWidth={1.75} />
            </Button>
            <Button variant="inherit" size="icon-xs" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
              {playing ? <Pause size={20} strokeWidth={0} fill="currentColor" /> : <Play size={20} strokeWidth={0} fill="currentColor" className="ml-0.5" />}
            </Button>
            <Button variant="inherit" size="icon-xs" aria-label="Forward 10 seconds" onClick={() => seek(position + 10)} className="hidden sm:inline-flex">
              <RotateCw size={16} strokeWidth={1.75} />
            </Button>
          </div>
          <ProgressBar position={position} duration={duration} onSeek={seek} className="hidden w-full sm:flex" />
        </div>

        <div className="flex flex-1 items-center justify-end gap-1">
          {song.allowDownload && (
            <a href={`/media/share/${song.token}.mp3?download`} download aria-label="Download MP3" className="hidden size-8 items-center justify-center rounded-full hover:bg-background-glass-thin sm:inline-flex">
              <Download size={16} strokeWidth={1.75} />
            </a>
          )}
          <Button variant="inherit" size="icon-xs" aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>
            <VolumeIcon size={16} strokeWidth={1.75} />
          </Button>
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="h-1 w-16 cursor-pointer appearance-none rounded-full bg-background-glass-dense accent-foreground-primary sm:w-24"
          />
        </div>
      </div>
    </footer>
  );
}
