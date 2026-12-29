import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import satori from "satori";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { coverArtSvg } from "../audio/art";

const require = createRequire(import.meta.url);

export type El = { type: string; props: Record<string, unknown> };
type Child = El | string | number | null | false | undefined;

export function h(type: string, style: Record<string, unknown>, ...children: Child[]): El {
  const kids = children.filter((c) => c !== null && c !== false && c !== undefined && c !== "");
  const base = type === "div" ? { display: "flex", ...style } : style;
  return { type, props: { style: base, children: kids.length === 1 ? kids[0] : kids } };
}

export function img(src: string, style: Record<string, unknown>): El {
  return { type: "img", props: { src, width: style.width, height: style.height, style } };
}


const font = (pkg: string, file: string) => readFileSync(require.resolve(`@fontsource/${pkg}/files/${file}.woff`));

let ready: Promise<{ name: string; data: Buffer; weight: 400 | 500 | 600 | 700; style: "normal" }[]> | null = null;

function setup() {
  ready ??= (async () => {
    await initWasm(readFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm")));
    const sans = ([400, 500, 600, 700] as const).flatMap((weight) => [
      { name: "Sans", data: font("hanken-grotesk", `hanken-grotesk-latin-${weight}-normal`), weight, style: "normal" as const },
      { name: "Sans", data: font("hanken-grotesk", `hanken-grotesk-latin-ext-${weight}-normal`), weight, style: "normal" as const },
    ]);
    return [
      ...sans,
      { name: "Display", data: readFileSync(new URL("./fonts/RunoDisplay-Bold.ttf", import.meta.url)), weight: 700, style: "normal" },
      { name: "Mono", data: font("jetbrains-mono", "jetbrains-mono-latin-500-normal"), weight: 500, style: "normal" },
    ];
  })();
  return ready;
}

const fallbackFamilies: Record<string, string[]> = {
  "ja-JP": ["Noto Sans JP"],
  "ko-KR": ["Noto Sans KR"],
  "zh-CN": ["Noto Sans SC"],
  "zh-TW": ["Noto Sans TC"],
  "zh-HK": ["Noto Sans HK"],
  "th-TH": ["Noto Sans Thai"],
  "bn-IN": ["Noto Sans Bengali"],
  "ar-AR": ["Noto Sans Arabic"],
  "ta-IN": ["Noto Sans Tamil"],
  "ml-IN": ["Noto Sans Malayalam"],
  "he-IL": ["Noto Sans Hebrew"],
  "te-IN": ["Noto Sans Telugu"],
  devanagari: ["Noto Sans Devanagari"],
  kannada: ["Noto Sans Kannada"],
  symbol: ["Noto Sans Symbols 2", "Noto Sans Symbols", "Noto Music"],
  math: ["Noto Sans Math"],
  unknown: ["Noto Sans", "Noto Sans Symbols 2", "Noto Music"],
};

const fetched = new Map<string, Promise<ArrayBuffer | null>>();

export function remember<T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>, most = 200) {
  let hit = map.get(key);
  if (!hit) {
    hit = make();
    map.set(key, hit);
    while (map.size > most) map.delete(map.keys().next().value as string);
  }
  return hit;
}

function googleFont(family: string, text: string) {
  return remember(fetched, `${family}:${text}`, async () => {
    try {
      const css = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}&text=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.text() : ""));
      const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];
      if (!url) return null;
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      return res.ok ? await res.arrayBuffer() : null;
    } catch {
      return null;
    }
  });
}

const emojis = new Map<string, Promise<string>>();

function emoji(segment: string) {
  const points = [...segment].map((ch) => ch.codePointAt(0)!.toString(16));
  const code = (points.includes("200d") ? points : points.filter((p) => p !== "fe0f")).join("-");
  return remember(emojis, code, async () => {
    try {
      const res = await fetch(`https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${code}.svg`, { signal: AbortSignal.timeout(4000) });
      return res.ok ? `data:image/svg+xml;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}` : "";
    } catch {
      return "";
    }
  });
}

async function missingGlyphs(code: string, segment: string) {
  if (code === "emoji") return emoji(segment);
  const known = code.split("|").flatMap((c) => fallbackFamilies[c] ?? []).slice(0, 3);
  const families = known.length > 0 ? known : fallbackFamilies.unknown!;
  const fonts = await Promise.all(families.map(async (family) => ({ family, data: await googleFont(family, segment) })));
  return fonts.filter((f): f is { family: string; data: ArrayBuffer } => !!f.data).map((f) => ({ name: `${f.family} ${segment}`, data: f.data, weight: 400 as const, style: "normal" as const }));
}

export async function renderPng(build: () => El, size: { width: number; height: number }) {
  const fonts = await setup();
  const svg = await satori(build() as never, { ...size, fonts, loadAdditionalAsset: missingGlyphs });
  return Buffer.from(new Resvg(svg, { fitTo: { mode: "width", value: size.width } }).render().asPng());
}

export type Tall = { svg: string; width: number; height: number };

export async function renderTall(build: () => El, width: number): Promise<Tall> {
  const fonts = await setup();
  const svg = await satori(build() as never, { width, fonts, loadAdditionalAsset: missingGlyphs });
  return { svg, width, height: Number(/^<svg[^>]* height="([\d.]+)"/.exec(svg)?.[1] ?? 0) };
}

export function sliceToPng({ svg, width }: Tall, top: number, height: number) {
  const part = svg.replace(/^<svg[^>]*>/, `<svg width="${width}" height="${height}" viewBox="0 ${top} ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`);
  return Buffer.from(new Resvg(part, { fitTo: { mode: "width", value: width } }).render().asPng());
}

const arts = new Map<string, string>();

export function artUri(seed: string, px: number) {
  const key = `${seed}:${px}`;
  let uri = arts.get(key);
  if (!uri) {
    uri = `data:image/png;base64,${Buffer.from(new Resvg(coverArtSvg(seed, px)).render().asPng()).toString("base64")}`;
    arts.set(key, uri);
    while (arts.size > 80) arts.delete(arts.keys().next().value as string);
  }
  return uri;
}

export async function avatarUri(url: string) {
  if (!url) return "";
  try {
    const res = await fetch(url.replace(/\.gif(\?|$)/, ".png$1"), { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return "";
    return `data:${res.headers.get("content-type") ?? "image/png"};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return "";
  }
}

const cache = new Map<string, Promise<Buffer>>();

export function cached(key: string, make: () => Promise<Buffer>) {
  const hit = cache.get(key);
  if (hit) return hit;
  const task = make();
  cache.set(key, task);
  task.catch(() => cache.delete(key));
  while (cache.size > 150) cache.delete(cache.keys().next().value as string);
  return task;
}

let shadow = "";

export function shadowUri() {
  shadow ||= `data:image/png;base64,${Buffer.from(new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter><rect x="15" y="18" width="70" height="70" rx="6" fill="#000" fill-opacity="0.6" filter="url(#s)"/></svg>`).render().asPng()).toString("base64")}`;
  return shadow;
}
