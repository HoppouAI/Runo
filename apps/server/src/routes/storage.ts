import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import { ClearStorageRequest, LocationsPatch, type LocationsResult, type StorageDrives, type StorageFolder, type StorageFolderKey, type StorageReport } from "@runo/shared";
import type { AppContext } from "../context";
import { config, folderSources, paths } from "../config";
import { usersRoot } from "../auth/folders";
import { applyLocations, copySongs, listDrives, listLocations, LocationError, removeOld } from "../setup/locations";
import { badRequest, parseBody } from "./validate";

type FolderSpec = Omit<StorageFolder, "bytes" | "files">;

const folderSpecs = (): FolderSpec[] => [
  { key: "songs", label: "Songs", body: "Playback mp3s and the latents that make songs editable", path: paths.songs, clearable: false },
  { key: "uploads", label: "Uploads", body: "Original files you added, kept until the import finishes", path: paths.uploads, clearable: true },
  { key: "voices", label: "Voices", body: "Saved singer references", path: paths.voices, clearable: false },
  { key: "voiceModels", label: "Voice models", body: "Trained voices for Voice Conversion", path: paths.voiceModels, clearable: false },
  { key: "voiceTraining", label: "Voice training", body: "Recordings and saved progress of voices people train, kept for two weeks so they can train further", path: paths.voiceTraining, clearable: false },
  { key: "studio", label: "Studio", body: "Recordings and imported audio used by Studio projects", path: paths.studio, clearable: false },
  { key: "accounts", label: "Other accounts", body: "Songs, voices and uploads from everyone else who signs in", path: usersRoot(), clearable: false },
  { key: "wav", label: "WAV cache", body: "Decoded WAV downloads, rebuilt on demand", path: paths.wavCache, clearable: true },
  { key: "peaks", label: "Waveform cache", body: "Waveform shapes for the audio cards, rebuilt on demand", path: paths.peaksCache, clearable: true },
  { key: "abc", label: "Scores", body: "Melodies YuE2 transcribed from cover sources, rebuilt on demand", path: paths.abcCache, clearable: true },
  { key: "stems", label: "Conversion vocals", body: "Vocals pulled out for voice conversions, so the next one starts right away. Kept for two weeks after you last used them", path: paths.stemCache, clearable: true },
  { key: "shareVideos", label: "Link players", body: "Shared songs as small videos, so they play inside Discord. Made again when a link is posted", path: paths.shareVideos, clearable: true },
  { key: "logs", label: "Logs", body: "Engine output for bug reports", path: paths.logs, clearable: true },
  { key: "tmp", label: "Temporary files", body: "Scratch space, safe to clear when nothing is running", path: paths.tmp, clearable: true },
  { key: "models", label: "Models", body: "Downloaded sound models and composers, plus the YuE2 files", path: config.modelsDir, clearable: false },
  { key: "llama", label: "Writing helpers", body: "The local language model files the writing helpers load", path: config.assistModelsDir, clearable: false },
  { key: "whisper", label: "Whisper", body: "Transcription models and the voice detector", path: config.whisperModelsDir, clearable: false },
  { key: "adapters", label: "LoRAs", body: "Style adapters that steer the sound model", path: config.adaptersDir, clearable: false },
  { key: "engine", label: "Engine", body: "The music engine binaries", path: paths.runoEngine, clearable: false },
];

async function measure(dir: string): Promise<{ bytes: number; files: number }> {
  let bytes = 0;
  let files = 0;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return { bytes, files };
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await measure(full);
      bytes += sub.bytes;
      files += sub.files;
    } else if (entry.isFile()) {
      try {
        bytes += (await stat(full)).size;
        files += 1;
      } catch {
        continue;
      }
    }
  }
  return { bytes, files };
}

async function clearFolder(dir: string) {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const name of entries) {
    await rm(join(dir, name), { recursive: true, force: true });
    removed += 1;
  }
  return removed;
}

export function storageRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", async (c) => {
    const measured = await Promise.all(folderSpecs().map(async (f) => ({ ...f, ...(await measure(f.path)) })));
    const report: StorageReport = {
      dataDir: config.dataDir,
      modelsDir: config.modelsDir,
      totalBytes: measured.reduce((sum, f) => sum + f.bytes, 0),
      folders: measured,
    };
    return c.json(report);
  });

  app.post("/clear", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = ClearStorageRequest.safeParse(body);
    if (!parsed.success) badRequest("key is required");
    const key: StorageFolderKey = parsed.data.key;
    const spec = folderSpecs().find((f) => f.key === key);
    if (!spec || !spec.clearable) badRequest("That folder cannot be cleared");
    if (key === "uploads" && ctx.jobs.active().length > 0) badRequest("Wait for the running import to finish first");
    if (key === "logs") await ctx.runo.closeLogFile();
    const removed = await clearFolder(spec.path);
    return c.json({ ok: true, removed });
  });

  app.get("/locations", (c) => c.json(listLocations()));

  app.get("/drives", (c) => c.json({ drives: listDrives() } satisfies StorageDrives));

  app.put("/locations", async (c) => {
    const patch = await parseBody(c, LocationsPatch);
    let changed;
    let old: string[] = [];
    try {
      if (patch.songs !== undefined && process.env[folderSources.songs.env] === undefined) {
        if (ctx.jobs.active().length > 0) badRequest("Wait for the songs being made to finish before moving the songs folder");
        old = await copySongs(patch.songs || folderSources.songs.fallback);
      }
      ({ changed } = applyLocations(patch));
    } catch (err) {
      if (err instanceof LocationError) badRequest(err.message);
      throw err;
    }
    if (changed.includes("songs")) await removeOld(old);
    if (changed.some((k) => k === "models" || k === "adapters")) ctx.engine.modelsChanged();
    if (changed.includes("models")) ctx.yue2.modelsChanged();
    return c.json({ locations: listLocations(), changed, moved: changed.includes("songs") ? old.length : 0 } satisfies LocationsResult);
  });

  return app;
}
