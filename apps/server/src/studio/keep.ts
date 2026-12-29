import { existsSync } from "node:fs";
import { copyFile, rm } from "node:fs/promises";
import { StudioDoc, studioAssetIds, studioTrashDays, type StudioProject } from "@runo/shared";
import { currentUserId } from "../auth/scope";
import type { AppContext } from "../context";
import { newId } from "../db/database";
import { assetPath, cancelStudioSplits } from "../engine/studio-split";

const dayMs = 24 * 60 * 60 * 1000;
const sweepMs = 60 * 60 * 1000;

export function throwAway(ctx: AppContext, id: string) {
  const everyone = ctx.studio.people.everyone(id);
  if (!ctx.studio.throwAway(id)) return false;
  ctx.events.emit({ type: "studio", projectId: id, rev: 0, label: "Deleted", gone: true }, everyone);
  return true;
}

export async function purgeProject(ctx: AppContext, id: string) {
  const orphans = ctx.studio.purge(id);
  cancelStudioSplits(ctx, id);
  await Promise.all(orphans.map((a) => rm(assetPath(a), { force: true })));
}

export async function copyProject(ctx: AppContext, source: StudioProject) {
  let text = JSON.stringify(source.doc);
  for (const id of studioAssetIds(source.doc)) {
    const asset = ctx.studio.asset(id);
    if (!asset || asset.userId === currentUserId() || !existsSync(assetPath(asset))) continue;
    const copy = { id: newId(), ext: asset.ext };
    await copyFile(assetPath(asset), assetPath(copy));
    ctx.studio.addAsset({ ...copy, name: asset.name, bytes: asset.bytes });
    text = text.replaceAll(id, copy.id);
  }
  return ctx.studio.create(`${source.title.slice(0, 110)} copy`, StudioDoc.parse(JSON.parse(text)), source.folderId);
}

export function startStudioSweep(ctx: AppContext) {
  const sweep = async () => {
    for (const id of ctx.studio.thrownBefore(new Date(Date.now() - studioTrashDays * dayMs).toISOString())) await purgeProject(ctx, id);
  };
  const run = () => void sweep().catch((err: unknown) => console.error("studio trash sweep failed", err));
  run();
  setInterval(run, sweepMs).unref();
}
