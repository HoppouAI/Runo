import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onDone: (blob: Blob, name: string) => void };

type Phase = "idle" | "recording" | "review";

function pickMime() {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
}

export function RecordDialog({ open, onOpenChange, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const raf = useRef(0);
  const audioCtx = useRef<AudioContext | null>(null);

  const cleanup = () => {
    cancelAnimationFrame(raf.current);
    recorder.current?.state !== "inactive" && recorder.current?.stop();
    stream.current?.getTracks().forEach((t) => t.stop());
    void audioCtx.current?.close();
    recorder.current = null;
    stream.current = null;
    audioCtx.current = null;
  };

  const reset = () => {
    cleanup();
    if (url) URL.revokeObjectURL(url);
    setUrl("");
    setBlob(null);
    setSeconds(0);
    setLevel(0);
    setError("");
    setPhase("idle");
  };

  useEffect(() => {
    if (!open) reset();
    return cleanup;
  }, [open]);

  useEffect(() => {
    if (phase !== "recording") return;
    const started = Date.now();
    const tick = setInterval(() => setSeconds((Date.now() - started) / 1000), 200);
    return () => clearInterval(tick);
  }, [phase]);

  const start = async () => {
    setError("");
    usePlayer.getState().setPlaying(false);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      stream.current = media;
      const ctx = new AudioContext();
      audioCtx.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(media).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const meter = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
        setLevel(peak);
        raf.current = requestAnimationFrame(meter);
      };
      meter();
      chunks.current = [];
      const mime = pickMime();
      const rec = new MediaRecorder(media, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        const out = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        setBlob(out);
        setUrl(URL.createObjectURL(out));
        setPhase("review");
        cancelAnimationFrame(raf.current);
        stream.current?.getTracks().forEach((t) => t.stop());
      };
      recorder.current = rec;
      rec.start(250);
      setPhase("recording");
    } catch (err) {
      setError(err instanceof Error && err.name === "NotAllowedError" ? "Microphone access was blocked. Allow it in the browser and try again." : "Could not start the microphone.");
    }
  };

  const stop = () => recorder.current?.stop();

  const use = () => {
    if (!blob) return;
    const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
    onDone(blob, `Recording ${new Date().toLocaleString()}.${ext}`);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record audio"
      description="Hum a melody, sing a hook or play something, then use it as the source."
      footer={
        phase === "review" ? (
          <>
            <Button variant="tertiary" size="md" onClick={reset}>
              Record again
            </Button>
            <Button variant="primary" size="md" onClick={use}>
              Use this recording
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="flex flex-col items-center gap-4 py-2">
        <div className="relative flex size-28 items-center justify-center">
          <span className={cn("absolute inset-0 rounded-full bg-accent-brand/20 transition-transform duration-75", phase === "recording" ? "opacity-100" : "opacity-0")} style={{ transform: `scale(${1 + level * 0.6})` }} />
          {phase === "recording" ? (
            <Button variant="danger" size="icon-lg" aria-label="Stop recording" onClick={stop} className="relative z-1 size-20 bg-accent-error text-white hover:bg-accent-error/90">
              <Square size={24} fill="currentColor" strokeWidth={0} />
            </Button>
          ) : (
            <Button variant={phase === "review" ? "standard" : "primary"} size="icon-lg" aria-label="Start recording" onClick={start} disabled={phase === "review"} className="relative z-1 size-20">
              <Mic size={26} strokeWidth={1.75} />
            </Button>
          )}
        </div>
        <p className="font-mono text-2xl tabular-nums">{formatDuration(seconds)}</p>
        {phase === "review" && url && <audio controls src={url} onPlay={() => usePlayer.getState().setPlaying(false)} className="w-full" />}
        {error && <p className="text-center text-sm text-accent-error">{error}</p>}
        {phase === "idle" && !error && <p className="text-center text-sm text-foreground-tertiary">Press the mic to start. Recordings longer than 10 minutes cannot be used.</p>}
      </div>
    </Dialog>
  );
}
