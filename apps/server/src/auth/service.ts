import { createHash, randomBytes } from "node:crypto";
import { allSiteParts, siteIconHref, type AuthState, type Invite, type InviteQuota, type Settings, type SitePart, type User, type UserRole } from "@runo/shared";
import type { Db } from "../db/database";
import { UsersRepo, type DiscordProfile } from "../db/repos/users";
import { InvitesRepo, type InviteTerms } from "../db/repos/invites";
import type { SettingsRepo } from "../db/repos/settings";
import { SessionStore } from "./sessions";
import { localUserId } from "./scope";

const touchEveryMs = 5 * 60 * 1000;

export type InviteClaim = { inviteId: string; nickname: string };

const guestKey = () => `OS-${randomBytes(15).toString("base64url").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16)}`;

const keyHash = (key: string) => createHash("sha256").update(key.trim().toUpperCase()).digest("hex");

export class AuthService {
  readonly users: UsersRepo;
  readonly sessions: SessionStore;
  readonly invites: InvitesRepo;
  private cache = new Map<string, User>();
  private touched = new Map<string, number>();

  constructor(db: Db, private settings: SettingsRepo) {
    this.users = new UsersRepo(db);
    this.sessions = new SessionStore(db);
    this.invites = new InvitesRepo(db, this.users);
  }

  forcedLocal() {
    return process.env.RUNO_AUTH === "off";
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
    return { mode: this.mode(remote), user, actor, discordReady: this.discordReady(), forcedLocal: this.forcedLocal(), loginName: this.settings.server().loginName.trim(), siteIcon: siteIconHref(this.settings.server().siteIcon), quota: user ? this.quota(user) : null, parts: user ? this.parts(user) : allSiteParts() };
  }

  quota(user: User): InviteQuota | null {
    if (!user.inviteId || user.role === "staff") return null;
    const terms = this.invites.terms(user.inviteId);
    if (!terms) return null;
    return { songLimit: terms.songLimit, songsUsed: this.users.songsUsed(user.id), inviterName: this.inviterOf(terms) };
  }

  private inviterOf(terms: InviteTerms) {
    return (!terms.deleted && this.user(terms.createdBy)?.displayName) || "staff";
  }

  parts(user: User): SitePart[] {
    if (!user.inviteId || user.role === "staff") return allSiteParts();
    return this.invites.terms(user.inviteId)?.parts ?? allSiteParts();
  }

  missingPart(user: User, anyOf: readonly SitePart[]) {
    if (!user.inviteId || user.role === "staff") return null;
    const terms = this.invites.terms(user.inviteId);
    if (!terms || anyOf.some((part) => terms.parts.includes(part))) return null;
    return { part: anyOf[0] as SitePart, ask: this.inviterOf(terms) };
  }

  usableInvite(code: string): Invite | string {
    const invite = this.invites.byCode(code);
    if (!invite) return "That invite code does not exist";
    if (invite.revoked) return "That invite was turned off by whoever made it";
    const creator = this.user(invite.createdBy);
    if (!creator || creator.role === "banned" || creator.role === "pending") return "That invite does not work anymore";
    return invite;
  }

  joinAsGuest(claim: InviteClaim) {
    const key = guestKey();
    const user = this.users.createGuest(claim.nickname, claim.inviteId, keyHash(key));
    return { user, key };
  }

  guestByKey(key: string) {
    return this.users.byGuestKey(keyHash(key));
  }

  newGuestKey(id: string) {
    const key = guestKey();
    this.users.setGuestKey(id, keyHash(key));
    this.cache.delete(id);
    return key;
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

  signIn(profile: DiscordProfile, remote: boolean, claim: InviteClaim | null = null): User {
    const existing = this.users.byDiscord(profile.id);
    let user: User;
    if (existing) user = this.users.linkDiscord(existing.id, profile);
    else if (!remote && !claim && !this.users.get(localUserId)?.discordLinked) user = this.users.linkDiscord(localUserId, profile);
    else user = this.users.create(profile, this.settings.server().approveNewUsers && !claim ? "pending" : "user");
    if (claim && !user.inviteId && (!existing || user.role === "pending")) user = this.users.joinInvite(user.id, claim.inviteId, claim.nickname);
    this.cache.delete(user.id);
    return user;
  }

  setPromoted(id: string, promoted: boolean) {
    const user = this.users.setPromoted(id, promoted);
    this.cache.delete(id);
    return user;
  }

  setRole(id: string, role: UserRole) {
    const user = this.users.setRole(id, role);
    this.cache.delete(id);
    if (role === "banned") this.sessions.revokeUser(id);
    return user;
  }
}
