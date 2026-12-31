import { createHash } from "node:crypto";
import { createReadStream, existsSync, renameSync, rmSync, statSync } from "node:fs";
import { mkdir, open, rename, writeFile, type FileHandle } from "node:fs/promises";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { fontKey, museFont, museSoundById, museSound, studioMuseSounds, type StudioDoc } from "@runo/shared";
import { paths } from "../config";
import { newId } from "../db/database";
import { fetchRanges } from "../setup/fetch-ranges";

const source = {
  url: "https://raw.githubusercontent.com/musescore/MuseScore/37128c5ac8f9af804b63650610952414421828b8/share/sound/MS%20Basic.sf3",
  bytes: 51_278_610,
  sha256: "5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c",
};

const tables = ["phdr", "pbag", "pmod", "pgen", "inst", "ibag", "imod", "igen", "shdr"] as const;
type Table = (typeof tables)[number];
type Index = Record<Table, Buffer> & { samplesAt: number };

const sizes: Record<Table, number> = { phdr: 38, pbag: 4, pmod: 10, pgen: 4, inst: 22, ibag: 4, imod: 10, igen: 4, shdr: 46 };
const links = { instrument: 41, sample: 53 };

const fontPath = () => resolve(paths.commonModels, "ms-basic.sf3");
const here = () => statSync(fontPath(), { throwIfNoEntry: false })?.size === source.bytes;

let getting: Promise<void> | null = null;
let index: Promise<Index> | null = null;
const making = new Map<string, Promise<string>>();

async function download() {
  await mkdir(paths.commonModels, { recursive: true });
  const part = `${fontPath()}.part`;
  await fetchRanges(source.url, part, source.bytes, AbortSignal.timeout(10 * 60 * 1000), () => undefined);
  const hash = createHash("sha256");
  await pipeline(createReadStream(part), hash);
  if (hash.digest("hex") !== source.sha256) {
    rmSync(part, { force: true });
    throw new Error("The MuseScore SoundFont did not download right, try again");
  }
  if (existsSync(fontPath())) rmSync(fontPath());
  renameSync(part, fontPath());
}

export function getMuseFont() {
  if (here()) return Promise.resolve();
  getting ??= download().finally(() => {
    getting = null;
  });
  return getting;
}

async function readAt(file: FileHandle, at: number, length: number) {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, at);
  if (bytesRead < length) throw new Error("The MuseScore SoundFont is damaged");
  return buffer;
}

async function readIndex(file: FileHandle): Promise<Index> {
  const found: Partial<Index> = {};
  for (let at = 12; at + 8 <= source.bytes; ) {
    const head = await readAt(file, at, 8);
    const id = head.toString("latin1", 0, 4);
    const size = head.readUInt32LE(4);
    if (id === "LIST") {
      at += 12;
      continue;
    }
    if (id === "smpl") found.samplesAt = at + 8;
    else if (tables.includes(id as Table)) found[id as Table] = await readAt(file, at + 8, size);
    at += 8 + size + (size % 2);
  }
  return found as Index;
}

function chunk(id: string, ...data: Buffer[]) {
  const head = Buffer.alloc(8);
  head.write(id, 0, "latin1");
  const size = data.reduce((sum, b) => sum + b.length, 0);
  head.writeUInt32LE(size, 4);
  return Buffer.concat([head, ...data, Buffer.alloc(size % 2)]);
}

function numbered() {
  const order: number[] = [];
  const known = new Map<number, number>();
  const at = (old: number) => {
    const hit = known.get(old);
    if (hit !== undefined) return hit;
    known.set(old, order.length);
    return order.push(old) - 1;
  };
  return { order, at };
}

