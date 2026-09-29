const palettes = [
  ["#ff6a00", "#ff2d95", "#3a0ca3"],
  ["#00c2ff", "#7b2cff", "#0b0b2b"],
  ["#ffd166", "#ef476f", "#118ab2"],
  ["#06d6a0", "#1b9aaa", "#0d1b2a"],
  ["#f72585", "#7209b7", "#3f37c9"],
  ["#ff9e00", "#ff0054", "#390099"],
  ["#80ffdb", "#5390d9", "#7400b8"],
  ["#f9c74f", "#f3722c", "#577590"],
  ["#e0aaff", "#9d4edd", "#10002b"],
  ["#caffbf", "#9bf6ff", "#bdb2ff"],
];

function hash(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

export function artColor(seed: string) {
  const h = hash(seed);
  return (palettes[h % palettes.length] as [string, string, string])[0];
}

export function coverArtSvg(seed: string, size = 512) {
  const h = hash(seed);
  const next = rng(h);
  const palette = palettes[h % palettes.length] as [string, string, string];
  const angle = Math.floor(next() * 360);
  const blobs = Array.from({ length: 4 + Math.floor(next() * 3) }, () => {
    const cx = Math.round(next() * size);
    const cy = Math.round(next() * size);
    const r = Math.round(size * (0.18 + next() * 0.3));
    const color = palette[Math.floor(next() * 3)];
    const opacity = (0.35 + next() * 0.45).toFixed(2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="${opacity}"/>`;
  }).join("");
  const rings = Array.from({ length: 3 }, (_, i) => {
    const r = Math.round(size * (0.12 + i * 0.11 + next() * 0.05));
    const cx = Math.round(size * (0.3 + next() * 0.4));
    const cy = Math.round(size * (0.3 + next() * 0.4));
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="white" stroke-opacity="${(0.08 + next() * 0.12).toFixed(2)}" stroke-width="${2 + Math.round(next() * 6)}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
<defs>
<linearGradient id="g" gradientTransform="rotate(${angle} 0.5 0.5)"><stop offset="0" stop-color="${palette[0]}"/><stop offset="0.55" stop-color="${palette[1]}"/><stop offset="1" stop-color="${palette[2]}"/></linearGradient>
<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${Math.round(size * 0.07)}"/></filter>
<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${h % 1000}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.08 0"/></filter>
</defs>
<rect width="${size}" height="${size}" fill="url(#g)"/>
<g filter="url(#b)">${blobs}</g>
${rings}
<rect width="${size}" height="${size}" filter="url(#n)"/>
</svg>`;
}
