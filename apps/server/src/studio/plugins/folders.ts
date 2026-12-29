import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { config } from "../../config";

const listFile = resolve(config.dataDir, "studio-plugin-folders.json");
export const ownFolder = resolve(config.dataDir, "vst");
const deepest = 5;

export function addedFolders(): string[] {
  try {
    const list: unknown = JSON.parse(readFileSync(listFile, "utf8"));
    return Array.isArray(list) ? list.filter((f) => typeof f === "string") : [];
  } catch {
    return [];
  }
}

const same = (a: string, b: string) => (process.platform === "linux" ? a === b : a.toLowerCase() === b.toLowerCase());

export function addFolder(typed: string) {
  const path = typed.replace(/^"(.*)"$/, "$1");
  if (!isAbsolute(path)) throw new Error("Type the whole path of the folder");
  const folder = resolve(path);
  if (!existsSync(folder) || !statSync(folder).isDirectory()) throw new Error("There is no folder there");
  if (dirname(folder) === folder) throw new Error("Pick the folder with the plugins in it, not a whole drive");
  if (pluginFolders().some((f) => same(f, folder))) throw new Error("Runo already looks in that folder");
  writeFileSync(listFile, JSON.stringify([...addedFolders(), folder]));
}

export function dropFolder(path: string) {
  writeFileSync(listFile, JSON.stringify(addedFolders().filter((f) => !same(f, path))));
}

export const pluginFolders = () => {
  const home = homedir();
  const usual = { win32: [join(process.env.CommonProgramFiles ?? "C:\\Program Files\\Common Files", "VST3"), ...(process.env.LOCALAPPDATA ? [join(process.env.LOCALAPPDATA, "Programs", "Common", "VST3")] : [])], darwin: ["/Library/Audio/Plug-Ins/VST3", join(home, "Library/Audio/Plug-Ins/VST3")], linux: ["/usr/lib/vst3", "/usr/local/lib/vst3", join(home, ".vst3")] } as Partial<Record<NodeJS.Platform, string[]>>;
  return [...new Set([...(usual[process.platform] ?? []), ownFolder, ...addedFolders()])];
};

function insideBundle(bundle: string) {
  if (process.platform !== "win32" || !statSync(bundle).isDirectory()) return [bundle];
  const dir = join(bundle, "Contents", process.arch === "arm64" ? "arm64-win" : "x86_64-win");
  return existsSync(dir) ? readdirSync(dir).filter((f) => /\.vst3$/i.test(f)).map((f) => join(dir, f)) : [];
}

export function pluginFiles(dir: string, depth = 0): string[] {
  if (depth > deepest || !existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = join(dir, e.name);
      if (/\.vst3$/i.test(e.name)) return insideBundle(full);
      return e.isDirectory() ? pluginFiles(full, depth + 1) : [];
    });
  } catch {
    return [];
  }
}
