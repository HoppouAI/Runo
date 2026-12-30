import { statSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { extname } from "node:path";
import type { JobStage, Song, StudioSplitState } from "@runo/shared";
import type { AppContext } from "../context";
import { hasSongAudio, songSourcePath } from "../audio/files";
import { currentUserId, runAs } from "../auth/scope";
import { assetPath } from "../engine/studio-split";

const stages: Record<Song["status"], JobStage> = { queued: "queued", planning: "lm", generating: "synth", finishing: "post", done: "done", failed: "failed", cancelled: "cancelled" };
const copying = new Map<string, Promise<void>>();

export function shareStreams(ctx: AppContext, songIds: string[], projectId: string) {
  for (const id of songIds) ctx.events.gather(id, () => ctx.studio.people.everyone(projectId));
}

async function copyIn(ctx: AppContext, song: Song) {
  const source = songSourcePath(song.id);
  const file = { id: song.id, ext: extname(source).toLowerCase() };
  await copyFile(source, assetPath(file));
  ctx.studio.addAsset({ ...file, name: song.title, bytes: statSync(assetPath(file)).size, songId: song.id });
}

async function keep(ctx: AppContext, song: Song) {
  if (ctx.studio.assetTaken(song.id)) return;
  const running = copying.get(song.id) ?? copyIn(ctx, song).finally(() => copying.delete(song.id));
  copying.set(song.id, running);
  await running;
}

export async function studioSongState(ctx: AppContext, songId: string): Promise<StudioSplitState | null> {
  const song = ctx.songs.get(songId);
  if (!song) {
    const maker = ctx.studio.songMaker(songId);
    const owner = maker && maker.userId !== currentUserId() && ctx.studio.can(maker.projectId) ? ctx.auth.user(maker.userId) : null;
    return owner && runAs(owner, () => studioSongState(ctx, songId));
  }
  const lost = song.status === "done" && !hasSongAudio(songId) && !ctx.studio.assetTaken(songId);
  if (song.status === "done" && !lost) await keep(ctx, song);
  const { title, duration, bpm, keyscale, timesignature } = song;
  return {
    stage: lost ? "failed" : stages[song.status],
    error: lost ? "The song's audio is gone" : song.error,
    ready: ctx.studio.asset(songId) ? [songId] : [],
    stream: ctx.flash.streams.info(songId),
    ...(song.status === "done" ? { made: { title, seconds: duration, bpm, keyscale, timesignature } } : {}),
  };
}
