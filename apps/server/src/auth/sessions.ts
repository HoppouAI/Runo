import { createHash, randomBytes } from "node:crypto";
import type { Db, Row } from "../db/database";
import { str } from "../db/database";

const ttlMs = 30 * 24 * 3600 * 1000;
const refreshMs = 24 * 3600 * 1000;
const cacheMs = 60 * 1000;

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

type Cached = { userId: string; expiresAt: number; checkedAt: number };

export class SessionStore {
  private cache = new Map<string, Cached>();

  constructor(private db: Db) {
    db.prepare("DELETE FROM sessions WHERE expires_at < $now").run({ now: new Date().toISOString() });
  }

  create(userId: string, userAgent: string) {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    this.db
      .prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) VALUES ($hash, $userId, $created, $expires, $ua)")
      .run({ hash: hash(token), userId, created: new Date(now).toISOString(), expires: new Date(now + ttlMs).toISOString(), ua: userAgent.slice(0, 200) });
    return { token, maxAge: ttlMs / 1000 };
  }

  resolve(token: string | undefined): string | null {
    if (!token || token.length > 100) return null;
    const key = hash(token);
    const now = Date.now();
    const hit = this.cache.get(key);
    if (hit && now - hit.checkedAt < cacheMs && hit.expiresAt > now) return hit.userId;
    const row = this.db.prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = $key").get({ key }) as Row | undefined;
    if (!row) {
      this.cache.delete(key);
      return null;
    }
    let expiresAt = Date.parse(str(row.expires_at));
    if (expiresAt <= now) {
      this.revoke(token);
      return null;
    }
    if (expiresAt - now < ttlMs - refreshMs) {
      expiresAt = now + ttlMs;
      this.db.prepare("UPDATE sessions SET expires_at = $expires WHERE token_hash = $key").run({ key, expires: new Date(expiresAt).toISOString() });
    }
    const userId = str(row.user_id);
    this.cache.set(key, { userId, expiresAt, checkedAt: now });
    return userId;
  }

  revoke(token: string) {
    const key = hash(token);
    this.cache.delete(key);
    this.db.prepare("DELETE FROM sessions WHERE token_hash = $key").run({ key });
  }

  revokeUser(userId: string) {
    for (const [key, entry] of this.cache) if (entry.userId === userId) this.cache.delete(key);
    this.db.prepare("DELETE FROM sessions WHERE user_id = $userId").run({ userId });
  }
}
