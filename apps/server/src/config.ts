import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const env = process.env;

export const foldersFile = resolve(root, "folders.json");

export const folderSources = {
  models: { env: "OPENSUNO_MODELS", fallback: resolve(root, "models") },
  adapters: { env: "OPENSUNO_ADAPTERS", fallback: resolve(root, "adapters") },
  assist: { env: "OPENSUNO_ASSIST_MODELS", fallback: resolve(root, "models-llama-cpp") },
  whisper: { env: "OPENSUNO_WHISPER_MODELS", fallback: resolve(root, "models-whisper") },
} as const;

export function readSavedFolders(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(foldersFile, "utf8"));
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === "string" && v.trim())) as Record<string, string>;
  } catch {
    return {};
  }
}

const saved = readSavedFolders();

export function folderPath(key: keyof typeof folderSources, stored: Record<string, string> = saved) {
  const source = folderSources[key];
  return resolve(env[source.env] ?? stored[key] ?? source.fallback);
}

export const config = {
  root,
  port: Number(env.OPENSUNO_PORT ?? 8787),
  host: env.OPENSUNO_HOST ?? "127.0.0.1",
  enginePort: Number(env.ACE_PORT ?? 8085),
  yue2Port: Number(env.YUE2_PORT ?? 8090),
  offload: env.OPENSUNO_OFFLOAD === "1" || process.argv.includes("--offload"),
  offloadPort: Number(env.OPENSUNO_OFFLOAD_PORT ?? 8788),
  dataDir: resolve(env.OPENSUNO_DATA ?? resolve(root, "data")),
  binDir: resolve(env.OPENSUNO_BIN ?? resolve(root, "bin")),
  modelsDir: folderPath("models"),
  assistModelsDir: folderPath("assist"),
  whisperModelsDir: folderPath("whisper"),
  adaptersDir: folderPath("adapters"),
  webDist: resolve(root, "apps/web/dist"),
};

export const paths = {
  db: resolve(config.dataDir, "opensuno.sqlite"),
  songs: resolve(config.dataDir, "songs"),
  uploads: resolve(config.dataDir, "uploads"),
  voices: resolve(config.dataDir, "voices"),
  wavCache: resolve(config.dataDir, "cache", "wav"),
  peaksCache: resolve(config.dataDir, "cache", "peaks"),
  abcCache: resolve(config.dataDir, "cache", "abc"),
  lyricsCache: resolve(config.dataDir, "cache", "lyrics"),
  logs: resolve(config.dataDir, "logs"),
  tmp: resolve(config.dataDir, "tmp"),
  engine: resolve(env.OPENSUNO_ENGINE ?? resolve(config.binDir, "acestep")),
  yue2Engine: resolve(env.OPENSUNO_YUE2_ENGINE ?? resolve(config.binDir, "yue2")),
  get yue2Models() {
    return resolve(env.OPENSUNO_YUE2_MODELS ?? resolve(config.modelsDir, "yue2"));
  },
  youtube: resolve(env.OPENSUNO_YTDLP ?? resolve(config.binDir, "yt-dlp")),
};

export function ensureDirs() {
  for (const dir of [config.dataDir, config.modelsDir, config.assistModelsDir, config.whisperModelsDir, config.adaptersDir, ...Object.values(paths)]) {
    if (dir === paths.db) continue;
    mkdirSync(dir, { recursive: true });
  }
}
