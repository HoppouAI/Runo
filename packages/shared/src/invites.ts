import { z } from "zod";

export const inviteLimits = { songs: 1000, note: 80, nickname: 32 } as const;

export const Nickname = z.string().trim().min(1, "Pick a nickname").max(inviteLimits.nickname);

export const InviteMember = z.object({
  userId: z.string(),
  nickname: z.string(),
  displayName: z.string(),
  username: z.string(),
  avatarUrl: z.string(),
  guest: z.boolean(),
  role: z.string(),
  promoted: z.boolean().default(false),
  songsUsed: z.number().int(),
  joinedAt: z.string(),
  lastSeenAt: z.string().nullable(),
});
export type InviteMember = z.infer<typeof InviteMember>;

export const Invite = z.object({
  id: z.string(),
  code: z.string(),
  createdBy: z.string(),
  creatorName: z.string(),
  note: z.string(),
  songLimit: z.number().int(),
  revoked: z.boolean(),
  createdAt: z.string(),
  members: z.array(InviteMember),
});
export type Invite = z.infer<typeof Invite>;

export const CreateInvite = z.object({
  songLimit: z.number().int().min(1).max(inviteLimits.songs),
  note: z.string().trim().max(inviteLimits.note).default(""),
});
export type CreateInvite = z.infer<typeof CreateInvite>;

export const InvitePatch = z.object({
  songLimit: z.number().int().min(1).max(inviteLimits.songs).optional(),
  note: z.string().trim().max(inviteLimits.note).optional(),
  revoked: z.boolean().optional(),
});
export type InvitePatch = z.infer<typeof InvitePatch>;

export const InvitePreview = z.object({
  code: z.string(),
  valid: z.boolean(),
  reason: z.string(),
  inviterName: z.string(),
  songLimit: z.number().int(),
  discordReady: z.boolean(),
  loginName: z.string(),
});
export type InvitePreview = z.infer<typeof InvitePreview>;

export const JoinInvite = z.object({ code: z.string().trim().min(4).max(40), nickname: Nickname });
export type JoinInvite = z.infer<typeof JoinInvite>;

export const GuestKeyLogin = z.object({ key: z.string().trim().min(8).max(100) });

export const GuestJoined = z.object({ key: z.string() });
export type GuestJoined = z.infer<typeof GuestJoined>;

export const InviteQuota = z.object({ songLimit: z.number().int(), songsUsed: z.number().int(), inviterName: z.string() });
export type InviteQuota = z.infer<typeof InviteQuota>;

export function normalizeInviteCode(code: string) {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}
