export type FontMod = { source: number; target: number; amount: number; by: number };
export type ModList = [string, FontMod][];

const attenuation = 48;
const usual: ModList = [["1282:48:0:0", { source: 0x502, target: attenuation, amount: 960, by: 0 }]];

export function readMods(view: DataView, at: number, from: number, to: number): ModList {
  return Array.from({ length: Math.max(0, to - from) }, (_, i) => {
    const m = at + (from + i) * 10;
    const [source, target, by, change] = [0, 2, 6, 8].map((o) => view.getUint16(m + o, true)) as [number, number, number, number];
    return [`${source}:${target}:${by}:${change}`, { source, target, amount: view.getInt16(m + 4, true), by }];
  });
}

export function joinMods(inner: ModList, outer: ModList) {
  const all = new Map([...usual, ...inner]);
  for (const [key, mod] of new Map(outer)) all.set(key, { ...mod, amount: mod.amount + (all.get(key)?.amount ?? 0) });
  return [...all.values()].filter((m) => m.amount !== 0 && m.target < 61);
}

const concave = (x: number) => (x >= 1 ? 1 : Math.min(1, (-400 / 960) * Math.log10(1 - x)));
const curves = [(x: number) => x, concave, (x: number) => 1 - concave(1 - x), (x: number) => (x >= 0.5 ? 1 : 0)];

function reading(source: number, hit: number, pitch: number) {
  const control = source & 0x7f;
  if (source & 0x80) return null;
  if (control === 0) return 1;
  if (control !== 2 && control !== 3) return null;
  const raw = (control === 2 ? hit : pitch) / 127;
  const value = (curves[(source >> 10) & 3] as (x: number) => number)(source & 0x100 ? 1 - raw : raw);
  return source & 0x200 ? value * 2 - 1 : value;
}

export function bend(gens: Int32Array, mods: FontMod[], hit: number, pitch: number) {
  const out = gens.slice();
  let quieter = 0;
  for (const { source, target, amount, by } of mods) {
    const [a, b] = [reading(source, hit, pitch), reading(by, hit, pitch)];
    if (a === null || b === null) continue;
    if (target === attenuation) quieter += a * b * amount;
    else out[target] = (out[target] as number) + a * b * amount;
  }
  return { gens: out, quieter };
}
