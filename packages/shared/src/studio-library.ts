import { z } from "zod";
import { StudioColor, studioColors } from "./studio";

export const studioTrashDays = 30;
export const maxStudioMembers = 20;
export const maxStudioFolders = 500;

const id = z.string().max(64);
const name = z.string().trim().min(1).max(80);

export const StudioFolderKind = z.enum(["folder", "group"]);
export type StudioFolderKind = z.infer<typeof StudioFolderKind>;

export const StudioFolderCreate = z.object({ name, kind: StudioFolderKind.default("folder"), parentId: id.default(""), color: StudioColor.default(studioColors[0]) });
export type StudioFolderCreate = z.input<typeof StudioFolderCreate>;
export const StudioFolderPatch = z.object({ name: name.optional(), parentId: id.optional(), color: StudioColor.optional() });
export type StudioFolderPatch = z.infer<typeof StudioFolderPatch>;
export type StudioFolder = { id: string; name: string; kind: StudioFolderKind; parentId: string; color: string; createdAt: string };

export const StudioOwner = z.object({ userId: z.string().min(1).max(64) });
export const StudioPlace = z.object({ folderId: id });

const projectIds = z.array(z.string().min(1).max(64)).min(1).max(2000);
export const StudioBulk = z.discriminatedUnion("action", [z.object({ action: z.literal("move"), ids: projectIds, folderId: id }), z.object({ action: z.literal("trash"), ids: projectIds })]);
export type StudioBulk = z.infer<typeof StudioBulk>;
export type StudioBulkDone = { done: number; kept: number };

export const StudioPerson = z.object({ id: z.string(), name: z.string(), avatarUrl: z.string() });
export type StudioPerson = z.infer<typeof StudioPerson>;

export const StudioRights = z.object({ edit: z.boolean().default(true), export: z.boolean().default(true), copy: z.boolean().default(true), invite: z.boolean().default(false) });
export type StudioRights = z.infer<typeof StudioRights>;
export type StudioRight = keyof StudioRights;
export const allStudioRights: StudioRights = { edit: true, export: true, copy: true, invite: true };
export const noStudioRights: StudioRights = { edit: false, export: false, copy: false, invite: false };
export const studioRefusals: Record<StudioRight, string> = {
  edit: "You can listen to this project, but not change it",
  export: "The owner of this project turned off exporting for you",
  copy: "The owner of this project turned off copies for you",
  invite: "Only the owner of this project can invite people",
};

export type StudioMember = StudioPerson & { rights: StudioRights };
export type StudioSharing = { owner: StudioPerson; members: StudioMember[]; mine: boolean; next: StudioPerson | null; rights: StudioRights; token: string; linkRights: StudioRights };
export type StudioInvite = { title: string; owner: StudioPerson; projectId: string; rights: StudioRights };

export const StudioSpot = z.object({ clientId: z.string().min(1).max(64), trackId: id.default(""), beat: z.number().min(0).max(100_000).default(0), playing: z.boolean().default(false), sync: z.boolean().default(false), gone: z.boolean().default(false) });
export type StudioSpot = z.input<typeof StudioSpot>;
export const StudioHere = StudioPerson.extend({ clientId: z.string(), trackId: z.string(), beat: z.number(), playing: z.boolean(), sync: z.boolean() });
export type StudioHere = z.infer<typeof StudioHere>;

export const StudioPlay = z.object({ clientId: z.string().min(1).max(64), stamp: z.number().min(0), playing: z.boolean(), beat: z.number().min(0).max(100_000), at: z.number().min(0) });
export type StudioPlay = z.infer<typeof StudioPlay>;

export const StudioViewValue = z.union([z.boolean(), z.object({ on: z.boolean(), start: z.number().min(0).max(100_000), end: z.number().min(0).max(100_000) })]);
export type StudioViewValue = z.infer<typeof StudioViewValue>;
export const StudioView = z.object({ clientId: z.string().min(1).max(64), since: z.number().min(0), whole: z.boolean(), values: z.record(z.string().max(100), StudioViewValue).refine((all) => Object.keys(all).length <= 5000, "Too many tracks at once") });
export type StudioView = z.infer<typeof StudioView>;

export const StudioMouse = z.object({ spot: z.string().min(1).max(160), x: z.number().min(-1).max(100_000), y: z.number().min(-1).max(2) });
export type StudioMouse = z.infer<typeof StudioMouse>;
const pitch = z.number().int().min(0).max(127);
const liveBeat = z.number().min(0).max(100_000);
export const maxLiveNotes = 400;
export const StudioLiveNote = z.object({ pitch, start: liveBeat, length: liveBeat });
export type StudioLiveNote = z.infer<typeof StudioLiveNote>;
export const StudioLiveKeys = z.object({ trackId: id.min(1), pitches: z.array(pitch).max(128) });
export type StudioLiveKeys = z.infer<typeof StudioLiveKeys>;
export const StudioTakePart = z.object({
  id: id.min(1),
  trackId: id.min(1),
  start: z.number().min(0).max(100_000),
  step: z.number().min(0.005).max(1),
  from: z.number().int().min(0).max(100_000),
  peaks: z.array(z.number().int().min(0).max(100)).max(400),
  beats: liveBeat.optional(),
  notes: z.array(StudioLiveNote).max(maxLiveNotes).optional(),
  done: z.boolean(),
});
export type StudioTakePart = z.infer<typeof StudioTakePart>;
export const writingContext = 32;
const spot = z.number().int().min(0).max(1_000_000);
export const StudioWriting = z.object({ start: spot, end: spot, before: z.string().max(writingContext), from: z.string().max(writingContext), typing: z.boolean() });
export type StudioWriting = z.infer<typeof StudioWriting>;
export const StudioLive = z.object({ clientId: z.string().min(1).max(64), mouse: StudioMouse.nullable().optional(), take: StudioTakePart.optional(), keys: StudioLiveKeys.optional(), writing: StudioWriting.nullable().optional() });
export type StudioLive = z.infer<typeof StudioLive>;

export const trashDaysLeft = (deletedAt: string, now = Date.now()) => Math.max(0, Math.ceil(studioTrashDays - (now - Date.parse(deletedAt)) / 86_400_000));
