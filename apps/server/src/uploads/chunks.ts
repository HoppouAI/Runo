import { createWriteStream, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { copyFile, rename, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { paths } from "../config";
import { newId } from "../db/database";

export const chunkBytes = 32 * 1024 * 1024;
export const maxChunkBody = chunkBytes + 1024 * 1024;
const maxTotal = 4 * 1024 * 1024 * 1024;
const maxOpenPerUser = 8;
const idleMs = 60 * 60 * 1000;
const root = () => resolve(paths.tmp, "chunks");

type Session = { id: string; userId: string; name: string; size: number; received: number; path: string; touched: number; busy: boolean };

export class ChunkError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 413 | 429,
    readonly received?: number,
  ) {
    super(message);
  }
}

export async function moveFile(from: string, to: string) {
  try {
    await rename(from, to);
  } catch {
    await copyFile(from, to);
    await rm(from, { force: true });
  }
}

export class ChunkUploads {
  private items = new Map<string, Session>();

  constructor() {
    rmSync(root(), { recursive: true, force: true });
    setInterval(() => this.sweep(), 10 * 60 * 1000).unref();
  }

  open(userId: string, name: string, size: number) {
    if (!Number.isInteger(size) || size <= 0) throw new ChunkError("The file is empty", 400);
    if (size > maxTotal) throw new ChunkError("That file is over 4 GB", 413);
    const open = [...this.items.values()].filter((s) => s.userId === userId).length;
    if (open >= maxOpenPerUser) throw new ChunkError("Too many uploads going at once, wait for one to finish", 429);
    mkdirSync(root(), { recursive: true });
    const id = newId();
    const path = resolve(root(), `${id}.part`);
    writeFileSync(path, "");
    this.items.set(id, { id, userId, name: name.slice(0, 255), size, received: 0, path, touched: Date.now(), busy: false });
    return { id, chunkSize: chunkBytes };
  }

  private mine(id: string, userId: string) {
    const s = this.items.get(id);
    if (!s || s.userId !== userId) throw new ChunkError("That upload expired, start it again", 404);
    return s;
  }

  async append(id: string, userId: string, offset: number, body: ReadableStream<Uint8Array>) {
    const s = this.mine(id, userId);
    if (s.busy) throw new ChunkError("That part is still being written", 409, s.received);
    if (offset !== s.received) throw new ChunkError("Out of order part", 409, s.received);
    s.busy = true;
    let bytes = 0;
    const limit = Math.min(maxChunkBody, s.size - s.received);
    const counter = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        bytes += chunk.length;
        if (bytes > limit) cb(new ChunkError("That part is bigger than the file", 413));
        else cb(null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(body as never), counter, createWriteStream(s.path, { flags: "r+", start: offset }));
      s.received += bytes;
      s.touched = Date.now();
      return s.received;
    } finally {
      s.busy = false;
    }
  }

  async adopt(userId: string, name: string, path: string, size: number) {
    const { id } = this.open(userId, name, size);
    const s = this.mine(id, userId);
    await moveFile(path, s.path);
    s.received = size;
    return id;
  }

  take(id: string, userId: string) {
    const s = this.mine(id, userId);
    if (s.busy || s.received !== s.size) throw new ChunkError("The upload is not finished yet", 409, s.received);
    this.items.delete(id);
    return { path: s.path, name: s.name, size: s.size };
  }

  cancel(id: string, userId: string) {
    const s = this.items.get(id);
    if (!s || s.userId !== userId) return;
    this.items.delete(id);
    void rm(s.path, { force: true });
  }

  private sweep() {
    const cutoff = Date.now() - idleMs;
    for (const s of this.items.values()) {
      if (s.busy || s.touched > cutoff) continue;
      this.items.delete(s.id);
      void rm(s.path, { force: true });
    }
  }
}

let instance: ChunkUploads | null = null;

export function chunkUploads() {
  instance ??= new ChunkUploads();
  return instance;
}
