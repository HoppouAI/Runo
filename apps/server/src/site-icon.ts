import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SettingsPatch } from "@opensuno/shared";
import { config } from "./config";
import type { SettingsRepo } from "./db/repos/settings";

const types = { png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml" } as const;
type Ext = keyof typeof types;

export const siteIconMaxBytes = 1024 * 1024;

const fileFor = (ext: Ext) => resolve(config.dataDir, `site-icon.${ext}`);
const extOf = (token: string) => (token.split("-")[0] ?? "") as Ext;

function sniff(bytes: Buffer): Ext | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  const head = bytes.subarray(0, 2048).toString("utf8").replace(/^﻿/, "").trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(head)) return "svg";
  return null;
}

export function siteIconFile(token: string) {
  const ext = extOf(token);
  if (!token || !(ext in types)) return null;
  const path = fileFor(ext);
  return existsSync(path) ? { path, type: types[ext] } : null;
}

const uris = new Map<string, string>();

export function siteIconUri(token: string) {
  const file = siteIconFile(token);
  if (!file) return "";
  let uri = uris.get(token);
  if (!uri) {
    uri = `data:${file.type};base64,${readFileSync(file.path).toString("base64")}`;
    uris.clear();
    uris.set(token, uri);
  }
  return uri;
}

export function saveSiteIcon(settings: SettingsRepo, bytes: Buffer) {
  if (bytes.length === 0) throw new Error("That file is empty");
  if (bytes.length > siteIconMaxBytes) throw new Error("The icon has to be under 1 MB");
  const ext = sniff(bytes);
  if (!ext) throw new Error("Use a PNG, JPG or SVG image");
  for (const other of Object.keys(types) as Ext[]) rmSync(fileFor(other), { force: true });
  writeFileSync(fileFor(ext), bytes);
  const token = `${ext}-${createHash("sha1").update(bytes).digest("hex").slice(0, 12)}`;
  settings.updateServer({ siteIcon: token } as SettingsPatch);
  return token;
}

export function clearSiteIcon(settings: SettingsRepo) {
  for (const ext of Object.keys(types) as Ext[]) rmSync(fileFor(ext), { force: true });
  settings.updateServer({ siteIcon: "" } as SettingsPatch);
}
