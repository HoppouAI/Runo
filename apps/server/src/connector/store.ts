import { createHash, randomBytes } from "node:crypto";
import { ConnectorGrant, type ConnectorAccess } from "@runo/shared";
import { newId, nowIso, num, str, type Db, type Row } from "../db/database";

const accessMs = 60 * 60 * 1000;
const refreshMs = 90 * 24 * 60 * 60 * 1000;
const spentGraceMs = 60 * 1000;
const codeMs = 5 * 60 * 1000;
const touchEveryMs = 60 * 1000;
const maxApps = 2000;
const unusedAppMs = 24 * 60 * 60 * 1000;

export type ConnectorApp = { id: string; name: string; redirects: string[] };
export type Bearer = { userId: string; grantId: string; access: ConnectorAccess; expiresAt: number };
export type TokenPair = { access: string; refresh: string; expiresIn: number; scope: ConnectorAccess };
type Code = { userId: string; appId: string; redirect: string; challenge: string; access: ConnectorAccess; expiresAt: number };

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");

export class ConnectorStore {
  private codes = new Map<string, Code>();
  private touched = new Map<string, number>();

  constructor(private db: Db) {
    db.prepare("DELETE FROM connector_tokens WHERE expires_at IS NOT NULL AND expires_at < $now").run({ now: Date.now() });
  }

  addApp(name: string, redirects: string[]): ConnectorApp | null {
    this.db.prepare("DELETE FROM connector_apps WHERE created_at < $old AND id NOT IN (SELECT app_id FROM connector_grants)").run({ old: new Date(Date.now() - unusedAppMs).toISOString() });
    if (num((this.db.prepare("SELECT COUNT(*) AS n FROM connector_apps").get() as Row).n) >= maxApps) return null;
    const app = { id: `app_${randomBytes(16).toString("base64url")}`, name, redirects };
    this.db.prepare("INSERT INTO connector_apps (id, name, redirects_json, created_at) VALUES ($id, $name, $redirects, $now)").run({ id: app.id, name, redirects: JSON.stringify(redirects), now: nowIso() });
    return app;
  }

  app(id: string): ConnectorApp | null {
    const row = this.db.prepare("SELECT * FROM connector_apps WHERE id = $id").get({ id }) as Row | undefined;
    return row ? { id: str(row.id), name: str(row.name), redirects: JSON.parse(str(row.redirects_json)) as string[] } : null;
  }

  makeCode(code: Omit<Code, "expiresAt">) {
    const now = Date.now();
    for (const [key, held] of this.codes) if (held.expiresAt < now) this.codes.delete(key);
    const value = secret();
    this.codes.set(sha(value), { ...code, expiresAt: now + codeMs });
    return value;
  }

  takeCode(value: string): Code | null {
    const key = sha(value);
    const code = this.codes.get(key);
    this.codes.delete(key);
    return code && code.expiresAt > Date.now() ? code : null;
  }

  connect(userId: string, app: ConnectorApp, access: ConnectorAccess, host: string): TokenPair {
    for (const old of this.db.prepare("SELECT id FROM connector_grants WHERE user_id = $userId AND app_id = $appId").all({ userId, appId: app.id }) as Row[]) this.drop(str(old.id));
    const id = this.addGrant({ userId, kind: "app", appId: app.id, name: app.name, access, hint: host });
    return this.issue(id, access);
  }

  refresh(token: string, appId: string): TokenPair | null {
    const row = this.db.prepare("SELECT t.hash, t.grant_id, t.expires_at, t.spent_at, g.app_id, g.access FROM connector_tokens t JOIN connector_grants g ON g.id = t.grant_id WHERE t.hash = $hash AND t.kind = 'refresh'").get({ hash: sha(token) }) as Row | undefined;
    if (!row || str(row.app_id) !== appId || num(row.expires_at) < Date.now()) return null;
    if (row.spent_at != null && Date.now() - num(row.spent_at) > spentGraceMs) {
      this.drop(str(row.grant_id));
      return null;
    }
    this.db.prepare("UPDATE connector_tokens SET spent_at = COALESCE(spent_at, $now) WHERE hash = $hash").run({ now: Date.now(), hash: str(row.hash) });
    return this.issue(str(row.grant_id), str(row.access) as ConnectorAccess);
  }

