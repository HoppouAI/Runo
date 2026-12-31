import { joinMods, readMods, type FontMod, type ModList } from "./font-mods";

export type FontSample = { start: number; end: number; loopStart: number; loopEnd: number; rate: number; root: number; cents: number };
export type FontZone = { keys: [number, number]; velocities: [number, number]; gens: Int32Array; sample: FontSample; mods?: FontMod[]; quieter?: number };
export type SoundFont = { data: Int16Array; packed: Uint8Array<ArrayBuffer> | null; zones: (bank: number, program: number) => FontZone[] };

export const gen = {
  start: 0,
  startLoop: 2,
  endLoop: 3,
  startCoarse: 4,
  modLfoPitch: 5,
  vibLfoPitch: 6,
  modEnvPitch: 7,
  cutoff: 8,
  q: 9,
  modLfoCutoff: 10,
  modEnvCutoff: 11,
  modLfoVolume: 13,
  pan: 17,
  modLfoDelay: 21,
  modLfoRate: 22,
  vibLfoDelay: 23,
  vibLfoRate: 24,
  modDelay: 25,
  modAttack: 26,
  modHold: 27,
  modDecay: 28,
  modSustain: 29,
  modRelease: 30,
  modHoldKey: 31,
  modDecayKey: 32,
  delay: 33,
  attack: 34,
  hold: 35,
  decay: 36,
  sustain: 37,
  release: 38,
  holdKey: 39,
  decayKey: 40,
  instrument: 41,
  keyRange: 43,
  velRange: 44,
  startLoopCoarse: 45,
  keynum: 46,
  velocity: 47,
  attenuation: 48,
  endLoopCoarse: 50,
  coarse: 51,
  fine: 52,
  sample: 53,
  loops: 54,
  scale: 56,
  exclusive: 57,
  root: 58,
} as const;

const count = 61;
const sampleOnly = new Set<number>([0, 1, 2, 3, 4, 12, 45, 46, 47, 50, 54, 57, 58]);
const defaults = new Int32Array(count);
for (const at of [gen.modLfoDelay, gen.vibLfoDelay, gen.modDelay, gen.modAttack, gen.modHold, gen.modDecay, gen.modRelease, gen.delay, gen.attack, gen.hold, gen.decay, gen.release]) defaults[at] = -12000;
defaults[gen.cutoff] = 13500;
defaults[gen.scale] = 100;
defaults[gen.keynum] = -1;
defaults[gen.velocity] = -1;
defaults[gen.root] = -1;

type Range = [number, number];
type Zone = { keys: Range | null; velocities: Range | null; values: [number, number][]; mods: ModList; link: number };
type Chunk = { at: number; size: number };

const damaged = () => new Error("That SoundFont is damaged");
const both = (a: Range | null, b: Range | null): Range => [Math.max(a?.[0] ?? 0, b?.[0] ?? 0), Math.min(a?.[1] ?? 127, b?.[1] ?? 127)];

function chunksOf(view: DataView) {
  const chunks = new Map<string, Chunk>();
  const name = (at: number) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
  if (view.byteLength < 12 || name(0) !== "RIFF" || name(8) !== "sfbk") throw new Error("That is not a SoundFont file");
  const walk = (from: number, to: number) => {
    for (let at = from; at + 8 <= to; ) {
      const id = name(at);
      const size = view.getUint32(at + 4, true);
      if (id === "LIST") walk(at + 12, Math.min(to, at + 8 + size));
      else if (!chunks.has(id)) chunks.set(id, { at: at + 8, size: Math.min(size, view.byteLength - at - 8) });
      at += 8 + size + (size % 2);
    }
  };
  walk(12, view.byteLength);
  return chunks;
}