function copyZones(font: Index, side: "p" | "i", ranges: [number, number][], link: number, renumber: (old: number) => number) {
  const [bag, gen, mod] = [font[`${side}bag`], font[`${side}gen`], font[`${side}mod`]];
  const [bags, gens, mods]: [Buffer[], Buffer[], Buffer[]] = [[], [], []];
  const mark = () => {
    const entry = Buffer.alloc(4);
    entry.writeUInt16LE(gens.length, 0);
    entry.writeUInt16LE(mods.length, 2);
    bags.push(entry);
  };
  const starts = ranges.map(([from, to]) => {
    const start = bags.length;
    for (let b = from; b < to; b++) {
      mark();
      for (let g = bag.readUInt16LE(b * 4); g < bag.readUInt16LE(b * 4 + 4); g++) {
        const entry = Buffer.from(gen.subarray(g * 4, g * 4 + 4));
        if (entry.readUInt16LE(0) === link) entry.writeUInt16LE(renumber(entry.readUInt16LE(2)), 2);
        gens.push(entry);
      }
      for (let m = bag.readUInt16LE(b * 4 + 2); m < bag.readUInt16LE(b * 4 + 6); m++) mods.push(mod.subarray(m * 10, m * 10 + 10));
    }
    return start;
  });
  mark();
  return { starts, end: bags.length - 1, chunks: [chunk(`${side}bag`, ...bags), chunk(`${side}mod`, ...mods, Buffer.alloc(10)), chunk(`${side}gen`, ...gens, Buffer.alloc(4))] };
}

function relinked(entry: Buffer, at: number, bag: number) {
  const copy = Buffer.from(entry);
  copy.writeUInt16LE(bag, at);
  return copy;
}

async function onlySound(file: FileHandle, font: Index, bank: number, program: number) {
  const row = (table: Table, i: number) => font[table].subarray(i * sizes[table], (i + 1) * sizes[table]);
  const count = font.phdr.length / sizes.phdr - 1;
  const preset = Array.from({ length: count }, (_, i) => i).find((i) => row("phdr", i).readUInt16LE(20) === program && row("phdr", i).readUInt16LE(22) === bank);
  if (preset === undefined) throw new Error("The MuseScore SoundFont does not have that sound");
  const instruments = numbered();
  const samples = numbered();
  const outer = copyZones(font, "p", [[row("phdr", preset).readUInt16LE(24), row("phdr", preset + 1).readUInt16LE(24)]], links.instrument, instruments.at);
  const inner = copyZones(font, "i", instruments.order.map((i) => [row("inst", i).readUInt16LE(20), row("inst", i + 1).readUInt16LE(20)]), links.sample, samples.at);
  const sounds: Buffer[] = [];
  const heads: Buffer[] = [];
  let at = 0;
  for (const i of samples.order) {
    const head = Buffer.from(row("shdr", i));
    const [from, to] = [head.readUInt32LE(20), head.readUInt32LE(24)];
    sounds.push(await readAt(file, font.samplesAt + from, to - from));
    head.writeUInt32LE(at, 20);
    head.writeUInt32LE((at += to - from), 24);
    heads.push(head);
  }
  const list = (kind: string, ...chunks: Buffer[]) => chunk("LIST", Buffer.from(kind, "latin1"), ...chunks);
  return chunk(
    "RIFF",
    Buffer.from("sfbk", "latin1"),
    list("sdta", chunk("smpl", ...sounds)),
    list(
      "pdta",
      chunk("phdr", relinked(row("phdr", preset), 24, 0), relinked(row("phdr", count), 24, outer.end)),
      ...outer.chunks,
      chunk("inst", ...instruments.order.map((i, n) => relinked(row("inst", i), 20, inner.starts[n] as number)), relinked(row("inst", font.inst.length / sizes.inst - 1), 20, inner.end)),
      ...inner.chunks,
      chunk("shdr", ...heads, Buffer.alloc(sizes.shdr)),
    ),
  );
}

async function make(bank: number, program: number, path: string) {
  await getMuseFont();
  const file = await open(fontPath());
  try {
    index ??= readIndex(file);
    const font = await index.catch((err: unknown) => {
      index = null;
      throw err;
    });
    const part = `${path}.${newId()}`;
    await mkdir(paths.fontCache, { recursive: true });
    await writeFile(part, await onlySound(file, font, bank, program));
    await rename(part, path);
    return path;
  } finally {
    await file.close();
  }
}

export async function museSoundPath(bank: number, program: number) {
  if (!museSoundById(museSound(program, bank))) return null;
  const key = fontKey({ id: museFont, bank, program });
  const path = resolve(paths.fontCache, `${key}.sf3`);
  if (existsSync(path)) return path;
  const running = making.get(key) ?? make(bank, program, path).finally(() => making.delete(key));
  making.set(key, running);
  return running;
}

export async function museAssets(doc: StudioDoc) {
  const found: Record<string, string> = {};
  await Promise.all(
    studioMuseSounds(doc).map(async (sound) => {
      const path = await museSoundPath(sound.bank, sound.program).catch(() => null);
      if (path) found[fontKey(sound)] = path;
    }),
  );
  return found;
}
