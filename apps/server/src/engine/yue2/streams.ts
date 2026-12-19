import type { SongStream } from "@runo/shared";

type Entry = { owner: string; chunks: Buffer[]; seconds: number; final: boolean; timer: NodeJS.Timeout | null };

const keepMs = 5 * 60_000;

export class StreamCache {
  private entries = new Map<string, Entry>();

  start(songId: string, owner: string) {
    this.drop(songId);
    const entry: Entry = { owner, chunks: [], seconds: 0, final: false, timer: null };
    this.entries.set(songId, entry);
    return this.view(songId, entry);
  }

  add(songId: string, chunk: Buffer, seconds: number) {
    const entry = this.entries.get(songId);
    if (!entry || entry.final) return null;
    entry.chunks.push(chunk);
    entry.seconds = seconds;
    return this.view(songId, entry);
  }

  finish(songId: string) {
    const entry = this.entries.get(songId);
    if (!entry) return null;
    entry.final = true;
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = setTimeout(() => this.drop(songId), keepMs);
    entry.timer.unref();
    return this.view(songId, entry);
  }

  chunk(songId: string, index: number) {
    return this.entries.get(songId)?.chunks[index] ?? null;
  }

  info(songId: string) {
    const entry = this.entries.get(songId);
    return entry ? this.view(songId, entry) : null;
  }

  listFor(owner: string) {
    return [...this.entries].filter(([, e]) => e.owner === owner && e.chunks.length > 0).map(([id, e]) => this.view(id, e));
  }

  drop(songId: string) {
    const entry = this.entries.get(songId);
    if (entry?.timer) clearTimeout(entry.timer);
    this.entries.delete(songId);
  }

  private view(songId: string, entry: Entry): SongStream {
    return { songId, chunks: entry.chunks.length, seconds: entry.seconds, final: entry.final };
  }
}
