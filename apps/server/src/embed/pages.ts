import type { Context } from "hono";
import type { AppContext } from "../context";
import { isRemote } from "../auth/middleware";
import { baseUrl } from "../routes/auth";
import { siteIconFile } from "../site-icon";
import { buttons, embed, embedScript, plain, section, text } from "./components";
import { brandOf, inject } from "./meta";

type Page = { title: string; body: string; open?: string };

const front: Page = { title: "", body: "Make songs from a few words or your own lyrics, then cover, mix and share them." };

const pages: Record<string, Page> = {
  create: front,
  library: { title: "Library", body: "Every song, playlist and upload on your account in one place.", open: "library" },
  studio: { title: "Studio", body: "Record, mix and edit songs on tracks, right in the browser.", open: "studio" },
  voice: { title: "Voice Conversion", body: "Sing a song or a vocal again with another voice.", open: "voice" },
  notes: { title: "Notes", body: "Keep lyrics, styles and ideas until a song needs them.", open: "notes" },
  guide: { title: "Guide", body: "How everything works, from the first song to covers and mixing.", open: "guide" },
};

const closed: Record<string, Page> = {
  song: { title: "A private song", body: "Only the person who made it can open this page. Ask them for a share link to hear it." },
  revise: { title: "A private song", body: "Only the person who made it can open this page. Ask them for a share link to hear it." },
  playlist: { title: "A private playlist", body: "Only the person who made it can open this page. Songs can be shared one by one with a share link." },
  studio: { title: "A Studio project", body: "You need to sign in with an account that can open it." },
};

function pageAt(path: string): Page {
  const [first = "", second = ""] = path.split("/").filter(Boolean);
  return (second && closed[first]) || pages[first] || front;
}

function iconUrl(ctx: AppContext, base: string) {
  const { custom, iconToken } = brandOf(ctx);
  const own = siteIconFile(iconToken);
  if (own) return own.type === "image/svg+xml" ? "" : `${base}/site-icon?v=${encodeURIComponent(iconToken)}`;
  return custom ? "" : `${base}/apple-touch-icon.png`;
}

export function withSiteMeta(ctx: AppContext, c: Context, html: string) {
  if (ctx.auth.mode(isRemote((n) => c.req.header(n))) === "local") return html;
  const base = baseUrl(ctx, c);
  const brand = brandOf(ctx);
  const page = pageAt(c.req.path);
  const url = page.open ? `${base}/${page.open}` : base;
  const title = page.title ? `${page.title} on ${brand.name}` : brand.name;
  const icon = iconUrl(ctx, base);
  const words = `## [${plain(title, 100)}](${url})\n${plain(page.body, 200)}`;
  return inject(html, {
    title,
    description: page.body,
    url,
    color: "#e9a93b",
    extra: [["og:type", "website"], ["og:site_name", brand.name]],
    script: embedScript(() => embed("#e9a93b", [icon ? section(words, icon, brand.name) : text(words), buttons([`Open ${[...brand.name].slice(0, 60).join("")}`, url])])),
  });
}
