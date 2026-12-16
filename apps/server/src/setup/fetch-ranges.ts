import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { open, type FileHandle } from "node:fs/promises";
import { authHeaders } from "./runo-manifest";

const chunkBytes = 32 * 1024 * 1024;
const workers = 8;

export class RangesUnsupported extends Error {}

type Progress = (received: number) => void;

export async function fetchRanges(url: string, part: string, total: number, signal: AbortSignal, onProgress: Progress) {
  const count = Math.ceil(total / chunkBytes);
  const marker = `${part}.chunks`;
  const sizeOf = (i: number) => Math.min(chunkBytes, total - i * chunkBytes);
  const done = await prepareFile(part, marker, total, count);
  let received = [...done].reduce((n, i) => n + sizeOf(i), 0);
  onProgress(received);
  const pending = [...Array(count).keys()].filter((i) => !done.has(i));
  const direct = await finalUrl(url, signal);

  const fetchChunk = async (fh: FileHandle, i: number) => {
    const start = i * chunkBytes;
    const end = start + sizeOf(i) - 1;
    for (let attempt = 0; ; attempt++) {
      let got = 0;
      try {
        const target = attempt === 0 ? direct : url;
        const res = await fetch(target, { signal, redirect: "follow", headers: { range: `bytes=${start}-${end}`, ...authHeaders(target) } });
        if (res.status === 200) throw new RangesUnsupported("server ignored the range header");
        if (res.status !== 206 || !res.body) throw new Error(`http ${res.status}`);
        for await (const piece of res.body) {
          const buf = Buffer.from(piece);
          await fh.write(buf, 0, buf.length, start + got);
          got += buf.length;
          received += buf.length;
          onProgress(received);
        }
        if (got !== sizeOf(i)) throw new Error("short chunk");
        return;
      } catch (err) {
        received -= got;
        if (signal.aborted || attempt >= 2 || err instanceof RangesUnsupported) throw err;
      }
    }
  };

  const work = async () => {
    const fh = await open(part, "r+");
    try {
      for (let i = pending.shift(); i !== undefined; i = pending.shift()) {
        await fetchChunk(fh, i);
        done.add(i);
        writeFileSync(marker, JSON.stringify([...done]));
      }
    } finally {
      await fh.close();
    }
  };

  await Promise.all(Array.from({ length: Math.min(workers, pending.length) }, work));
  if (existsSync(marker)) unlinkSync(marker);
}

async function prepareFile(part: string, marker: string, total: number, count: number) {
  const done = new Set<number>();
  const fh = await open(part, existsSync(part) ? "r+" : "w+");
  try {
    const size = (await fh.stat()).size;
    if (size === total) {
      for (const i of loadMarker(marker)) if (i < count) done.add(i);
    } else {
      for (let i = 0; (i + 1) * chunkBytes <= size && i < count; i++) done.add(i);
      await fh.truncate(total);
    }
  } finally {
    await fh.close();
  }
  return done;
}

async function finalUrl(url: string, signal: AbortSignal) {
  try {
    const res = await fetch(url, { method: "HEAD", signal, redirect: "follow", headers: authHeaders(url) });
    return res.url || url;
  } catch {
    return url;
  }
}

function loadMarker(marker: string): number[] {
  if (!existsSync(marker)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(marker, "utf8"));
    return Array.isArray(parsed) ? parsed.filter((n): n is number => Number.isInteger(n) && n >= 0) : [];
  } catch {
    return [];
  }
}
