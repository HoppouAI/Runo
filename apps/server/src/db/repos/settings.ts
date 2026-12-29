import { isUserPrefKey, ModelTier, Settings, tierInfo, userAdvancedKeys, userYue2Keys, type SettingsPatch } from "@runo/shared";
import type { Db, Row } from "../database";
import { currentUserId } from "../../auth/scope";

const key = "settings";

type Prefs = Record<string, unknown>;

function migrate(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const s = { ...(raw as Record<string, unknown>) };
  if (s.transcribeProvider === "local") s.transcribeProvider = "whisper";
  if (s.keepLoaded === true && s.modelMemory === undefined) s.modelMemory = "all";
  if (!Array.isArray(s.preload)) s.preload = s.prewarm === false ? [] : [ModelTier.safeParse(s.modelTier).success ? tierInfo[s.modelTier as ModelTier].engine : "ace"];
  if (s.localMode === "external") {
    s.openaiMode = "custom";
    s.openaiEndpoint = s.localEndpoint;
    s.openaiApiKey = s.localApiKey;
    if (typeof s.localModel === "string" && s.localModel.trim()) s.openaiModel = s.localModel;
    if (s.enhanceProvider === "local") s.enhanceProvider = "openai";
    if (s.lyricsProvider === "local") s.lyricsProvider = "openai";
  }
  if (!Array.isArray(s.servers) && typeof s.offloadUrl === "string" && s.offloadUrl.trim()) {
    s.servers = [{ id: "server-1", url: s.offloadUrl, key: typeof s.offloadKey === "string" ? s.offloadKey : "", tasks: { generate: false, ...obj(s.offloadTasks) } }];
  }
  if (obj(s.yue2).backbone === "rs-tw") s.yue2 = { ...obj(s.yue2), backbone: "stock" };
  return s;
}

function obj(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

const nested: Record<string, readonly string[]> = { advanced: userAdvancedKeys, yue2: userYue2Keys };

function pick(v: unknown, keys: readonly string[], mine: boolean) {
  return Object.fromEntries(Object.entries(obj(v)).filter(([k]) => keys.includes(k) === mine));
}

export function splitPatch(patch: SettingsPatch) {
  const prefs: Prefs = {};
  const server: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (isUserPrefKey(k)) prefs[k] = v;
    else if (nested[k]) {
      const mine = pick(v, nested[k], true);
      const rest = pick(v, nested[k], false);
      if (Object.keys(mine).length) prefs[k] = mine;
      if (Object.keys(rest).length) server[k] = rest;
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
    // older prefs can still hold steps, shift and so on from when they were per user, only the user keys count now
    const parsed = Settings.safeParse({ ...server, ...prefs, advanced: { ...server.advanced, ...pick(prefs.advanced, userAdvancedKeys, true) }, yue2: { ...server.yue2, ...pick(prefs.yue2, userYue2Keys, true) } });
    return parsed.success ? parsed.data : server;
  }

  changesServer(patch: SettingsPatch) {
    const current = this.server() as Record<string, unknown>;
    // the web sends the whole advanced and yue2 objects on every edit, update() drops their server keys for non staff
    return Object.entries(splitPatch(patch).server).some(([k, v]) => !nested[k] && JSON.stringify(current[k]) !== JSON.stringify(v));
  }

  update(patch: SettingsPatch, allowServer = true): Settings {
    const { prefs, server } = splitPatch(patch);
    if (Object.keys(prefs).length) this.updatePrefs(currentUserId(), prefs);
    if (allowServer && Object.keys(server).length) this.updateServer(server);
    return this.get();
  }

  updateServer(patch: SettingsPatch): Settings {
    const current = this.server();
    const merged = Settings.parse({ ...current, ...patch, advanced: { ...current.advanced, ...(patch.advanced ?? {}) }, yue2: { ...current.yue2, ...(patch.yue2 ?? {}) }, flash: { ...current.flash, ...(patch.flash ?? {}) }, stems: { ...current.stems, ...(patch.stems ?? {}) }, voiceTraining: { ...current.voiceTraining, ...(patch.voiceTraining ?? {}) } });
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
