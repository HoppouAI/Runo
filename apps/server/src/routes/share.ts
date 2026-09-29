import { existsSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { coverLabel, type SharedSong, type Song, type SongShare, type User } from "@opensuno/shared";
import type { AppContext } from "../context";
import { currentUser, runAs } from "../auth/scope";
import { hasSongAudio, songMp3Path, songVaePath } from "../audio/files";
import { readLyricSync } from "../audio/lyric-sync";
import { newId, nowIso } from "../db/database";
import { badRequest, notFound } from "./validate";

const originLabel: Partial<Record<Song["kind"], string>> = { cover: "Cover of", remaster: "Remaster of", extend: "Extended from", replace: "Edited from", edit: "Edited from", stem: "Stem of", layer: "Layered on" };

type Found = { share: SongShare & { userId: string }; owner: User; song: Song };

function findShare(ctx: AppContext, token: string): Found | null {
  const share = ctx.shares.byToken(token);
  const owner = share ? ctx.auth.user(share.userId) : null;
  if (!share || !owner || owner.role === "banned") return null;
  const song = runAs(owner, () => ctx.songs.get(share.songId));
  if (!song || song.deletedAt || song.status !== "done") return null;
  return { share, owner, song };
}

function sharedView(ctx: AppContext, { share, owner, song }: Found): SharedSong {
  let origin: SharedSong["origin"] = null;
  const cover = coverLabel(song);
  const label = cover ? `${cover} of` : originLabel[song.kind];
  if (share.showOrigin && song.parentId && label) {
    const parent = runAs(owner, () => ctx.songs.get(song.parentId as string));
    if (parent && !parent.deletedAt) origin = { label, title: parent.title, token: ctx.shares.tokenForSong(parent.id, owner.id), artSeed: parent.artSeed };
  }
  return {
    token: share.token,
    title: song.title,
    caption: share.showPrompt ? song.caption : "",
    lyrics: share.showPrompt ? song.lyrics : "",
    instrumental: song.instrumental,
    kind: song.kind,
    modelTier: song.modelTier,
    duration: song.duration,
    bpm: song.bpm,
    keyscale: song.keyscale,
    timesignature: song.timesignature,
    vocalLanguage: song.vocalLanguage,
    playCount: song.playCount,
    artSeed: song.artSeed,
    createdAt: song.createdAt,
    owner: { displayName: owner.displayName || owner.username, avatarUrl: owner.avatarUrl },
    origin,
    allowDownload: share.allowDownload,
    allowRemix: share.allowRemix && song.hasLatent,
    showPrompt: share.showPrompt,
    sync: null,
  };
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export function withShareMeta(ctx: AppContext, token: string, html: string) {
  const found = findShare(ctx, token);
  if (!found) return html;
  const { song, owner, share } = found;
  const by = owner.displayName || owner.username;
  const description = share.showPrompt && song.caption ? clip(song.caption, 200) : `A song by ${by} on OpenSuno`;
  const tags = [
    `<meta property="og:type" content="music.song" />`,
    `<meta property="og:site_name" content="OpenSuno" />`,
    `<meta property="og:title" content="${escapeHtml(`${song.title} by ${by}`)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<meta name="theme-color" content="#f7f4ef" />`,
  ].join("");
  return html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(`${song.title} | OpenSuno`)}</title>`).replace("</head>", `${tags}</head>`);
}

export function shareRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/:token", async (c) => {
    const found = findShare(ctx, c.req.param("token"));
    if (!found) return notFound("shared song");
    const sync = found.share.showPrompt && !found.song.instrumental ? await readLyricSync(found.song.id) : null;
    return c.json({ ...sharedView(ctx, found), sync });
  });

  app.post("/:token/play", (c) => {
    const found = findShare(ctx, c.req.param("token"));
    if (!found) return notFound("shared song");
    if (currentUser()?.id !== found.owner.id) runAs(found.owner, () => ctx.songs.incrementPlay(found.song.id));
    return c.json({ ok: true });
  });

  app.post("/:token/remix", async (c) => {
    const viewer = currentUser();
    if (!viewer) throw new HTTPException(401, { message: "Sign in to OpenSuno to remix this song" });
    if (viewer.role === "pending" || viewer.role === "banned") throw new HTTPException(403, { message: "Your account can't make songs yet" });
    const found = findShare(ctx, c.req.param("token"));
    if (!found) return notFound("shared song");
    const { share, owner, song } = found;
    if (!share.allowRemix) throw new HTTPException(403, { message: "The owner turned off remixing for this song" });
    if (!song.hasLatent) badRequest("This song can't be remixed");
    if (viewer.id === owner.id) return c.json({ song });
    const src = runAs(owner, () => ({ mp3: songMp3Path(song.id), vae: songVaePath(song.id), ok: hasSongAudio(song.id) }));
    if (!src.ok || !existsSync(src.vae)) badRequest("This song's audio is missing on the server");
    const copy: Song = { ...song, id: newId(), parentId: null, workspaceId: "default", voiceId: null, liked: false, disliked: false, playCount: 0, requestJson: "{}", jobId: null, createdAt: nowIso(), deletedAt: null };
    await copyFile(src.mp3, songMp3Path(copy.id));
    await copyFile(src.vae, songVaePath(copy.id));
    ctx.songs.insert(copy, null);
    ctx.events.emit({ type: "song", song: copy });
    return c.json({ song: copy }, 201);
  });

  return app;
}
