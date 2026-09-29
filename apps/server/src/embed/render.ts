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

export const size = { width: 1200, height: 630 };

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
      { name: "Serif", data: font("instrument-serif", "instrument-serif-latin-400-normal"), weight: 400, style: "normal" },
      { name: "Serif", data: font("instrument-serif", "instrument-serif-latin-ext-400-normal"), weight: 400, style: "normal" },
      { name: "Mono", data: font("jetbrains-mono", "jetbrains-mono-latin-500-normal"), weight: 500, style: "normal" },
    ];
  })();
  return ready;
}

export async function renderPng(build: () => El) {
  const fonts = await setup();
  const svg = await satori(build() as never, { ...size, fonts });
  return Buffer.from(new Resvg(svg, { fitTo: { mode: "width", value: size.width } }).render().asPng());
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

let shadow = "";

export function shadowUri() {
  shadow ||= `data:image/png;base64,${Buffer.from(new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter><rect x="15" y="18" width="70" height="70" rx="6" fill="#000" fill-opacity="0.6" filter="url(#s)"/></svg>`).render().asPng()).toString("base64")}`;
  return shadow;
}

const cache = new Map<string, Promise<Buffer>>();

export function cached(key: string, make: () => Promise<Buffer>) {
  const hit = cache.get(key);
  if (hit) return hit;
  const task = make();
  cache.set(key, task);
  task.catch(() => cache.delete(key));
  while (cache.size > 60) cache.delete(cache.keys().next().value as string);
  return task;
}
