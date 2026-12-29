import { createHash } from "node:crypto";
import type { Context } from "hono";
import { artVersion, listSiteParts, seesEverything, tierInfo, type ModelTier } from "@runo/shared";
import type { AppContext } from "../context";
import { artColor } from "../audio/art";
import { hasSongAudio, songMp3Path } from "../audio/files";
import { readyShareVideo, shareVideo, type ShareVideoWish } from "../audio/share-video";
import { runAs } from "../auth/scope";
import { baseUrl } from "../routes/auth";
import { findShare, sharedView } from "../routes/share";
import { siteIconUri } from "../site-icon";
import { avatarUri, cached, renderPng } from "./render";
import { buttons, embed as layout, embedScript, folded, line, picture, plain, plainLines, section, text } from "./components";
import { sheetOf, sheetPage, type Sheet } from "./sheets";
import { inviteCard, songCard, square, wide, type Brand, type InviteCard, type SongCard } from "./cards";

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const version = (value: unknown) => createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 10);
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
const pretty = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

export function brandOf(ctx: AppContext): Brand & { iconToken: string } {
  const s = ctx.settings.server();
  const name = s.loginName.trim();
  return { name: name || "Runo", custom: !!name, icon: siteIconUri(s.siteIcon), iconToken: s.siteIcon };
}

export function songEmbed(ctx: AppContext, token: string) {
  const found = findShare(ctx, token);
  if (!found) return null;
  const view = sharedView(ctx, found);
  const brand = brandOf(ctx);
  const stats = ([["Length", clock(view.duration)], ["Tempo", view.bpm ? `${view.bpm} BPM` : ""], ["Key", view.keyscale], ["Vocals", view.instrumental ? "None" : ""]] as [string, string][]).filter(([, v]) => v);
  const kicker = view.origin ? `${view.origin.label} ${view.origin.title}` : "";
  const card: Omit<SongCard, "avatar"> = { brand: { name: brand.name, custom: brand.custom, icon: brand.icon }, title: view.title, by: view.owner.displayName, artSeed: view.artSeed, kicker, stats };
  return { found, view, brand, stats, card, avatarUrl: view.owner.avatarUrl, color: artColor(view.artSeed), version: version([{ ...card, brand: { ...card.brand, icon: brand.iconToken } }, view.owner.avatarUrl, artVersion]) };
}

export function songImage(embed: NonNullable<ReturnType<typeof songEmbed>>) {
  return cached(`song:${embed.found.share.token}:${embed.version}`, async () => {
    const avatar = await avatarUri(embed.avatarUrl);
    return renderPng(() => songCard({ ...embed.card, avatar }), wide);
  });
}

type SongEmbed = NonNullable<ReturnType<typeof songEmbed>>;

const sheetPages = { style: 2, lyrics: 7 };
type SheetKind = keyof typeof sheetPages;
const sheetText = ({ view }: SongEmbed, kind: SheetKind) => (kind === "style" ? view.caption : view.instrumental ? "" : view.lyrics);
const sheetVersion = (embed: SongEmbed, kind: SheetKind) => version(["sheet1", sheetText(embed, kind)]);
const sheetKey = (embed: SongEmbed, kind: SheetKind) => `${kind}:${embed.found.share.token}:${sheetVersion(embed, kind)}`;

const songSheet = (embed: SongEmbed, kind: SheetKind, waitMs: number) => sheetOf(sheetKey(embed, kind), sheetText(embed, kind), sheetPages[kind], waitMs);

export function songSheetImage(embed: SongEmbed, name: string) {
  const [, kind, page] = /^(style|lyrics)-(\d)$/.exec(name) ?? [];
  return kind ? sheetPage(sheetKey(embed, kind as SheetKind), sheetText(embed, kind as SheetKind), sheetPages[kind as SheetKind], Number(page)) : null;
}

export function songVideo(embed: SongEmbed): ShareVideoWish | null {
  const { song, owner } = embed.found;
  const audio = runAs(owner, () => (hasSongAudio(song.id) ? songMp3Path(song.id) : ""));
  return audio && song.duration > 0 ? { songId: song.id, version: embed.version, audio, seconds: song.duration, picture: () => songImage(embed) } : null;
}

async function playable(embed: SongEmbed, waitMs: number) {
  const wish = songVideo(embed);
  if (!wish) return false;
  if (readyShareVideo(wish)) return true;
  const made = shareVideo(wish).then(() => true, (err: Error) => (console.error("share video", err.message), false));
  return waitMs > 0 ? Promise.race([made, new Promise<boolean>((done) => setTimeout(() => done(false), waitMs))]) : false;
}

export function inviteEmbed(ctx: AppContext, code: string) {
  const invite = ctx.auth.usableInvite(code);
  if (typeof invite === "string") return { invite: null, reason: invite };
  const avatarUrl = ctx.auth.user(invite.createdBy)?.avatarUrl ?? "";
  const card: Omit<InviteCard, "avatar"> & { songLimit: number } = { inviter: invite.creatorName, songLimit: invite.songLimit, code: pretty(invite.code) };
  return { invite, reason: "", card, avatarUrl, version: version([card, avatarUrl]) };
}