  addKey(userId: string, name: string, access: ConnectorAccess) {
    const key = `runo_${secret()}`;
    const id = this.addGrant({ userId, kind: "key", appId: "", name, access, hint: `runo_...${key.slice(-4)}` });
    this.addToken(key, id, "key", null);
    return { key, grant: this.grants(userId).find((g) => g.id === id) as ConnectorGrant };
  }

  keyCount(userId: string) {
    return num((this.db.prepare("SELECT COUNT(*) AS n FROM connector_grants WHERE user_id = $userId AND kind = 'key'").get({ userId }) as Row).n);
  }

  grants(userId: string): ConnectorGrant[] {
    const rows = this.db.prepare("SELECT * FROM connector_grants WHERE user_id = $userId ORDER BY created_at DESC").all({ userId }) as Row[];
    return rows.map((r) => ConnectorGrant.parse({ id: str(r.id), kind: str(r.kind), name: str(r.name), access: str(r.access), hint: str(r.hint), createdAt: str(r.created_at), lastUsedAt: r.last_used_at == null ? null : str(r.last_used_at) }));
  }

  remove(userId: string, id: string) {
    const mine = this.db.prepare("SELECT 1 FROM connector_grants WHERE id = $id AND user_id = $userId").get({ id, userId });
    if (mine) this.drop(id);
    return !!mine;
  }

  revoke(token: string) {
    const row = this.db.prepare("SELECT grant_id FROM connector_tokens WHERE hash = $hash AND kind != 'key'").get({ hash: sha(token) }) as Row | undefined;
    if (row) this.drop(str(row.grant_id));
  }

  resolve(token: string): Bearer | null {
    if (!token || token.length > 200) return null;
    const row = this.db.prepare("SELECT t.grant_id, t.expires_at, g.user_id, g.access FROM connector_tokens t JOIN connector_grants g ON g.id = t.grant_id WHERE t.hash = $hash AND t.kind != 'refresh'").get({ hash: sha(token) }) as Row | undefined;
    const now = Date.now();
    const expiresAt = row?.expires_at == null ? now + accessMs : num(row.expires_at);
    if (!row || expiresAt <= now) return null;
    const grantId = str(row.grant_id);
    if (now - (this.touched.get(grantId) ?? 0) > touchEveryMs) {
      this.touched.set(grantId, now);
      this.db.prepare("UPDATE connector_grants SET last_used_at = $now WHERE id = $id").run({ now: nowIso(), id: grantId });
    }
    return { userId: str(row.user_id), grantId, access: str(row.access) as ConnectorAccess, expiresAt };
  }

  private issue(grantId: string, scope: ConnectorAccess): TokenPair {
    const now = Date.now();
    this.db.prepare("DELETE FROM connector_tokens WHERE grant_id = $grantId AND (expires_at < $now OR spent_at < $old)").run({ grantId, now, old: now - refreshMs });
    const pair = { access: secret(), refresh: secret() };
    this.addToken(pair.access, grantId, "access", now + accessMs);
    this.addToken(pair.refresh, grantId, "refresh", now + refreshMs);
    return { ...pair, expiresIn: accessMs / 1000, scope };
  }

  private addToken(token: string, grantId: string, kind: string, expiresAt: number | null) {
    this.db.prepare("INSERT INTO connector_tokens (hash, grant_id, kind, expires_at) VALUES ($hash, $grantId, $kind, $expiresAt)").run({ hash: sha(token), grantId, kind, expiresAt });
  }

  private addGrant(g: { userId: string; kind: string; appId: string; name: string; access: ConnectorAccess; hint: string }) {
    const id = newId();
    this.db.prepare("INSERT INTO connector_grants (id, user_id, kind, app_id, name, access, hint, created_at) VALUES ($id, $userId, $kind, $appId, $name, $access, $hint, $now)").run({ id, ...g, now: nowIso() });
    return id;
  }

  private drop(id: string) {
    this.touched.delete(id);
    this.db.prepare("DELETE FROM connector_tokens WHERE grant_id = $id").run({ id });
    this.db.prepare("DELETE FROM connector_grants WHERE id = $id").run({ id });
  }
}
