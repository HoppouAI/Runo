import { Settings, type SettingsPatch } from "@opensuno/shared";
import type { Db, Row } from "../database";

const key = "settings";

function migrate(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const s = { ...(raw as Record<string, unknown>) };
  if (s.transcribeProvider === "local") s.transcribeProvider = "whisper";
  if (s.localMode === "external") {
    s.openaiMode = "custom";
    s.openaiEndpoint = s.localEndpoint;
    s.openaiApiKey = s.localApiKey;
    if (typeof s.localModel === "string" && s.localModel.trim()) s.openaiModel = s.localModel;
    if (s.enhanceProvider === "local") s.enhanceProvider = "openai";
    if (s.lyricsProvider === "local") s.lyricsProvider = "openai";
  }
  return s;
}

export class SettingsRepo {
  constructor(private db: Db) {}

  get(): Settings {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = $key").get({ key }) as Row | undefined;
    if (!row) return Settings.parse({});
    try {
      return Settings.parse(migrate(JSON.parse(String(row.value))));
    } catch {
      return Settings.parse({});
    }
  }

  update(patch: SettingsPatch): Settings {
    const current = this.get();
    const merged = Settings.parse({ ...current, ...patch, advanced: { ...current.advanced, ...(patch.advanced ?? {}) }, yue2: { ...current.yue2, ...(patch.yue2 ?? {}) } });
    this.db
      .prepare("INSERT INTO settings (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run({ key, value: JSON.stringify(merged) });
    return merged;
  }
}
