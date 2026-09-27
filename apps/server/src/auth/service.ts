import type { AuthState, Settings, User, UserRole } from "@opensuno/shared";
import type { Db } from "../db/database";
import { UsersRepo, type DiscordProfile } from "../db/repos/users";
import type { SettingsRepo } from "../db/repos/settings";
import { SessionStore } from "./sessions";
import { localUserId } from "./scope";

const touchEveryMs = 5 * 60 * 1000;

export class AuthService {
  readonly users: UsersRepo;
  readonly sessions: SessionStore;
  private cache = new Map<string, User>();
  private touched = new Map<string, number>();

  constructor(db: Db, private settings: SettingsRepo) {
    this.users = new UsersRepo(db);
    this.sessions = new SessionStore(db);
  }

  forcedLocal() {
    return process.env.OPENSUNO_AUTH === "off";
  }

  discordReady(s: Settings = this.settings.server()) {
    return !!s.discordClientId.trim() && !!s.discordClientSecret.trim();
  }

  mode(remote = false): "local" | "discord" {
    if (remote) return "discord";
    const s = this.settings.server();
    return s.loginRequired && this.discordReady(s) && !this.forcedLocal() ? "discord" : "local";
  }

  state(user: User | null, remote = false, actor: User | null = null): AuthState {
    return { mode: this.mode(remote), user, actor, discordReady: this.discordReady(), forcedLocal: this.forcedLocal(), loginName: this.settings.server().loginName.trim() };
  }

  user(id: string): User | null {
    const hit = this.cache.get(id);
    if (hit) return hit;
    const user = this.users.get(id);
    if (user) this.cache.set(id, user);
    return user;
  }

  localUser() {
    return this.user(localUserId) as User;
  }

  fromToken(token: string | undefined): User | null {
    const id = this.sessions.resolve(token);
    const user = id ? this.user(id) : null;
    if (!user) return null;
    const now = Date.now();
    if (now - (this.touched.get(user.id) ?? 0) > touchEveryMs) {
      this.touched.set(user.id, now);
      this.users.touch(user.id);
    }
    return user;
  }

  signIn(profile: DiscordProfile, remote: boolean): User {
    const existing = this.users.byDiscord(profile.id);
    let user: User;
    if (existing) user = this.users.linkDiscord(existing.id, profile);
    else if (!remote && !this.users.get(localUserId)?.discordLinked) user = this.users.linkDiscord(localUserId, profile);
    else user = this.users.create(profile, this.settings.server().approveNewUsers ? "pending" : "user");
    this.cache.delete(user.id);
    return user;
  }

  setRole(id: string, role: UserRole) {
    const user = this.users.setRole(id, role);
    this.cache.delete(id);
    if (role === "banned") this.sessions.revokeUser(id);
    return user;
  }
}