export function readSoundFont(file: ArrayBuffer, compressed = false): SoundFont {
  const view = new DataView(file);
  const chunks = chunksOf(view);
  const need = (id: string) => chunks.get(id) ?? (() => { throw damaged(); })();
  const [phdr, pbag, pgen, inst, ibag, igen, shdr, smpl] = ["phdr", "pbag", "pgen", "inst", "ibag", "igen", "shdr", "smpl"].map(need) as [Chunk, Chunk, Chunk, Chunk, Chunk, Chunk, Chunk, Chunk];
  const u16 = (at: number) => view.getUint16(at, true);
  const packed = compressed ? new Uint8Array(file, smpl.at, smpl.size) : null;
  const data = packed ? new Int16Array() : smpl.at % 2 === 0 ? new Int16Array(file, smpl.at, smpl.size >> 1) : new Int16Array(file.slice(smpl.at, smpl.at + (smpl.size & ~1)));
  const pmod = compressed ? need("pmod") : null;
  const imod = compressed ? need("imod") : null;

  const zonesIn = (bag: Chunk, gens: Chunk, mods: Chunk | null, from: number, to: number, linkAt: number) => {
    const zones: Zone[] = [];
    let shared: Zone | null = null;
    if ((to + 1) * 4 > bag.size) throw damaged();
    for (let b = from; b < to; b++) {
      const zone: Zone = { keys: null, velocities: null, values: [], mods: mods ? readMods(view, mods.at, u16(bag.at + b * 4 + 2), Math.min(u16(bag.at + b * 4 + 6), Math.floor(mods.size / 10))) : [], link: -1 };
      const last = Math.min(u16(bag.at + (b + 1) * 4), Math.floor(gens.size / 4));
      for (let g = u16(bag.at + b * 4); g < last; g++) {
        const at = gens.at + g * 4;
        const kind = u16(at);
        if (kind === linkAt) zone.link = u16(at + 2);
        else if (kind === gen.keyRange) zone.keys = [view.getUint8(at + 2), view.getUint8(at + 3)];
        else if (kind === gen.velRange) zone.velocities = [view.getUint8(at + 2), view.getUint8(at + 3)];
        else if (kind < count) zone.values.push([kind, view.getInt16(at + 2, true)]);
      }
      if (zone.link < 0) {
        if (b === from) shared = zone;
        continue;
      }
      zones.push(shared ? { ...zone, keys: zone.keys ?? shared.keys, velocities: zone.velocities ?? shared.velocities, values: [...shared.values, ...zone.values], mods: [...shared.mods, ...zone.mods] } : zone);
    }
    return zones;
  };

  const sampleAt = (index: number): FontSample | null => {
    const at = shdr.at + index * 46;
    if ((index + 1) * 46 > shdr.size) return null;
    const type = u16(at + 44);
    if (type & 0x10 && !packed) throw new Error("Compressed SoundFonts (sf3) do not work here, use the sf2 version");
    const [start, end, loopStart, loopEnd, rate] = [20, 24, 28, 32, 36].map((o) => view.getUint32(at + o, true)) as [number, number, number, number, number];
    if (type & 0x8000 || end <= start || end > (packed ?? data).length || rate < 100) return null;
    const root = view.getUint8(at + 40);
    const from = packed ? start : 0;
    return { start, end, loopStart: loopStart + from, loopEnd: loopEnd + from, rate, root: root > 127 ? 60 : root, cents: view.getInt8(at + 41) };
  };

  const build = (preset: number) => {
    const at = phdr.at + preset * 38;
    const out: FontZone[] = [];
    for (const outer of zonesIn(pbag, pgen, pmod, u16(at + 24), u16(at + 62), gen.instrument)) {
      if ((outer.link + 2) * 22 > inst.size) continue;
      const from = inst.at + outer.link * 22;
      for (const inner of zonesIn(ibag, igen, imod, u16(from + 20), u16(from + 42), gen.sample)) {
        const keys = both(outer.keys, inner.keys);
        const velocities = both(outer.velocities, inner.velocities);
        const sample = sampleAt(inner.link);
        if (!sample || keys[0] > keys[1] || velocities[0] > velocities[1]) continue;
        const gens = defaults.slice();
        for (const [kind, value] of inner.values) gens[kind] = value;
        const extra = new Map(outer.values.filter(([kind]) => !sampleOnly.has(kind)));
        for (const [kind, value] of extra) gens[kind] = (gens[kind] as number) + value;
        out.push({ keys, velocities, gens, sample, ...(packed && { mods: joinMods(inner.mods, outer.mods) }) });
      }
    }
    return out;
  };

  const presets = new Map<string, number>();
  for (let p = 0; p < Math.floor(phdr.size / 38) - 1; p++) presets.set(`${u16(phdr.at + p * 38 + 22)}:${u16(phdr.at + p * 38 + 20)}`, p);
  const built = new Map<number, FontZone[]>();
  return {
    data,
    packed,
    zones: (bank, program) => {
      const preset = presets.get(`${bank}:${program}`);
      if (preset === undefined) return [];
      const zones = built.get(preset) ?? build(preset);
      built.set(preset, zones);
      return zones;
    },
  };
}
