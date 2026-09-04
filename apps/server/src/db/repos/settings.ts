import { Settings, type SettingsInput } from "@opensuno/shared";
import type { Db, Row } from "../database";

const key = "settings";

export class SettingsRepo {
  constructor(private db: Db) {}

  get(): Settings {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = $key").get({ key }) as Row | undefined;
    if (!row) return Settings.parse({});
    try {
      return Settings.parse(JSON.parse(String(row.value)));
    } catch {
      return Settings.parse({});
    }
  }

  update(patch: SettingsInput): Settings {
    const merged = Settings.parse({ ...this.get(), ...patch, advanced: { ...this.get().advanced, ...(patch.advanced ?? {}) } });
    this.db
      .prepare("INSERT INTO settings (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run({ key, value: JSON.stringify(merged) });
    return merged;
  }
}
