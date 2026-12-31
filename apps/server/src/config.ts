import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const env = process.env;

for (const [key, value] of Object.entries(env)) if (key.startsWith("OPENSUNO_") && env[`RUNO_${key.slice(9)}`] === undefined) env[`RUNO_${key.slice(9)}`] = value;

export const foldersFile = resolve(env.RUNO_FOLDERS ?? resolve(root, "folders.json"));

export const folderSources = {
  models: { env: "RUNO_MODELS", fallback: resolve(root, "models") },
  adapters: { env: "RUNO_ADAPTERS", fallback: resolve(root, "adapters") },
  assist: { env: "RUNO_ASSIST_MODELS", fallback: resolve(root, "models-llama-cpp") },
  whisper: { env: "RUNO_WHISPER_MODELS", fallback: resolve(root, "models-whisper") },
  songs: { env: "RUNO_SONGS", fallback: resolve(env.RUNO_DATA ?? resolve(root, "data"), "songs") },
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
  port: Number(env.RUNO_PORT ?? 8787),
  host: env.RUNO_HOST ?? "127.0.0.1",
  yue2Gpu: env.RUNO_YUE2_GPU ?? "",
  flashGpu: env.RUNO_FLASH_GPU ?? "",
  flashDecoderGpu: env.RUNO_FLASH_DECODER_GPU ?? "",
  runoPort: Number(env.RUNO_CPP_PORT ?? 8084),
  offload: env.RUNO_SERVER === "1" || env.RUNO_OFFLOAD === "1" || process.argv.includes("--server") || process.argv.includes("--offload"),
  offloadPort: Number(env.RUNO_SERVER_PORT ?? env.RUNO_OFFLOAD_PORT ?? 8788),
  dataDir: resolve(env.RUNO_DATA ?? resolve(root, "data")),
  binDir: resolve(env.RUNO_BIN ?? resolve(root, "bin")),
  modelsDir: folderPath("models"),
  assistModelsDir: folderPath("assist"),
  whisperModelsDir: folderPath("whisper"),
  adaptersDir: folderPath("adapters"),
  songsDir: folderPath("songs"),
  webDist: resolve(root, "apps/web/dist"),
};

export const paths = {
  db: databaseFile(),
  get songs() {
    return config.songsDir;
  },
  uploads: resolve(config.dataDir, "uploads"),
  voices: resolve(config.dataDir, "voices"),
  studio: resolve(config.dataDir, "studio"),
  voiceModels: resolve(config.dataDir, "voice-models"),
  voiceTraining: resolve(config.dataDir, "voice-training"),
  servedTrainings: resolve(config.dataDir, "voice-training", "served"),
  servedVoices: resolve(config.dataDir, "cache", "served-voices"),
  wavCache: resolve(config.dataDir, "cache", "wav"),
  peaksCache: resolve(config.dataDir, "cache", "peaks"),
  abcCache: resolve(config.dataDir, "cache", "abc"),
  stemCache: resolve(config.dataDir, "cache", "stems"),
  fontCache: resolve(config.dataDir, "cache", "fonts"),
  lyricsCache: resolve(config.dataDir, "cache", "lyrics"),
  masterCache: resolve(config.dataDir, "cache", "master"),
  shareVideos: resolve(config.dataDir, "cache", "share"),
  logs: resolve(config.dataDir, "logs"),
  tmp: resolve(config.dataDir, "tmp"),
  get yue2Models() {
    return resolve(env.RUNO_YUE2_MODELS ?? resolve(config.modelsDir, "yue2"));
  },
  get rvcBases() {
    return resolve(config.modelsDir, "rvc-pretrained");
  },
  get commonModels() {
    return resolve(env.RUNO_COMMON_MODELS ?? resolve(config.modelsDir, "common"));
  },
  runoEngine: resolve(env.RUNO_CPP_ENGINE ?? resolve(config.binDir, "runo")),
  get flashModels() {
    return resolve(env.RUNO_FLASH_MODELS ?? resolve(config.modelsDir, "flash"));
  },
  youtube: resolve(env.RUNO_YTDLP ?? resolve(config.binDir, "yt-dlp")),
};

export function ensureDirs() {
  for (const dir of [config.dataDir, config.modelsDir, config.assistModelsDir, config.whisperModelsDir, config.adaptersDir, ...Object.values(paths)]) {
    if (dir === paths.db) continue;
    mkdirSync(dir, { recursive: true });
  }
}

function databaseFile() {
  const old = resolve(config.dataDir, "opensuno.sqlite");
  const next = resolve(config.dataDir, "runo.sqlite");
  return !existsSync(next) && existsSync(old) ? old : next;
}
