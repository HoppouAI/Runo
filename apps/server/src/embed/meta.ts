import { createHash } from "node:crypto";
import type { Context } from "hono";
import { artVersion } from "@runo/shared";
import type { AppContext } from "../context";
import { artColor } from "../audio/art";
import { baseUrl } from "../routes/auth";
import { findShare, sharedView } from "../routes/share";
import { siteIconUri } from "../site-icon";
import { avatarUri, cached, renderPng } from "./render";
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

type Meta = { title: string; description: string; url: string; color: string; image?: { url: string; alt: string; size: { width: number; height: number } }; extra?: [string, string][] };

function inject(html: string, pageTitle: string, oembed: string, m: Meta) {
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
    `<link rel="alternate" type="application/json+oembed" href="${escapeHtml(oembed)}" />`,
  ].join("");
  return html.replace(/<meta name="theme-color"[^>]*>/g, "").replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(pageTitle)}</title>`).replace("</head>", `${tags}</head>`);
}

const oembedUrl = (base: string, page: string) => `${base}/embed/oembed?url=${encodeURIComponent(page)}`;

export function withShareMeta(ctx: AppContext, c: Context, html: string) {
  const token = c.req.param("token") ?? "";
  const base = baseUrl(ctx, c);
  const embed = songEmbed(ctx, token);
  if (!embed) return html;
  songImage(embed).catch(() => undefined);
  const { view, brand } = embed;
  const url = `${base}/s/${encodeURIComponent(token)}`;
  const origin = view.origin ? `${view.origin.label} ${view.origin.title}` : "";
  const description = [origin, ...embed.stats.map(([, v]) => v)].filter(Boolean).join(" · ");
  return inject(html, `${view.title} | ${brand.name}`, oembedUrl(base, url), {
    title: view.title,
    description,
    url,
    color: embed.color,
    image: { url: `${base}/embed/song/${encodeURIComponent(token)}.png?v=${embed.version}`, alt: `${view.title}, shared by ${view.owner.displayName}`, size: wide },
    extra: [["og:type", "music.song"], ["og:site_name", brand.name], ["music:duration", String(Math.round(view.duration))], ["og:audio", `${base}/media/share/${encodeURIComponent(token)}.mp3`], ["og:audio:type", "audio/mpeg"]],
  });
}

export function withInviteMeta(ctx: AppContext, c: Context, html: string) {
  const code = c.req.param("code") ?? "";
  const embed = inviteEmbed(ctx, code);
  const base = baseUrl(ctx, c);
  const brand = brandOf(ctx);
  const url = `${base}/invite/${encodeURIComponent(code)}`;
  const extra: [string, string][] = [["og:type", "website"], ["og:site_name", brand.name]];
  if (!embed.card) return inject(html, `Invite | ${brand.name}`, oembedUrl(base, url), { title: "This invite doesn't work anymore", description: embed.reason, url, color: "#26262a", extra });
  const { card } = embed;
  inviteImage(embed)?.catch(() => undefined);
  return inject(html, `You're invited | ${brand.name}`, oembedUrl(base, url), {
    title: `You're invited to ${brand.name}`,
    description: `${card.inviter} sent you an invite. Pick a nickname and make up to ${card.songLimit} ${card.songLimit === 1 ? "song" : "songs"}, join with Discord or with just the nickname.`,
    url,
    color: "#e9a93b",
    image: { url: `${base}/embed/invite/${embed.invite.code}.png?v=${embed.version}`, alt: `${card.inviter} invited you to ${brand.name}`, size: square },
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
