import { spawn, type ChildProcess } from "node:child_process";
import { chmodSync, copyFileSync, linkSync, mkdirSync, rmSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { path7za } from "7zip-bin";
import type { ArchiveFormat, ArchiveStatus, Song } from "@opensuno/shared";
import { paths } from "../config";
import { newId } from "../db/database";
import type { EngineSupervisor } from "../engine/supervisor";
import { songMp3Path } from "./files";
import { decodeSongWav } from "./wav";

const keepMs = 60 * 60 * 1000;
const maxBuilding = 2;
const root = () => resolve(paths.tmp, "archives");

type Archive = ArchiveStatus & { userId: string; path: string; cancelled: boolean; child: ChildProcess | null; timer: NodeJS.Timeout | null };

export class ArchiveError extends Error {}

export function safeFileName(title: string) {
  return title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "").replace(/[. ]+$/, "").trim().slice(0, 120) || "song";
}

function uniqueName(title: string, ext: string, used: Set<string>) {
  const base = safeFileName(title);
  let name = `${base}.${ext}`;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n}).${ext}`;
  used.add(name.toLowerCase());
  return name;
}

function place(src: string, dest: string) {
  try {
    linkSync(src, dest);
  } catch {
    copyFileSync(src, dest);
  }
}

function sevenZip() {
  if (process.platform === "win32") return path7za;
  try {
    chmodSync(path7za, 0o755);
  } catch {
    return path7za;
  }
  return path7za;
}

function zipFolder(dir: string, out: string, onPercent: (p: number) => void, onChild: (c: ChildProcess) => void) {
  return new Promise<void>((done, fail) => {
    const child = spawn(sevenZip(), ["a", "-tzip", "-mx0", "-mcu=on", "-bsp1", "-bso0", "-y", out, "*"], { cwd: dir, windowsHide: true });
    onChild(child);
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => {
      const hits = d.toString("latin1").match(/(\d+)%/g);
      if (hits) onPercent(Number(hits[hits.length - 1]!.slice(0, -1)));
    });
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", (e) => fail(new ArchiveError(`7-Zip could not start: ${e.message}`)));
    child.on("close", (code) => (code === 0 ? done() : fail(new ArchiveError(Buffer.concat(err).toString("utf8").trim() || `7-Zip exited with ${code}`))));
  });
}

export class Archives {
  private items = new Map<string, Archive>();

  constructor(private engine: EngineSupervisor) {
    rmSync(root(), { recursive: true, force: true });
  }

  find(id: string, userId: string) {
    const a = this.items.get(id);
    return a && a.userId === userId ? a : null;
  }

  status(a: Archive): ArchiveStatus {
    return { id: a.id, state: a.state, percent: a.percent, detail: a.detail, name: a.name, size: a.size, count: a.count, skipped: a.skipped, error: a.error };
  }

  start(userId: string, songs: Song[], format: ArchiveFormat, skipped: number) {
    const building = [...this.items.values()].filter((a) => a.userId === userId && a.state === "building").length;
    if (building >= maxBuilding) throw new ArchiveError("Two downloads are already being zipped, wait for one to finish");
    const id = newId();
    const name = `OpenSuno ${songs.length} ${songs.length === 1 ? "song" : "songs"}${format === "wav" ? " WAV" : ""}.zip`;
    const a: Archive = { id, state: "building", percent: 0, detail: "Starting", name, size: 0, count: songs.length, skipped, error: null, userId, path: resolve(root(), id, "songs.zip"), cancelled: false, child: null, timer: null };
    this.items.set(id, a);
    void this.build(a, songs, format);
    return this.status(a);
  }

  drop(id: string) {
    const a = this.items.get(id);
    if (!a) return;
    a.cancelled = true;
    a.child?.kill();
    if (a.timer) clearTimeout(a.timer);
    this.items.delete(id);
    if (a.state !== "building") void rm(resolve(root(), id), { recursive: true, force: true });
  }

  private async build(a: Archive, songs: Song[], format: ArchiveFormat) {
    const dir = resolve(root(), a.id);
    const files = resolve(dir, "files");
    const gatherShare = format === "wav" ? 85 : 15;
    try {
      mkdirSync(files, { recursive: true });
      const used = new Set<string>();
      let placed = 0;
      for (let i = 0; i < songs.length; i++) {
        if (a.cancelled) throw new ArchiveError("Cancelled");
        const song = songs[i]!;
        a.detail = format === "wav" ? `Decoding ${i + 1} of ${songs.length}` : `Gathering ${i + 1} of ${songs.length}`;
        try {
          const src = format === "wav" ? await decodeSongWav(this.engine, song.id) : songMp3Path(song.id);
          place(src, resolve(files, uniqueName(song.title, format, used)));
          placed++;
        } catch {
          a.skipped++;
          a.count--;
        }
        a.percent = Math.round(((i + 1) / songs.length) * gatherShare);
      }
      if (placed === 0) throw new ArchiveError("None of those songs could be read");
      if (a.cancelled) throw new ArchiveError("Cancelled");
      a.detail = "Zipping";
      await zipFolder(files, a.path, (p) => (a.percent = gatherShare + Math.round((p * (100 - gatherShare)) / 100)), (c) => (a.child = c));
      a.child = null;
      if (a.cancelled) throw new ArchiveError("Cancelled");
      a.size = statSync(a.path).size;
      a.state = "ready";
      a.percent = 100;
      a.detail = "Ready";
      await rm(files, { recursive: true, force: true });
    } catch (err) {
      a.state = "failed";
      a.error = err instanceof Error ? err.message : "Could not build the zip";
      a.detail = "Failed";
      await rm(dir, { recursive: true, force: true });
    }
    if (a.cancelled) {
      await rm(dir, { recursive: true, force: true });
      return;
    }
    a.timer = setTimeout(() => this.drop(a.id), keepMs);
    a.timer.unref();
  }
}
