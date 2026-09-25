import { z } from "zod";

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
  createdAt: z.string(),
  lastSeenAt: z.string().nullable(),
});
export type User = z.infer<typeof User>;

export const AuthState = z.object({
  mode: z.enum(["local", "discord"]),
  user: User.nullable(),
  discordReady: z.boolean(),
  forcedLocal: z.boolean(),
});
export type AuthState = z.infer<typeof AuthState>;

export const UserPatch = z.object({ role: UserRole });
export type UserPatch = z.infer<typeof UserPatch>;