export function inviteImage(embed: ReturnType<typeof inviteEmbed>) {
  const { card, avatarUrl, invite } = embed;
  if (!card || !invite) return null;
  return cached(`invite:${invite.code}:${embed.version}`, async () => {
    const avatar = await avatarUri(avatarUrl);
    return renderPng(() => inviteCard({ ...card, avatar }), square);
  });
}

type Meta = { title: string; description: string; url: string; color: string; image?: { url: string; alt: string; size: { width: number; height: number } }; extra?: [string, string][]; script?: string; pageTitle?: string; oembed?: string };

export function inject(html: string, m: Meta) {
  const prop = (k: string, v: string) => `<meta property="${k}" content="${escapeHtml(v)}" />`;
  const name = (k: string, v: string) => `<meta name="${k}" content="${escapeHtml(v)}" />`;
  const tags = [
    prop("og:title", m.title),
    prop("og:description", m.description),
    prop("og:url", m.url),
    name("description", m.description),
    name("theme-color", m.color),
    name("twitter:title", m.title),
    name("twitter:description", m.description),
    ...(m.image
      ? [prop("og:image", m.image.url), prop("og:image:type", "image/png"), prop("og:image:width", String(m.image.size.width)), prop("og:image:height", String(m.image.size.height)), prop("og:image:alt", m.image.alt), name("twitter:card", "summary_large_image"), name("twitter:image", m.image.url)]
      : [name("twitter:card", "summary")]),
    ...(m.extra ?? []).map(([k, v]) => prop(k, v)),
    m.oembed ? `<link rel="alternate" type="application/json+oembed" href="${escapeHtml(m.oembed)}" />` : "",
    m.script ?? "",
  ].join("");
  const titled = m.pageTitle ? html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(m.pageTitle ?? "")}</title>`) : html;
  return titled.replace(/<meta name="theme-color"[^>]*>/g, "").replace("</head>", () => `${tags}</head>`);
}

const oembedUrl = (base: string, page: string) => `${base}/embed/oembed?url=${encodeURIComponent(page)}`;

const countOf = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

type Sheets = Record<SheetKind, Sheet | null>;

function songScript(embed: SongEmbed, sheets: Sheets, base: string, url: string, media: string, alt: string) {
  const { view, stats } = embed;
  const pictures = (kind: SheetKind, label: string) =>
    Array.from({ length: sheets[kind]?.pages ?? 0 }, (_, i) => picture(`${base}/embed/song/${encodeURIComponent(view.token)}/${kind}-${i + 1}.png?v=${sheetVersion(embed, kind)}`, i ? `${label} ${i + 1}` : label));
  const style = pictures("style", "Style");
  const lyrics = pictures("lyrics", "Lyrics");
  const file = `${base}/media/share/${encodeURIComponent(view.token)}.mp3?download`;
  const model = tierInfo[view.modelTier as ModelTier]?.label ?? "";
  const from = view.origin ? `${view.origin.label} ${plain(view.origin.title, 80)}\n` : "";
  const facts = [...stats.filter(([label]) => label !== "Vocals").map(([label, v]) => (label === "Key" ? plain(v, 40) : v)), view.instrumental ? "Instrumental" : "", model, view.playCount ? countOf(view.playCount, "play") : ""].filter(Boolean);
  const made = Math.floor(Date.parse(view.createdAt) / 1000);
  const when = made > 0 ? `\n-# Made <t:${made}:D>` : "";
  return embedScript((room) =>
    layout([
      picture(media, alt.slice(0, 200)),
      text(`## [${plain(view.title, 80)}](${url})\n${from}Shared by **${plain(view.owner.displayName, 40)}**\n${facts.join(" · ")}${when}`),
      ...(room && view.caption.trim() ? (style.length ? [text("**Style**"), ...style] : [text(`**Style**\n${plain(view.caption, 300 * room)}`)]) : []),
      room && view.lyrics.trim() && !view.instrumental ? folded("Lyrics", ...(lyrics.length && room > 0.5 ? lyrics : [text(plainLines(view.lyrics, 900 * room))])) : null,
      line(),
      view.allowDownload ? buttons(["Listen", url], ["Download MP3", file]) : buttons(["Listen", url]),
    ]),
  );
}

const crawler = /discordbot/i;
const videoWaitMs = 5000;
const sheetWaitMs = 4000;

