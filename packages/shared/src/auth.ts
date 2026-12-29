import { z } from "zod";
import { InviteQuota } from "./invites";
import { allSiteParts, SitePart } from "./site-parts";

export const userRoles = ["staff", "user", "pending", "banned"] as const;
export const UserRole = z.enum(userRoles);
export type UserRole = z.infer<typeof UserRole>;

export const User = z.object({
  id: z.string(),
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.string(),
  role: UserRole,
  discordLinked: z.boolean(),
  nickname: z.string().default(""),
  guest: z.boolean().default(false),
  inviteId: z.string().nullable().default(null),
  promoted: z.boolean().default(false),
  createdAt: z.string(),
  lastSeenAt: z.string().nullable(),
});
export type User = z.infer<typeof User>;

export const AuthState = z.object({
  mode: z.enum(["local", "discord"]),
  user: User.nullable(),
  actor: User.nullable().default(null),
  discordReady: z.boolean(),
  forcedLocal: z.boolean(),
  loginName: z.string().default(""),
  siteIcon: z.string().default(""),
  quota: InviteQuota.nullable().default(null),
  parts: z.array(SitePart).default(allSiteParts),
});
export type AuthState = z.infer<typeof AuthState>;

export const siteIconHref = (token: string) => (token ? `/site-icon?v=${encodeURIComponent(token)}` : "");

export function letterIcon(name: string) {
  const letter = (name.match(/[a-z0-9]/i)?.[0] ?? "?").toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#26262a"/><text x="16" y="22.5" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="18" font-weight="700" fill="#f7f4ef">${letter}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const UserStats = z.object({
  user: User,
  songs: z.number(),
  covers: z.number(),
  remasters: z.number(),
  extends: z.number(),
  edits: z.number(),
  stems: z.number(),
  uploads: z.number(),
  liked: z.number(),
  failed: z.number(),
  trashed: z.number(),
  minutes: z.number(),
  playlists: z.number(),
  voices: z.number(),
  activeJobs: z.number(),
  lastSongAt: z.string().nullable(),
  storageBytes: z.number(),
});
export type UserStats = z.infer<typeof UserStats>;

export const ImpersonateRequest = z.object({ userId: z.string().min(1).max(64) });

export const UserPatch = z.object({ role: UserRole.optional(), promoted: z.boolean().optional() });
export type UserPatch = z.infer<typeof UserPatch>;
