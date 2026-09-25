import { isUserPrefKey, Settings, userYue2Keys, type SettingsPatch } from "@opensuno/shared";
import type { Db, Row } from "../database";
import { currentUserId } from "../../auth/scope";

const key = "settings";

type Prefs = Record<string, unknown>;

function migrate(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const s = { ...(raw as Record<string, unknown>) };
  if (s.transcribeProvider === "local") s.transcribeProvider = "whisper";
  if (s.keepLoaded === true && s.modelMemory === undefined) s.modelMemory = "all";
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

function obj(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

export function splitPatch(patch: SettingsPatch) {
  const prefs: Prefs = {};
  const server: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (isUserPrefKey(k)) prefs[k] = v;
    else if (k === "yue2") {
      const y = obj(v);
      const mine = Object.fromEntries(Object.entries(y).filter(([yk]) => (userYue2Keys as readonly string[]).includes(yk)));
      const rest = Object.fromEntries(Object.entries(y).filter(([yk]) => !(userYue2Keys as readonly string[]).includes(yk)));
      if (Object.keys(mine).length) prefs.yue2 = mine;
      if (Object.keys(rest).length) server.yue2 = rest;
    } else server[k] = v;
  }
  return { prefs, server: server as SettingsPatch };
}

export class SettingsRepo {
  private cached: Settings | null = null;
  private prefCache = new Map<string, Prefs>();

  constructor(private db: Db) {}

  server(): Settings {
    if (this.cached) return this.cached;
    const row = this.db.prepare("SELECT value FROM settings WHERE key = $key").get({ key }) as Row | undefined;
    let parsed: Settings;
    try {
      parsed = Settings.parse(row ? migrate(JSON.parse(String(row.value))) : {});
    } catch {
      parsed = Settings.parse({});
    }
    this.cached = parsed;
    return parsed;
  }

  get(): Settings {
    const server = this.server();
    const prefs = this.prefs(currentUserId());
    if (Object.keys(prefs).length === 0) return server;
    const parsed = Settings.safeParse({ ...server, ...prefs, advanced: { ...server.advanced, ...obj(prefs.advanced) }, yue2: { ...server.yue2, ...obj(prefs.yue2) } });
    return parsed.success ? parsed.data : server;
  }

  changesServer(patch: SettingsPatch) {
    const current = this.server() as Record<string, unknown>;
    return Object.entries(splitPatch(patch).server).some(([k, v]) =>
      k === "yue2" ? Object.entries(obj(v)).some(([yk, yv]) => obj(current.yue2)[yk] !== yv) : JSON.stringify(current[k]) !== JSON.stringify(v),
    );
  }

  update(patch: SettingsPatch, allowServer = true): Settings {
    const { prefs, server } = splitPatch(patch);
    if (Object.keys(prefs).length) this.updatePrefs(currentUserId(), prefs);
    if (allowServer && Object.keys(server).length) this.updateServer(server);
    return this.get();
  }

  updateServer(patch: SettingsPatch): Settings {
    const current = this.server();
    const merged = Settings.parse({ ...current, ...patch, advanced: { ...current.advanced, ...(patch.advanced ?? {}) }, yue2: { ...current.yue2, ...(patch.yue2 ?? {}) } });
    this.db
      .prepare("INSERT INTO settings (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run({ key, value: JSON.stringify(merged) });
    this.cached = merged;
    return merged;
  }

  clearEverywhere(prefKey: string, value: unknown) {
    const server = this.server() as Record<string, unknown>;
    if (server[prefKey] === value) this.updateServer({ [prefKey]: "" } as SettingsPatch);
    for (const row of this.db.prepare("SELECT id FROM users").all() as Row[]) {
      const uid = String(row.id);
      if (this.prefs(uid)[prefKey] === value) this.resetPrefs(uid, [prefKey]);
    }
  }

  resetPrefs(uid: string, keys: string[]) {
    const prefs = { ...this.prefs(uid) };
    for (const k of keys) delete prefs[k];
    this.writePrefs(uid, prefs);
  }

  private prefs(uid: string): Prefs {
    const hit = this.prefCache.get(uid);
    if (hit) return hit;
    const row = this.db.prepare("SELECT prefs_json FROM users WHERE id = $uid").get({ uid }) as Row | undefined;
    let prefs: Prefs = {};
    try {
      prefs = row ? obj(JSON.parse(String(row.prefs_json))) : {};
    } catch {
      prefs = {};
    }
    this.prefCache.set(uid, prefs);
    return prefs;
  }

  private updatePrefs(uid: string, patch: Prefs) {
    const current = this.prefs(uid);
    const next: Prefs = { ...current, ...patch };
    if (patch.advanced) next.advanced = { ...obj(current.advanced), ...obj(patch.advanced) };
    if (patch.yue2) next.yue2 = { ...obj(current.yue2), ...obj(patch.yue2) };
    this.writePrefs(uid, next);
  }

  private writePrefs(uid: string, prefs: Prefs) {
    this.db.prepare("UPDATE users SET prefs_json = $prefs WHERE id = $uid").run({ uid, prefs: JSON.stringify(prefs) });
    this.prefCache.set(uid, prefs);
  }
}
