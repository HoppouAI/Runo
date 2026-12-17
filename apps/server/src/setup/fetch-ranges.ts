import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { open, type FileHandle } from "node:fs/promises";
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { authHeaders } from "./runo-manifest";

const chunkBytes = 16 * 1024 * 1024;
const workers = 16;
const attempts = 4;
const idleMs = 30_000;

const agents = { http: new http.Agent({ keepAlive: true, maxSockets: 64 }), https: new https.Agent({ keepAlive: true, maxSockets: 64 }) };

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
  let direct = await finalUrl(url, signal);

  const fetchChunk = async (fh: FileHandle, i: number) => {
    const start = i * chunkBytes;
    const end = start + sizeOf(i) - 1;
    for (let attempt = 0; ; attempt++) {
      let got = 0;
      try {
        const res = await getRange(attempt === 0 ? direct : url, start, end, signal);
        if (res.statusCode === 200) {
          res.destroy();
          throw new RangesUnsupported("server ignored the range header");
        }
        if (res.statusCode !== 206) {
          res.resume();
          throw new Error(`http ${res.statusCode}`);
        }
        await drain(res, fh, start, (n) => {
          got += n;
          received += n;
          onProgress(received);
        });
        if (got !== sizeOf(i)) throw new Error("short chunk");
        return;
      } catch (err) {
        received -= got;
        if (signal.aborted || attempt + 1 >= attempts || err instanceof RangesUnsupported) throw err;
        if (attempt === 0) direct = await finalUrl(url, signal);
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  };

  const work = async () => {
    const fh = await open(part, "r+");
    try {
      for (let i = pending.shift(); i !== undefined; i = pending.shift()) {
        await fetchChunk(fh, i);
        done.add(i);
        writeFileSync(marker, JSON.stringify({ chunk: chunkBytes, done: [...done] }));
      }
    } finally {
      await fh.close();
    }
  };

  await Promise.all(Array.from({ length: Math.min(workers, pending.length) }, work));
  if (existsSync(marker)) unlinkSync(marker);
}

function getRange(target: string, start: number, end: number, signal: AbortSignal, hops = 5): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const u = new URL(target);
    const secure = u.protocol !== "http:";
    const req = (secure ? https : http).get(u, { agent: secure ? agents.https : agents.http, signal, headers: { range: `bytes=${start}-${end}`, ...authHeaders(target) } }, (res) => {
      const location = res.headers.location;
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && location) {
        res.resume();
        if (hops <= 0) return reject(new Error("too many redirects"));
        return resolve(getRange(new URL(location, u).toString(), start, end, signal, hops - 1));
      }
      resolve(res);
    });
    req.setTimeout(idleMs, () => req.destroy(new Error("the download stalled")));
    req.on("error", reject);
  });
}

function drain(res: IncomingMessage, fh: FileHandle, start: number, onBytes: (n: number) => void) {
  return new Promise<void>((resolve, reject) => {
    let offset = start;
    let inflight = 0;
    let ended = false;
    let failed = false;
    const fail = (err: Error) => {
      if (failed) return;
      failed = true;
      res.destroy();
      reject(err);
    };
    const settle = () => {
      if (ended && inflight === 0 && !failed) resolve();
    };
    res.on("data", (buf: Buffer) => {
      const at = offset;
      offset += buf.length;
      inflight++;
      if (inflight >= 16) res.pause();
      fh.write(buf, 0, buf.length, at).then(() => {
        inflight--;
        onBytes(buf.length);
        if (inflight < 8 && res.isPaused()) res.resume();
        settle();
      }, fail);
    });
    res.on("end", () => {
      ended = true;
      settle();
    });
    res.on("error", fail);
    res.on("close", () => {
      if (!ended) fail(new Error("the connection closed early"));
    });
  });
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
    const parsed = JSON.parse(readFileSync(marker, "utf8")) as { chunk?: unknown; done?: unknown };
    if (parsed.chunk !== chunkBytes || !Array.isArray(parsed.done)) return [];
    return parsed.done.filter((n): n is number => Number.isInteger(n) && n >= 0);
  } catch {
    return [];
  }
}
