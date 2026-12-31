import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const letters = [
  "M0,18L18,0H72A38,38 0 0 1 110,38V48A38,38 0 0 1 90,81.5L112,140H80L60,86H30V140H0ZM30,28H70A12,12 0 0 1 82,40V46A12,12 0 0 1 70,58H30Z",
  "M128,18L146,0H158V92A20,20 0 0 0 178,112H182A20,20 0 0 0 202,92V0H232V96A44,44 0 0 1 188,140H172A44,44 0 0 1 128,96Z",
  "M248,18L266,0H290L328,84V0H358V140H316L278,56V140H248Z",
  "M374,18L392,0H448A46,46 0 0 1 494,46V94A46,46 0 0 1 448,140H420A46,46 0 0 1 374,94ZM404,46A16,16 0 0 1 420,30H448A16,16 0 0 1 464,46V94A16,16 0 0 1 448,110H420A16,16 0 0 1 404,94Z",
  "M202,50C202,28 196,15 186,9H246C238,15 232,28 232,50Z",
];
const pegs = [20, 40, 58];
const valves = [16, 34, 52, 92];
const strings = [9.47, 24.95, 40.42, 55.89, 69.16];

export function RunoLogo({ className }: { className?: string }) {
  const cut = useId();
  return (
    <svg viewBox="16 16 520 140" fill="currentColor" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Runo" className={className}>
      <defs>
        <mask id={cut} maskUnits="userSpaceOnUse" x="0" y="0" width="560" height="156">
          <rect width="560" height="156" fill="#fff" />
          <rect y="82" width="560" height="9" fill="#000" />
        </mask>
      </defs>
      <g fillRule="evenodd" clipRule="evenodd">
        <g mask={`url(#${cut})`}>
          <g transform="translate(50 16) skewX(-12)">
            {letters.map((d) => (
              <path key={d} d={d} />
            ))}
            {pegs.map((y) => (
              <g key={y}>
                <rect x="-10" y={y - 2.5} width="22" height="5" />
                <circle cx="-12" cy={y} r="7" />
              </g>
            ))}
            <rect x="180" y="0" width="72" height="6" rx="3" />
          </g>
        </g>
        <g transform="translate(50 16) skewX(-12)">
          {valves.map((y) => (
            <path key={y} d={`M155,${y}a6,6 0 1 0 12,0a6,6 0 1 0 -12,0ZM158.8,${y}a2.2,2.2 0 1 0 4.4,0a2.2,2.2 0 1 0 -4.4,0Z`} />
          ))}
          <path d="M286,0H330V8C318,14 302,14 291,10Z" />
          {strings.map((h, i) => (
            <rect key={h} x={[296, 303, 310, 317, 323][i]} y="8" width="2" height={h} />
          ))}
          <g stroke="currentColor" strokeWidth="6" strokeLinecap="round" fill="none">
            <path d="M412,102L455,44" />
            <path d="M456,102L413,44" />
          </g>
          <circle cx="456" cy="42" r="5.5" />
          <circle cx="412" cy="42" r="5.5" />
        </g>
      </g>
    </svg>
  );
}

export function RunoLogoAnimated({ className }: { className?: string }) {
  return (
    <picture className={className}>
      <source srcSet="/brand/wordmark-static.svg" media="(prefers-reduced-motion: reduce)" />
      <img src="/brand/wordmark-animated.svg" alt="Runo" className="h-full w-full object-contain" />
    </picture>
  );
}

const hoverLogos = {
  runo: { name: "Runo", file: "wordmark", shape: "aspect-[910/245]", loopMs: 4000, restMs: 1900, crop: { width: "120.88%", left: "-9.26%", top: "-31.63%" } },
  studio: { name: "Runo Studio", file: "studio", shape: "aspect-[1200/192]", loopMs: 5200, restMs: 4500, crop: { width: "100%", left: 0, top: 0 } },
};

export const RunoLogoHover = ({ className }: { className?: string }) => <HoverLogo logo="runo" className={className} />;
export const StudioLogoHover = ({ className }: { className?: string }) => <HoverLogo logo="studio" className={className} />;

function HoverLogo({ logo, className }: { logo: keyof typeof hoverLogos; className?: string }) {
  const { name, file, shape, loopMs, restMs, crop } = hoverLogos[logo];
  const [playing, setPlaying] = useState(0);
  const [ready, setReady] = useState(false);
  const loadedAt = useRef(0);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const stop = () => {
    setPlaying(0);
    setReady(false);
    loadedAt.current = 0;
  };
  const enter = () => {
    window.clearTimeout(timer.current);
    if (!playing && !matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(Date.now());
  };
  const leave = () => {
    if (!loadedAt.current) return stop();
    const t = (performance.now() - loadedAt.current) % loopMs;
    timer.current = window.setTimeout(stop, Math.max(0, restMs - t));
  };

  return (
    <span className={cn("relative block", shape, className)} onPointerEnter={enter} onPointerLeave={leave}>
      <img src={`/brand/${file}-static.svg`} alt={name} draggable={false} className={cn("pointer-events-none absolute max-w-none", ready && "invisible")} style={crop} />
      {playing > 0 && (
        <img
          key={playing}
          src={`/brand/${file}-animated.svg`}
          alt=""
          draggable={false}
          onLoad={() => {
            loadedAt.current = performance.now();
            setReady(true);
          }}
          className={cn("pointer-events-none absolute max-w-none", !ready && "invisible")}
          style={crop}
        />
      )}
    </span>
  );
}
