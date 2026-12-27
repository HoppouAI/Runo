import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { str, type Db, type Row } from "../db/database";

export type Link = { user: string; does: "media" | "api" | "song" | "asset"; path: string; until: number };

const settingKey = "connector_secret";

export class ConnectorLinks {
  private secret: Buffer;

  constructor(db: Db) {
    db.prepare("INSERT INTO settings (key, value) VALUES ($key, $value) ON CONFLICT(key) DO NOTHING").run({ key: settingKey, value: randomBytes(32).toString("base64url") });
    this.secret = Buffer.from(str((db.prepare("SELECT value FROM settings WHERE key = $key").get({ key: settingKey }) as Row).value), "base64url");
  }

  private sign(body: string) {
    return createHmac("sha256", this.secret).update(body).digest("base64url");
  }

  make(link: Omit<Link, "until">, hours: number) {
    const body = Buffer.from(JSON.stringify({ ...link, until: Date.now() + hours * 3600 * 1000 })).toString("base64url");
    return `${body}.${this.sign(body)}`;
  }

  read(token: string): Link | null {
    const [body = "", sig = ""] = token.split(".");
    const [given, made] = [Buffer.from(sig), Buffer.from(this.sign(body))];
    if (!body || given.length !== made.length || !timingSafeEqual(given, made)) return null;
    const link = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Link;
    return link.until > Date.now() ? link : null;
  }
}
