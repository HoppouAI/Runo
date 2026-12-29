import { statSync } from "node:fs";
import { studioAssetIds, studioFileFormat, studioFileName, studioFileVersion, studioFontIds, type StudioFile, type StudioFileAsset, type StudioFileCheck, type StudioProject } from "@runo/shared";
import type { AppContext } from "../context";
import { nowIso } from "../db/database";
import { assetPath } from "../engine/studio-split";
import { maxZipBytes, zipBytes, type ZipPart } from "./zip-stream";

export type ProjectFile = StudioFileCheck & { parts: ZipPart[]; tooBig: boolean; waiting: boolean };

export function projectFile(ctx: AppContext, project: StudioProject): ProjectFile {
  const fonts = new Set(studioFontIds(project.doc));
  const making = new Set(project.doc.splits.flatMap((s) => s.assets));
  const assets: StudioFileAsset[] = [];
  const files: ZipPart[] = [];
  const missing: string[] = [];
  let waiting = false;
  for (const id of studioAssetIds(project.doc)) {
    const asset = ctx.studio.asset(id);
    const path = asset ? assetPath(asset) : "";
    const size = path ? statSync(path, { throwIfNoEntry: false })?.size : undefined;
    if (!asset || size === undefined) {
      if (making.has(id)) waiting = true;
      else missing.push(asset?.name || clipName(project, id));
      continue;
    }
    const soundfont = fonts.has(id);
    const file = `${soundfont ? "soundfonts" : "audio"}/${id}${asset.ext}`;
    assets.push({ id, kind: soundfont ? "soundfont" : "audio", name: asset.name.slice(0, 200), file, bytes: size });
    files.push({ name: file, path, size });
  }
  const data = Buffer.from(JSON.stringify({ format: studioFileFormat, version: studioFileVersion, title: project.title, savedAt: nowIso(), doc: { ...project.doc, splits: [] }, assets } satisfies StudioFile));
  const parts: ZipPart[] = [{ name: "project.json", data, size: data.length }, ...files];
  const bytes = zipBytes(parts);
  return { name: studioFileName(project.title), bytes, missing: [...new Set(missing)], parts, waiting, tooBig: bytes > maxZipBytes };
}

function clipName({ doc }: StudioProject, id: string) {
  for (const track of doc.tracks) {
    const region = track.regions.find((r) => r.assetId === id || r.takes.some((t) => t.assetId === id));
    if (region || track.pads.some((p) => p.assetId === id) || track.instrument.includes(id)) return region?.name || track.name;
  }
  return "A clip";
}
