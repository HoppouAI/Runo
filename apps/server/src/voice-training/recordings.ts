import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { copyFile, link } from "node:fs/promises";
import { resolve } from "node:path";

const isAudio = (name: string) => name.endsWith(".flac") && !name.endsWith(".part.flac");

const files = (folder: string) => {
  const dir = resolve(folder, "audio");
  return existsSync(dir) ? readdirSync(dir).filter(isAudio).sort() : [];
};

export const hasRecordings = (folder: string) => files(folder).length > 0;

export async function takeRecordings(from: string, to: string) {
  const names = files(from);
  mkdirSync(resolve(to, "audio"), { recursive: true });
  for (const [i, name] of names.entries()) {
    const source = resolve(from, "audio", name);
    const dest = resolve(to, "audio", `kept-${String(i + 1).padStart(4, "0")}.flac`);
    await link(source, dest).catch(() => copyFile(source, dest));
  }
  return names.length;
}
