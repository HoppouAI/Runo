import { User, type UserRole } from "@opensuno/shared";
import { newId, nowIso, str, type Db, type Row } from "../database";

export type DiscordProfile = { id: string; username: string; globalName: string; avatar: string };

function avatarUrl(row: Row) {
  const discordId = str(row.discord_id);
  const avatar = str(row.avatar);
  if (!discordId) return "";
  if (avatar) return `https://cdn.discordapp.com/avatars/${discordId}/${avatar}.${avatar.startsWith("a_") ? "gif" : "png"}?size=128`;
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(discordId) >> 22n) % 6n)}.png`;
}

function toUser(row: Row): User {
  return User.parse({
    id: str(row.id),
    username: str(row.username),
    displayName: str(row.display_name) || str(row.username),
    avatarUrl: avatarUrl(row),
    role: str(row.role),
    discordLinked: !!str(row.discord_id),
    createdAt: str(row.created_at),
    lastSeenAt: row.last_seen_at == null ? null : str(row.last_seen_at),
  });
}

export class UsersRepo {
  constructor(private db: Db) {}

  get(id: string): User | null {
    const row = this.db.prepare("SELECT * FROM users WHERE id = $id").get({ id }) as Row | undefined;
    return row ? toUser(row) : null;
  }

  byDiscord(discordId: string): User | null {
    const row = this.db.prepare("SELECT * FROM users WHERE discord_id = $discordId").get({ discordId }) as Row | undefined;
    return row ? toUser(row) : null;
  }

  list(): User[] {
    return (this.db.prepare("SELECT * FROM users ORDER BY created_at ASC").all() as Row[]).map(toUser);
  }

  create(profile: DiscordProfile, role: UserRole): User {
    const id = newId();
    this.db
      .prepare("INSERT INTO users (id, discord_id, username, display_name, avatar, role, created_at) VALUES ($id, $discordId, $username, $displayName, $avatar, $role, $now)")
      .run({ id, discordId: profile.id, username: profile.username, displayName: profile.globalName, avatar: profile.avatar, role, now: nowIso() });
    return this.get(id) as User;
  }

  linkDiscord(id: string, profile: DiscordProfile) {
    this.db
      .prepare("UPDATE users SET discord_id = $discordId, username = $username, display_name = $displayName, avatar = $avatar WHERE id = $id")
      .run({ id, discordId: profile.id, username: profile.username, displayName: profile.globalName, avatar: profile.avatar });
    return this.get(id) as User;
  }

  setRole(id: string, role: UserRole) {
    this.db.prepare("UPDATE users SET role = $role WHERE id = $id").run({ id, role });
    return this.get(id);
  }

  touch(id: string) {
    this.db.prepare("UPDATE users SET last_seen_at = $now WHERE id = $id").run({ id, now: nowIso() });
  }

  prefs(id: string): Record<string, unknown> {
    const row = this.db.prepare("SELECT prefs_json FROM users WHERE id = $id").get({ id }) as Row | undefined;
    try {
      return row ? (JSON.parse(str(row.prefs_json)) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  setPrefs(id: string, prefs: Record<string, unknown>) {
    this.db.prepare("UPDATE users SET prefs_json = $prefs WHERE id = $id").run({ id, prefs: JSON.stringify(prefs) });
  }
}
