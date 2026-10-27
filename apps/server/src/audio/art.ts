type Pal = readonly [string, string, string, string];
type Art = { r: () => number; p: Pal; s: number; seed: number };

const palettes: Pal[] = [
  ["#2a1608", "#9a5a10", "#e9a93b", "#f8e1a8"],
  ["#2b0d0a", "#a8361c", "#f07a3a", "#ffd0a0"],
  ["#2a0f1a", "#8e2f4f", "#e9727a", "#ffd3b8"],
  ["#1e0a14", "#6e1d3a", "#c98a1b", "#f3c76a"],
  ["#0e2226", "#1f5f5e", "#d9773a", "#f6c48a"],
  ["#3a1d10", "#b8582d", "#e7a06a", "#f6e3c6"],
  ["#1d1030", "#6a2c6e", "#ef8a4a", "#ffd27a"],
  ["#1a1c0e", "#5b5a1c", "#c9a227", "#efe2a2"],
  ["#121114", "#3a3330", "#e9a93b", "#f3efe6"],
  ["#0f1d2e", "#2d4f73", "#f2765a", "#ffd6a8"],
  ["#2a120c", "#8f3b24", "#d9805a", "#f2d4bc"],
  ["#250808", "#b8231e", "#f4a51c", "#fff0c2"],
  ["#0c0f1c", "#24305a", "#e9a93b", "#f7dfa0"],
  ["#1b0f0a", "#5e2a1a", "#e0613c", "#f9c98f"],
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

const f = (v: number) => Math.round(v * 10) / 10;

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

function aura({ r, p, s }: Art) {
  const angle = Math.floor(r() * 360);
  const blobs = Array.from({ length: 4 + Math.floor(r() * 3) }, (_, i) => {
    const c = i === 0 ? 3 : 1 + Math.floor(r() * 2);
    return `<circle cx="${f(r() * s)}" cy="${f(r() * s)}" r="${f(s * (c === 3 ? 0.12 + r() * 0.1 : 0.2 + r() * 0.3))}" fill="${p[c]}" opacity="${(c === 3 ? 0.35 + r() * 0.25 : 0.55 + r() * 0.4).toFixed(2)}"/>`;
  }).join("");
  const rings = Array.from({ length: 2 + Math.floor(r() * 2) }, (_, i) => `<circle cx="${f(s * (0.3 + r() * 0.4))}" cy="${f(s * (0.3 + r() * 0.4))}" r="${f(s * (0.12 + i * 0.12))}" fill="none" stroke="${p[3]}" stroke-opacity="${(0.1 + r() * 0.15).toFixed(2)}" stroke-width="${f(s * 0.006)}"/>`).join("");
  return `<defs><linearGradient id="g" gradientTransform="rotate(${angle} 0.5 0.5)"><stop offset="0" stop-color="${p[1]}"/><stop offset="0.6" stop-color="${mix(p[0], p[1], 0.4)}"/><stop offset="1" stop-color="${p[0]}"/></linearGradient><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${f(s * 0.08)}"/></filter></defs><rect width="${s}" height="${s}" fill="url(#g)"/><g filter="url(#b)">${blobs}</g>${rings}`;
}

function vinyl({ r, p, s }: Art) {
  const cx = f(s * (0.3 + r() * 0.4));
  const cy = f(s * (0.3 + r() * 0.4));
  const R = s * (0.55 + r() * 0.2);
  const grooves = Array.from({ length: 24 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${f(R * (0.38 + i * 0.025))}" fill="none" stroke="${p[3]}" stroke-opacity="${(0.04 + r() * 0.1).toFixed(2)}" stroke-width="${f(1 + r() * 2)}"/>`).join("");
  const wedge = (a: number, w: number) => `<path d="M${cx},${cy}L${f(cx + Math.cos(a) * R)},${f(cy + Math.sin(a) * R)}A${f(R)},${f(R)} 0 0 1 ${f(cx + Math.cos(a + w) * R)},${f(cy + Math.sin(a + w) * R)}Z" fill="${p[3]}" opacity="0.08"/>`;
  const a = r() * Math.PI * 2;
  return `<defs><linearGradient id="vb" x2="1" y2="1"><stop offset="0" stop-color="${p[2]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient><radialGradient id="vd" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${f(R)}"><stop offset="0.3" stop-color="${mix(p[0], p[1], 0.35)}"/><stop offset="1" stop-color="${p[0]}"/></radialGradient></defs><rect width="${s}" height="${s}" fill="url(#vb)"/><circle cx="${f(cx + s * 0.02)}" cy="${f(cy + s * 0.03)}" r="${f(R)}" fill="#000" opacity="0.3"/><circle cx="${cx}" cy="${cy}" r="${f(R)}" fill="url(#vd)"/>${grooves}${wedge(a, 0.35)}${wedge(a + Math.PI, 0.35)}<circle cx="${cx}" cy="${cy}" r="${f(R * 0.3)}" fill="${p[2]}"/><circle cx="${cx}" cy="${cy}" r="${f(R * 0.24)}" fill="none" stroke="${p[3]}" stroke-opacity="0.35" stroke-width="${f(s * 0.004)}"/><circle cx="${cx}" cy="${cy}" r="${f(R * 0.035)}" fill="${p[0]}"/>`;
}

function strings({ r, p, s }: Art) {
  const count = 6 + Math.floor(r() * 9);
  const top = s * (0.12 + r() * 0.12);
  const gap = (s - top * 2) / (count - 1);
  const pluck = s * (0.2 + r() * 0.6);
  const tilt = f((r() - 0.5) * 30);
  const lines = Array.from({ length: count }, (_, i) => {
    const y = top + i * gap;
    const amp = (r() - 0.5) * gap * (2 + r() * 4);
    return { d: `M${f(-s * 0.2)},${f(y)}Q${f(pluck)},${f(y + amp)} ${f(s * 1.2)},${f(y)}`, color: mix(p[2], p[3], i / (count - 1)), w: f(s * (0.005 + r() * 0.012)) };
  });
  const draw = (scale: number) => lines.map((l) => `<path d="${l.d}" fill="none" stroke="${l.color}" stroke-width="${f(l.w * scale)}" stroke-linecap="round"/>`).join("");
  return `<defs><linearGradient id="sb" x2="0" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${mix(p[0], p[1], 0.7)}"/></linearGradient><filter id="sg" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${f(s * 0.02)}"/></filter></defs><rect width="${s}" height="${s}" fill="url(#sb)"/><g transform="rotate(${tilt} ${s / 2} ${s / 2})"><g filter="url(#sg)" opacity="0.7">${draw(3)}</g>${draw(1)}</g>`;
}

function rays({ r, p, s }: Art) {
  const ox = f(s * (r() * 1.1 - 0.05));
  const oy = f(s * (0.55 + r() * 0.5));
  const n = 2 * (8 + Math.floor(r() * 10));
  const start = r() * Math.PI;
  const R = s * 2.2;
  const wedges = Array.from({ length: n / 2 }, (_, i) => {
    const a = start + (i * 2 * Math.PI * 2) / n;
    const b = a + (Math.PI * 2) / n;
    return `<path d="M${ox},${oy}L${f(ox + Math.cos(a) * R)},${f(oy + Math.sin(a) * R)}L${f(ox + Math.cos(b) * R)},${f(oy + Math.sin(b) * R)}Z"/>`;
  }).join("");
  const sun = f(s * (0.1 + r() * 0.12));
  return `<defs><radialGradient id="rb" gradientUnits="userSpaceOnUse" cx="${ox}" cy="${oy}" r="${f(s * 1.3)}"><stop offset="0" stop-color="${p[3]}"/><stop offset="0.25" stop-color="${p[2]}"/><stop offset="0.6" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[0]}"/></radialGradient><filter id="rg" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="${f(s * 0.05)}"/></filter></defs><rect width="${s}" height="${s}" fill="url(#rb)"/><g fill="${p[0]}" opacity="0.22">${wedges}</g><circle cx="${ox}" cy="${oy}" r="${f(sun * 1.6)}" fill="${p[3]}" opacity="0.6" filter="url(#rg)"/><circle cx="${ox}" cy="${oy}" r="${sun}" fill="${p[3]}"/>`;
}

function bandSet(r: () => number, p: Pal, s: number) {
  const out: string[] = [];
  let x = -s;
  let prev = -1;
  while (x < 2 * s) {
    const w = s * (0.04 + r() * 0.16);
    let c = Math.floor(r() * 4);
    if (c === prev) c = (c + 1) % 4;
    prev = c;
    out.push(`<rect x="${f(x)}" y="${-s}" width="${f(w + 1)}" height="${3 * s}" fill="${p[c]}"/>`);
    x += w;
  }
  return out.join("");
}

function bands({ r, p, s }: Art) {
  const angle = [-45, -30, 30, 45, 60, -60, 0, 90][Math.floor(r() * 8)] as number;
  const c = s / 2;
  const cx = f(s * (0.3 + r() * 0.4));
  const cy = f(s * (0.3 + r() * 0.4));
  const rad = f(s * (0.18 + r() * 0.14));
  return `<defs><clipPath id="bc"><circle cx="${cx}" cy="${cy}" r="${rad}"/></clipPath></defs><g transform="rotate(${angle} ${c} ${c})">${bandSet(r, p, s)}</g><circle cx="${f(cx + s * 0.015)}" cy="${f(cy + s * 0.02)}" r="${rad}" fill="#000" opacity="0.3"/><g clip-path="url(#bc)"><g transform="rotate(${angle + 90} ${c} ${c})">${bandSet(r, p, s)}</g></g>`;
}

function tiles({ r, p, s }: Art) {
  const g = 2 + Math.floor(r() * 3);
  const c = s / g;
  const out: string[] = [];
  for (let j = 0; j < g; j++)
    for (let i = 0; i < g; i++) {
      const x = i * c;
      const y = j * c;
      const bg = Math.floor(r() * 4);
      const fg = p[(bg + 1 + Math.floor(r() * 3)) % 4];
      const turn = Math.floor(r() * 4) * 90;
      const mid = `${f(x + c / 2)} ${f(y + c / 2)}`;
      out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(c + 1)}" height="${f(c + 1)}" fill="${p[bg]}"/>`);
      const kind = Math.floor(r() * 6);
      if (kind === 0) out.push(`<path d="M${f(x)},${f(y)}L${f(x + c)},${f(y)}A${f(c)},${f(c)} 0 0 1 ${f(x)},${f(y + c)}Z" fill="${fg}" transform="rotate(${turn} ${mid})"/>`);
      if (kind === 1) out.push(`<circle cx="${f(x + c / 2)}" cy="${f(y + c / 2)}" r="${f(c * 0.36)}" fill="${fg}"/>`);
      if (kind === 2) out.push(`<path d="M${f(x)},${f(y)}L${f(x + c)},${f(y)}L${f(x)},${f(y + c)}Z" fill="${fg}" transform="rotate(${turn} ${mid})"/>`);
      if (kind === 3) out.push(`<path d="M${f(x)},${f(y + c)}A${f(c / 2)},${f(c / 2)} 0 0 1 ${f(x + c)},${f(y + c)}Z" fill="${fg}" transform="rotate(${turn} ${mid})"/>`);
      if (kind === 4) out.push(`<circle cx="${f(x + c / 2)}" cy="${f(y + c / 2)}" r="${f(c * 0.28)}" fill="none" stroke="${fg}" stroke-width="${f(c * 0.12)}"/>`);
      if (kind === 5) out.push(...[0.25, 0.5, 0.75].map((t) => `<rect x="${f(x + c * 0.15)}" y="${f(y + c * t - c * 0.04)}" width="${f(c * 0.7)}" height="${f(c * 0.08)}" rx="${f(c * 0.04)}" fill="${fg}" transform="rotate(${turn} ${mid})"/>`));
    }
  return out.join("");
}

function ridges({ r, p, s }: Art) {
  const layers = 4 + Math.floor(r() * 3);
  const sx = f(s * (0.2 + r() * 0.6));
  const sy = f(s * (0.22 + r() * 0.2));
  const sun = f(s * (0.08 + r() * 0.08));
  const hills = Array.from({ length: layers }, (_, j) => {
    const base = s * (0.45 + (j * 0.45) / layers);
    const amp = s * (0.04 + r() * 0.07);
    const [f1, f2, p1, p2] = [2 + r() * 4, 6 + r() * 8, r() * 6, r() * 6];
    const pts = Array.from({ length: 33 }, (_, k) => {
      const t = k / 32;
      return `${f(t * s)},${f(base - amp * (Math.sin(t * f1 + p1) * 0.65 + Math.sin(t * f2 + p2) * 0.35))}`;
    }).join("L");
    return `<path d="M${pts}L${s},${s}L0,${s}Z" fill="${mix(p[2], p[0], (j + 1) / layers)}"/>`;
  }).join("");
  return `<defs><linearGradient id="hb" x2="0" y2="1"><stop offset="0" stop-color="${p[1]}"/><stop offset="0.6" stop-color="${p[2]}"/><stop offset="1" stop-color="${p[3]}"/></linearGradient><filter id="hg" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="${f(s * 0.04)}"/></filter></defs><rect width="${s}" height="${s}" fill="url(#hb)"/><circle cx="${sx}" cy="${sy}" r="${f(sun * 1.8)}" fill="${p[3]}" opacity="0.5" filter="url(#hg)"/><circle cx="${sx}" cy="${sy}" r="${sun}" fill="${p[3]}"/>${hills}`;
}

function bars({ r, p, s }: Art) {
  const n = 10 + Math.floor(r() * 20);
  const pad = s * 0.1;
  const w = (s - pad * 2) / n;
  const bw = w * 0.72;
  const base = s * (0.62 + r() * 0.14);
  const [fa, fb, pa, pb] = [0.2 + r() * 0.5, 0.6 + r() * 0.9, r() * 6, r() * 6];
  const items = Array.from({ length: n }, (_, i) => {
    const h = s * 0.5 * (0.15 + 0.85 * Math.abs(Math.sin(i * fa + pa) * 0.6 + Math.sin(i * fb + pb) * 0.4));
    const x = f(pad + i * w + (w - bw) / 2);
    return `<rect x="${x}" y="${f(base - h)}" width="${f(bw)}" height="${f(h)}" rx="${f(bw / 2)}" fill="url(#qb)"/><rect x="${x}" y="${f(base + s * 0.015)}" width="${f(bw)}" height="${f(h * 0.35)}" rx="${f(bw / 2)}" fill="url(#qb)" opacity="0.18"/>`;
  }).join("");
  return `<defs><radialGradient id="qg" cx="0.5" cy="${(base / s).toFixed(2)}" r="0.8"><stop offset="0" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[0]}"/></radialGradient><linearGradient id="qb" x2="0" y2="1"><stop offset="0" stop-color="${p[3]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient></defs><rect width="${s}" height="${s}" fill="url(#qg)"/>${items}`;
}

function halftone({ r, p, s }: Art) {
  const g = 12 + Math.floor(r() * 8);
  const c = s / g;
  const fx = s * r();
  const fy = s * r();
  const reach = s * (0.7 + r() * 0.5);
  const layer = (color: string, ox: number, oy: number, scale: number, op: number) => {
    const dots: string[] = [];
    for (let j = 0; j <= g; j++)
      for (let i = 0; i <= g; i++) {
        const x = i * c + ox;
        const y = j * c + oy;
        const rad = c * 0.55 * scale * Math.max(0, 1 - Math.hypot(x - fx, y - fy) / reach);
        if (rad > c * 0.06) dots.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}"/>`);
      }
    return `<g fill="${color}" opacity="${op}">${dots.join("")}</g>`;
  };
  return `<defs><linearGradient id="tb" x2="1" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${mix(p[0], p[1], 0.6)}"/></linearGradient></defs><rect width="${s}" height="${s}" fill="url(#tb)"/>${layer(p[2], c / 2, c / 2, 1, 1)}${layer(p[3], c * 0.75, c * 0.7, 0.55, 0.85)}`;
}

const styles = [aura, vinyl, strings, rays, bands, tiles, ridges, bars, halftone];

function finish(s: number, seed: number) {
  return `<defs><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed % 1000}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.08 0"/></filter><radialGradient id="v" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient></defs><rect width="${s}" height="${s}" fill="url(#v)"/><rect width="${s}" height="${s}" filter="url(#n)"/>`;
}

export function artColor(seed: string) {
  const h = hash(seed);
  return (palettes[h % palettes.length] as Pal)[2];
}

export function coverArtSvg(seed: string, size = 512) {
  const h = hash(seed);
  const art: Art = { r: rng(h), p: palettes[h % palettes.length] as Pal, s: size, seed: h };
  const style = styles[(h >>> 8) % styles.length] as (a: Art) => string;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${style(art)}${finish(size, h)}</svg>`;
}

