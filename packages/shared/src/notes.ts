import { z } from "zod";

export const noteLimits = { title: 120, label: 80, text: 20000, blocks: 60, notes: 2000 };

export const NoteKind = z.enum(["text", "lyrics", "style"]);
export type NoteKind = z.infer<typeof NoteKind>;

export const NoteBlock = z.object({
  id: z.string().min(1).max(64),
  kind: NoteKind,
  label: z.string().max(noteLimits.label).default(""),
  text: z.string().max(noteLimits.text).default(""),
});
export type NoteBlock = z.infer<typeof NoteBlock>;

export const Note = z.object({
  id: z.string(),
  title: z.string(),
  blocks: z.array(NoteBlock),
  pinned: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Note = z.infer<typeof Note>;

export const NoteSave = z.object({
  title: z.string().max(noteLimits.title).optional(),
  blocks: z.array(NoteBlock).max(noteLimits.blocks).optional(),
  pinned: z.boolean().optional(),
});
export type NoteSave = z.infer<typeof NoteSave>;

export const NewNote = z.object({
  title: z.string().max(noteLimits.title).default(""),
  blocks: z.array(NoteBlock).max(noteLimits.blocks).default([]),
});
export type NewNote = z.infer<typeof NewNote>;
