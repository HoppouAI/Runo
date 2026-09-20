import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const env = process.env;

export const config = {
  root,
  port: Number(env.OPENSUNO_PORT ?? 8787),
  host: env.OPENSUNO_HOST ?? "127.0.0.1",
  enginePort: Number(env.ACE_PORT ?? 8085),
  yue2Port: Number(env.YUE2_PORT ?? 8090),
  dataDir: resolve(env.OPENSUNO_DATA ?? resolve(root, "data")),
  binDir: resolve(env.OPENSUNO_BIN ?? resolve(root, "bin")),
  modelsDir: resolve(env.OPENSUNO_MODELS ?? resolve(root, "models")),
  assistModelsDir: resolve(env.OPENSUNO_ASSIST_MODELS ?? resolve(root, "models-llama-cpp")),
  whisperModelsDir: resolve(env.OPENSUNO_WHISPER_MODELS ?? resolve(root, "models-whisper")),
  adaptersDir: resolve(env.OPENSUNO_ADAPTERS ?? resolve(root, "adapters")),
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
  logs: resolve(config.dataDir, "logs"),
  tmp: resolve(config.dataDir, "tmp"),
  engine: resolve(env.OPENSUNO_ENGINE ?? resolve(config.binDir, "acestep")),
  yue2Engine: resolve(env.OPENSUNO_YUE2_ENGINE ?? resolve(config.binDir, "yue2")),
  yue2Models: resolve(env.OPENSUNO_YUE2_MODELS ?? resolve(config.modelsDir, "yue2")),
  youtube: resolve(env.OPENSUNO_YTDLP ?? resolve(config.binDir, "yt-dlp")),
};

export function ensureDirs() {
  for (const dir of [config.dataDir, config.modelsDir, config.assistModelsDir, config.whisperModelsDir, config.adaptersDir, ...Object.values(paths)]) {
    if (dir === paths.db) continue;
    mkdirSync(dir, { recursive: true });
  }
}
