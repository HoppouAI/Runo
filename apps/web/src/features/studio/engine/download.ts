import { create } from "zustand";

export const useDownloads = create<Record<string, number>>(() => ({}));

const partBytes = 4 * 1024 * 1024;
const lanes = 8;
const tries = 3;
const waiting: (() => void)[] = [];
let running = 0;

async function inLane<T>(work: () => Promise<T>) {
  if (running >= lanes) await new Promise<void>((go) => waiting.push(go));
  else running++;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

class Refused extends Error {}

async function again<T>(work: () => Promise<T>): Promise<T> {
  for (let left = tries - 1; ; left--) {
    try {
      return await work();
    } catch (err) {
      if (left <= 0 || err instanceof Refused) throw err;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}

async function open(url: string, from: number) {
  const res = await fetch(url, { headers: { range: `bytes=${from}-${from + partBytes - 1}` } });
  if (res.ok && res.body) return res;
  throw res.status >= 500 ? new Error("The audio could not be downloaded") : new Refused("That audio file is missing");
}

async function pour(res: Response, into: Uint8Array, at: number, onBytes: (count: number) => void) {
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  let got = 0;
  try {
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      into.set(read.value, at + got);
      got += read.value.length;
      onBytes(read.value.length);
    }
    if (got !== Math.min(partBytes, into.length - at)) throw new Error("The audio could not be downloaded");
  } catch (err) {
    onBytes(-got);
    throw err;
  }
}

async function start(url: string) {
  const res = await open(url, 0);
  const size = Number(res.headers.get("content-range")?.split("/")[1]);
  return res.status === 206 && size ? { res, size } : { whole: await res.arrayBuffer() };
}

export async function downloadParts(id: string, url: string): Promise<ArrayBuffer> {
  const first = await again(() => inLane(() => start(url)));
  if (first.whole) return first.whole;
  const { res, size } = first;
  const bytes = new Uint8Array(size);
  let have = 0;
  let shownAt = 0;
  const onBytes = (count: number) => {
    have += count;
    if (performance.now() - shownAt < 120) return;
    shownAt = performance.now();
    useDownloads.setState({ [id]: have / size });
  };
  const part = (at: number) => again(() => inLane(async () => pour(await open(url, at), bytes, at, onBytes)));
  const others = Array.from({ length: Math.ceil(size / partBytes) - 1 }, (_, i) => part((i + 1) * partBytes));
  try {
    await Promise.all([pour(res, bytes, 0, onBytes).catch(() => part(0)), ...others]);
    return bytes.buffer;
  } finally {
    useDownloads.setState((s) => Object.fromEntries(Object.entries(s).filter(([key]) => key !== id)), true);
  }
}
