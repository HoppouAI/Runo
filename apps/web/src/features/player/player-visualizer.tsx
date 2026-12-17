import { useEffect, useRef } from "react";
import { songArtUrl } from "@/lib/format";
import { usePlayer } from "./player-store";
import { visualAnalyser } from "./visualizer-tap";

const width = 384;
const height = 48;
const bands = 36;
type Palette = { center: string; inner: string; outer: string };
const fallback: Palette = { center: "#f0c062", inner: "#e0607e", outer: "#5aa9e6" };

function vivid(r: number, g: number, b: number) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    const [rr, gg, bb] = [r / 255, g / 255, b / 255];
    h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  }
  return { css: `hsl(${Math.round((h * 60 + 360) % 360)} ${Math.round(Math.max(s, 0.7) * 100)}% ${Math.round(Math.min(Math.max(l, 0.55), 0.68) * 100)}%)`, score: s * (1 - Math.abs(l - 0.55) * 1.4) };
}

function artColors(seed: string): Promise<Palette> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 24;
      canvas.height = 8;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return resolve(fallback);
      ctx.drawImage(img, 0, 0, 24, 8);
      const data = ctx.getImageData(0, 0, 24, 8).data;
      const picks = [0, 1, 2].map((third) => {
        let best = { css: fallback.center, score: -1 };
        for (let y = 0; y < 8; y++) {
          for (let x = third * 8; x < third * 8 + 8; x++) {
            const i = (y * 24 + x) * 4;
            const c = vivid(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0);
            if (c.score > best.score) best = c;
          }
        }
        return best.css;
      });
      resolve({ center: picks[1] ?? fallback.center, inner: picks[0] ?? fallback.inner, outer: picks[2] ?? fallback.outer });
    };
    img.onerror = () => resolve(fallback);
    img.src = songArtUrl(seed);
  });
}

function edges(analyser: AnalyserNode) {
  const hz = analyser.context.sampleRate / analyser.fftSize;
  const out = new Uint16Array(bands + 1);
  for (let i = 0; i <= bands; i++) out[i] = Math.max(1, Math.round((40 * Math.pow(14000 / 40, i / bands)) / hz));
  return out;
}

function outline(ctx: CanvasRenderingContext2D, xs: Float32Array, ys: Float32Array, mid: number) {
  const n = xs.length;
  ctx.beginPath();
  ctx.moveTo(xs[0] ?? 0, mid - (ys[0] ?? 0));
  for (let k = 1; k < n; k++) {
    const x0 = xs[k - 1] ?? 0;
    const y0 = ys[k - 1] ?? 0;
    ctx.quadraticCurveTo(x0, mid - y0, (x0 + (xs[k] ?? 0)) / 2, mid - (y0 + (ys[k] ?? 0)) / 2);
  }
  ctx.lineTo(xs[n - 1] ?? 0, mid + (ys[n - 1] ?? 0));
  for (let k = n - 2; k >= 0; k--) {
    const x0 = xs[k + 1] ?? 0;
    const y0 = ys[k + 1] ?? 0;
    ctx.quadraticCurveTo(x0, mid + y0, (x0 + (xs[k] ?? 0)) / 2, mid + (y0 + (ys[k] ?? 0)) / 2);
  }
  ctx.closePath();
  ctx.fill();
}

export function PlayerVisualizer({ seed }: { seed: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colors = useRef<Palette>(fallback);
  const levelsRef = useRef(new Float32Array(bands));
  const gainRef = useRef(1);
  const playing = usePlayer((s) => s.playing);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  gainRef.current = muted ? 0 : volume;

  useEffect(() => {
    let live = true;
    void artColors(seed).then((c) => {
      if (live) colors.current = c;
    });
    return () => {
      live = false;
    };
  }, [seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const analyser = playing ? visualAnalyser() : null;
    const bins = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const cuts = analyser ? edges(analyser) : null;
    const levels = levelsRef.current;
    const xs = new Float32Array(bands * 2);
    const ys = new Float32Array(bands * 2);
    const mid = height / 2;
    for (let k = 0; k < bands; k++) {
      xs[k] = width / 2 - ((bands - 1 - k) / (bands - 1)) * (width / 2);
      xs[bands + k] = width / 2 + (k / (bands - 1)) * (width / 2);
    }
    let frame = 0;

    const draw = () => {
      const gain = gainRef.current;
      if (analyser && bins) {
        visualAnalyser();
        const shift = gain > 0.01 ? 20 * Math.log10(gain) : 0;
        analyser.maxDecibels = -12 + shift;
        analyser.minDecibels = -78 + shift;
        analyser.getByteFrequencyData(bins);
      }
      let energy = 0;
      for (let i = 0; i < bands; i++) {
        let peak = 0;
        if (bins && cuts && gain > 0.01) {
          const lo = cuts[i] ?? 1;
          const hi = Math.max(lo, (cuts[i + 1] ?? lo) - 1);
          for (let b = lo; b <= hi; b++) peak = Math.max(peak, bins[b] ?? 0);
        }
        const target = Math.pow(peak / 255, 2) * (0.8 + (i / bands) * 0.9);
        const now = levels[i] ?? 0;
        const next = now + (target - now) * (target > now ? 0.45 : 0.1);
        levels[i] = next;
        energy += next;
      }

      ctx.clearRect(0, 0, width, height);
      const { center, inner, outer } = colors.current;
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, outer);
      gradient.addColorStop(0.3, inner);
      gradient.addColorStop(0.5, center);
      gradient.addColorStop(0.7, inner);
      gradient.addColorStop(1, outer);
      ctx.fillStyle = gradient;
      for (const [scale, alpha] of [
        [1.35, 0.35],
        [1, 0.9],
      ] as const) {
        for (let k = 0; k < bands; k++) {
          const left = levels[bands - 1 - k] ?? 0;
          const right = levels[k] ?? 0;
          ys[k] = 1.5 + left * mid * 0.85 * scale;
          ys[bands + k] = 1.5 + right * mid * 0.85 * scale;
        }
        ctx.globalAlpha = alpha;
        outline(ctx, xs, ys, mid);
      }
      ctx.globalAlpha = 1;
      if (analyser || energy > 0.02) frame = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full opacity-75 blur-md [mask-image:linear-gradient(to_right,transparent,black_30%,black_70%,transparent)]"
    />
  );
}
