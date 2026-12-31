import { stat, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { maxLinkMinutes, type StudioLinkState } from "@runo/shared";
import { pullAudio } from "../audio/ffmpeg";
import { exactSeconds } from "../audio/length";
import { paths } from "../config";
import type { AppContext } from "../context";
import { newId } from "../db/database";
import { assetPath } from "../engine/studio-split";
import { moveFile } from "../uploads/chunks";
import { cleanupDownload, downloadLink, ensureYtdlp } from "../youtube/ytdlp";
import { NotPublic, publicAddress, publicProxy } from "./public-proxy";

type Item = StudioLinkState & { userId: string; url: string; stop: AbortController; endedAt: number };

const maxPerUser = 10;
const maxTogether = 3;
const keepMs = 10 * 60 * 1000;
const maxMs = 20 * 60 * 1000;
const maxBytes = 500 * 1024 * 1024;

class LinkError extends Error {}

const tooLong = `That is longer than ${maxLinkMinutes} minutes, Studio can't take it`;
const reasons: [RegExp, string][] = [
  [/drm/i, "That site protects its audio, so it can't be imported"],
  [/not a bot|sign in to confirm/i, "That site asked this machine to prove it is not a robot, try again later"],
  [/private/i, "That one is private"],
  [/log.?in|sign.?in|cookies|account|members|subscri|premium|purchase/i, "That one needs an account on its site"],
  [/not available (in|from) your|geo.?restrict|your country/i, "That one is blocked in this country"],
  [/age.?restrict/i, "That one is age restricted, which needs an account"],
  [/unavailable|not available|removed|deleted|404/i, "There is nothing at that link any more"],
  [/unsupported url|no video formats|no media|no video could be found|unable to extract|no formats/i, "No audio was found at that link"],
  [/larger than max/i, "That file is over 500 MB"],
  [/403|401|forbidden/i, "That site refused to hand it over, try again in a minute"],
  [/resolve|getaddrinfo|ENOTFOUND|EAI_AGAIN|timed out|unable to connect|connection/i, "That site could not be reached"],
];

function explain(err: unknown) {
  if (err instanceof LinkError || err instanceof NotPublic) return err.message;
  const text = err instanceof Error ? err.message : String(err);
  return reasons.find(([words]) => words.test(text))?.[1] ?? "That link could not be imported";
}

let shared: StudioLinks | null = null;
export const studioLinks = (ctx: AppContext) => (shared ??= new StudioLinks(ctx));

class StudioLinks {
  private items = new Map<string, Item>();
  private going = 0;
  private line: (() => void)[] = [];

  constructor(private ctx: AppContext) {
    setInterval(() => {
      for (const item of this.items.values()) if (item.endedAt && Date.now() - item.endedAt > keepMs) this.items.delete(item.id);
    }, 60 * 1000).unref();
  }

  busy(userId: string) {
    return [...this.items.values()].filter((m) => m.userId === userId && !m.endedAt).length >= maxPerUser;
  }

  start(userId: string, url: string) {
    const item: Item = { id: newId(), userId, url, stop: new AbortController(), endedAt: 0, stage: "waiting", progress: 0, doing: "In line", title: "", error: "", asset: null };
    this.items.set(item.id, item);
    void this.run(item);
    return this.stateOf(item);
  }

  private stateOf = ({ id, stage, progress, doing, title, error, asset }: Item): StudioLinkState => ({ id, stage, progress, doing, title, error, asset });

  state(id: string, userId: string) {
    const item = this.items.get(id);
    return item?.userId === userId ? this.stateOf(item) : null;
  }

  drop(id: string, userId: string) {
    const item = this.items.get(id);
    if (item?.userId !== userId) return;
    this.items.delete(id);
    item.stop.abort(new LinkError("Stopped"));
  }

  private async turn() {
    if (this.going >= maxTogether) await new Promise<void>((go) => this.line.push(go));
    else this.going++;
  }

  private next() {
    const go = this.line.shift();
    if (go) go();
    else this.going--;
  }

  private async run(item: Item) {
    const dir = resolve(paths.tmp, `link-${item.id}`);
    await this.turn();
    const late = setTimeout(() => item.stop.abort(new LinkError("That took too long, so it was stopped")), maxMs);
    try {
      item.stop.signal.throwIfAborted();
      Object.assign(item, { stage: "running", doing: "Looking it up" });
      await this.fetch(item, dir);
    } catch (err) {
      const stopped = item.stop.signal.aborted ? (item.stop.signal.reason as Error) : err;
      if (!(stopped instanceof LinkError)) console.error(`link import failed: ${stopped instanceof Error ? stopped.message.slice(0, 400) : stopped}`);
      Object.assign(item, { stage: "failed", error: explain(stopped) });
    } finally {
      clearTimeout(late);
      item.endedAt = Date.now();
      await cleanupDownload(dir).catch(() => undefined);
      this.next();
    }
  }

  private async fetch(item: Item, dir: string) {
    const { url, stop } = item;
    const { signal } = stop;
    await publicAddress(new URL(url).hostname);
    await ensureYtdlp((ratio) => Object.assign(item, { progress: ratio * 0.1, doing: "Getting the downloader" }));
    signal.throwIfAborted();
    const refuse = (message: string) => stop.abort(new LinkError(message));
    const file = await downloadLink({
      url,
      dir,
      signal,
      proxy: await publicProxy(),
      onInfo: ({ title, seconds, live }) => {
        item.title = title.slice(0, 200);
        item.doing = "Downloading";
        if (live) refuse("That is a live stream, only finished recordings work");
        else if (seconds > maxLinkMinutes * 60) refuse(tooLong);
      },
      onProgress: (ratio) => Object.assign(item, { doing: "Downloading", progress: Math.max(item.progress, ratio * 0.9) }),
    });
    if ((await stat(file)).size > maxBytes) throw new LinkError("That file is over 500 MB");
    Object.assign(item, { doing: "Getting it ready", progress: 0.92 });
    const id = newId();
    const ext = await pullAudio(file, (kind) => resolve(dir, `ready${kind}`)).catch(() => {
      throw new LinkError("There is no audio at that link that Runo can read");
    });
    const ready = resolve(dir, `ready${ext}`);
    const seconds = await exactSeconds(ready);
    if (seconds > maxLinkMinutes * 60 + 1) throw new LinkError(tooLong);
    if (seconds < 0.05) throw new LinkError("There is no audio at that link that Runo can read");
    signal.throwIfAborted();
    const { size } = await stat(ready);
    if (size > maxBytes) throw new LinkError("That file is over 500 MB");
    const dest = assetPath({ id, ext });
    await moveFile(ready, dest);
    const name = item.title || new URL(url).hostname;
    try {
      item.asset = { ...this.ctx.studio.addAsset({ id, ext, name, bytes: size }), seconds };
    } catch (err) {
      await rm(dest, { force: true });
      throw err;
    }
    Object.assign(item, { stage: "done", progress: 1, title: name });
  }
}
