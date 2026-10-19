import { z } from "zod";
import { Song } from "./song";
import { yue2AbcMax } from "./yue2";

export const ScoreIssue = z.object({ line: z.number().int(), message: z.string() });
export type ScoreIssue = z.infer<typeof ScoreIssue>;

export const ScoreProposal = z.object({
  notes: z.string().default(""),
  abc: z.string().default(""),
  style: z.string().default(""),
  lyrics: z.string().default(""),
  title: z.string().default(""),
  changed: z.object({ score: z.boolean().default(false), style: z.boolean().default(false), lyrics: z.boolean().default(false) }).prefault({}),
  issues: z.array(ScoreIssue).default([]),
});
export type ScoreProposal = z.infer<typeof ScoreProposal>;

export const ScoreRevision = z.object({
  id: z.string(),
  rootId: z.string(),
  baseId: z.string(),
  feedback: z.string(),
  proposal: ScoreProposal,
  songId: z.string().nullable(),
  model: z.string().default(""),
  createdAt: z.string(),
});
export type ScoreRevision = z.infer<typeof ScoreRevision>;

export const ReviseBody = z.object({
  songId: z.string().min(1).max(64),
  feedback: z.string().trim().min(1, "Say what you want changed first").max(4000),
  abc: z.string().max(yue2AbcMax).optional(),
  style: z.string().max(2000).optional(),
  lyrics: z.string().max(8000).optional(),
});
export type ReviseBody = z.infer<typeof ReviseBody>;
export type ReviseBodyInput = z.input<typeof ReviseBody>;

export const ReviseSession = z.object({
  rootId: z.string(),
  versions: z.array(z.object({ song: Song, revisionId: z.string().nullable() })),
  revisions: z.array(ScoreRevision),
  agentReady: z.boolean(),
});
export type ReviseSession = z.infer<typeof ReviseSession>;

export const reviseIdeas = [
  "Reharmonize the chorus with richer jazz chords, keep the melody",
  "Give the bridge a saxophone solo built on the verse melody",
  "Make the verse melody sit lower and calmer",
  "Turn it into an acoustic folk version",
  "Translate the lyrics to Spanish and keep the rhythm",
];