export async function withShareMeta(ctx: AppContext, c: Context, html: string) {
  const token = c.req.param("token") ?? "";
  const base = baseUrl(ctx, c);
  const embed = songEmbed(ctx, token);
  if (!embed) return html;
  songImage(embed).catch(() => undefined);
  const patient = crawler.test(c.req.header("user-agent") ?? "");
  const wait = patient ? sheetWaitMs : 0;
  const [plays, style, lyrics] = await Promise.all([playable(embed, patient ? videoWaitMs : 0), songSheet(embed, "style", wait), songSheet(embed, "lyrics", wait)]);
  const { view, brand } = embed;
  const url = `${base}/s/${encodeURIComponent(token)}`;
  const origin = view.origin ? `${view.origin.label} ${view.origin.title}` : "";
  const description = [origin, ...embed.stats.map(([, v]) => v)].filter(Boolean).join(" · ");
  const image = `${base}/embed/song/${encodeURIComponent(token)}.png?v=${embed.version}`;
  const video = `${base}/embed/song/${encodeURIComponent(token)}.mp4?v=${embed.version}`;
  const alt = `${view.title}, shared by ${view.owner.displayName}`;
  return inject(html, {
    pageTitle: `${view.title} | ${brand.name}`,
    oembed: oembedUrl(base, url),
    script: songScript(embed, { style, lyrics }, base, url, plays ? video : image, alt),
    title: view.title,
    description,
    url,
    color: embed.color,
    image: { url: image, alt, size: wide },
    extra: [["og:type", plays ? "video.other" : "music.song"], ["og:site_name", brand.name], ["music:duration", String(Math.round(view.duration))], ["og:audio", `${base}/media/share/${encodeURIComponent(token)}.mp3`], ["og:audio:type", "audio/mpeg"], ...(plays ? ([["og:video", video], ["og:video:type", "video/mp4"], ["og:video:width", String(wide.width)], ["og:video:height", String(wide.height)]] as [string, string][]) : [])],
  });
}

export function prepareShareVideo(ctx: AppContext, token: string) {
  const embed = songEmbed(ctx, token);
  if (!embed) return;
  void playable(embed, 0).catch(() => undefined);
  for (const kind of ["style", "lyrics"] as const) void songSheet(embed, kind, 0);
}

export function withInviteMeta(ctx: AppContext, c: Context, html: string) {
  const code = c.req.param("code") ?? "";
  const embed = inviteEmbed(ctx, code);
  const base = baseUrl(ctx, c);
  const brand = brandOf(ctx);
  const url = `${base}/invite/${encodeURIComponent(embed.card?.code ?? code)}`;
  const extra: [string, string][] = [["og:type", "website"], ["og:site_name", brand.name]];
  if (!embed.card) {
    const title = "This invite doesn't work anymore";
    return inject(html, { pageTitle: `Invite | ${brand.name}`, oembed: oembedUrl(base, url), title, description: embed.reason, url, color: "#26262a", extra, script: embedScript(() => layout([text(`## ${title}\n${plain(embed.reason, 200)}`)])) });
  }
  const { card } = embed;
  inviteImage(embed)?.catch(() => undefined);
  const songs = countOf(card.songLimit, "song");
  const image = `${base}/embed/invite/${embed.invite.code}.png?v=${embed.version}`;
  const alt = `${card.inviter} invited you to ${brand.name}`;
  const { parts } = embed.invite;
  const join = ctx.auth.discordReady() ? "Join with Discord or with just a nickname." : "Pick a nickname to join, no account needed.";
  const script = embedScript(() =>
    layout([
      section(`## [You're invited to ${plain(brand.name, 60)}](${url})\n**${plain(card.inviter, 40)}** sent you an invite.`, image, alt.slice(0, 200)),
      text(`**What you get**\n- Up to ${songs} of your own\n- ${seesEverything(parts) ? "Every part of the site" : listSiteParts(parts)}\n-# ${join}`),
      buttons(["Accept invite", url]),
    ]),
  );
  return inject(html, {
    pageTitle: `You're invited | ${brand.name}`,
    oembed: oembedUrl(base, url),
    script,
    title: `You're invited to ${brand.name}`,
    description: `${card.inviter} sent you an invite. Pick a nickname and make up to ${songs}${seesEverything(parts) ? "" : ` with ${listSiteParts(parts)}`}, join with Discord or with just the nickname.`,
    url,
    color: "#e9a93b",
    image: { url: image, alt, size: square },
    extra,
  });
}

export function oembed(ctx: AppContext, c: Context, page: string) {
  const base = baseUrl(ctx, c);
  const brand = brandOf(ctx);
  const common = { version: "1.0", type: "link", provider_name: brand.name, provider_url: base };
  let path = "";
  try {
    path = new URL(page).pathname;
  } catch {
    return null;
  }
  const song = /^\/s\/([^/]+)$/.exec(path);
  if (song) {
    const embed = songEmbed(ctx, decodeURIComponent(song[1]!));
    return embed ? { ...common, title: embed.view.title, author_name: `Shared by ${embed.view.owner.displayName}`, author_url: `${base}${path}` } : null;
  }
  const invite = /^\/invite\/([^/]+)$/.exec(path);
  if (invite) {
    const embed = inviteEmbed(ctx, decodeURIComponent(invite[1]!));
    return embed.card ? { ...common, title: `You're invited to ${brand.name}`, author_name: `${embed.card.inviter} sent you an invite`, author_url: `${base}${path}` } : null;
  }
  return null;
}
