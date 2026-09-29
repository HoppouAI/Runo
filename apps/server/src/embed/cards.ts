import { artUri, h, img, shadowUri, size, type El } from "./render";

const ink = "#101012";
const paper = "#f7f4ef";
const pink = "#fd429c";

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const playIcon = (color: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z" fill="${color}"/></svg>`);
const arrowIcon = (color: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
const logo = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${ink}"/><path d="M9 22V10l14 6z" fill="${pink}"/></svg>`);

export type Brand = { name: string; custom: boolean };

function brandRow(brand: Brand) {
  const mark = brand.custom
    ? h("div", { width: 34, height: 34, borderRadius: 9, background: "#26262a", alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 700 }, (brand.name.match(/[a-z0-9]/i)?.[0] ?? "?").toUpperCase())
    : img(logo, { width: 34, height: 34, borderRadius: 9, border: "1px solid rgba(247,244,239,0.18)" });
  return h("div", { alignItems: "center" }, mark, h("div", { marginLeft: 12, fontSize: 24, fontWeight: 600, letterSpacing: 0.3, opacity: 0.8 }, brand.name));
}

function lifted(uri: string, px: number, place: Record<string, unknown>, angle: number, radius: number) {
  const s = Math.round(px / 0.7);
  const off = Math.round(s * 0.15);
  return h("div", { ...place, width: px, height: px, ...(angle ? { transform: `rotate(${angle}deg)` } : {}) }, img(shadowUri(), { position: "absolute", left: -off, top: -off, width: s, height: s }), img(uri, { width: px, height: px, borderRadius: radius }));
}

function avatar(uri: string, name: string, px: number, ring = 0) {
  const style = { width: px, height: px, borderRadius: px, border: ring ? `${ring}px solid ${paper}` : "none" };
  if (uri) return img(uri, style);
  return h("div", { ...style, background: pink, alignItems: "center", justifyContent: "center", fontSize: px * 0.45, fontWeight: 700, color: ink }, (name.match(/\p{L}|\p{N}/u)?.[0] ?? "?").toUpperCase());
}

function pill(label: string, icon: string) {
  return h("div", { alignItems: "center", flexShrink: 0, background: paper, color: ink, borderRadius: 999, padding: "14px 30px 14px 24px", fontSize: 26, fontWeight: 700 }, img(icon, { width: 26, height: 26, marginRight: 10 }), label);
}

function backdrop(seed: string, strength: number, direction: string): El[] {
  return [
    img(artUri(seed, 96), { position: "absolute", left: 0, top: -285, width: 1200, height: 1200, opacity: strength }),
    h("div", { position: "absolute", left: 0, top: 0, width: size.width, height: size.height, backgroundImage: `linear-gradient(${direction}, rgba(16,16,18,0.45) 0%, rgba(16,16,18,0.82) 48%, rgba(16,16,18,0.96) 100%)` }),
  ];
}

const titleSize = (title: string, sizes: [number, number][]) => sizes.find(([max]) => title.length <= max)?.[1] ?? sizes[sizes.length - 1]![1];

export type SongCard = { brand: Brand; title: string; by: string; avatar: string; artSeed: string; kicker: string; stats: string[]; peaks: number[]; host: string };

function waveform(peaks: number[]) {
  const count = 56;
  const bars = Array.from({ length: count }, (_, i) => {
    if (peaks.length === 0) return 0.25 + 0.2 * Math.sin(i * 0.7) ** 2;
    const from = Math.floor((i / count) * peaks.length);
    const to = Math.max(from + 1, Math.floor(((i + 1) / count) * peaks.length));
    const slice = peaks.slice(from, to);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
  const lo = Math.min(...bars);
  const span = Math.max(...bars) - lo || 1;
  const shaped = bars.map((p) => 0.15 + 0.85 * ((p - lo) / span) ** 1.6);
  return h("div", { alignItems: "center", height: 76 }, ...shaped.map((p, i) => h("div", { width: 5, height: Math.max(6, Math.round(p * 76)), borderRadius: 3, marginRight: i === count - 1 ? 0 : 4, background: i < count * 0.3 ? pink : "rgba(247,244,239,0.5)" })));
}

export function songCard(card: SongCard): El {
  const fontSize = titleSize(card.title, [[14, 92], [26, 78], [44, 62], [70, 52], [999, 44]]);
  return h(
    "div",
    { width: size.width, height: size.height, background: ink, color: paper, fontFamily: "Sans", position: "relative" },
    ...backdrop(card.artSeed, 0.6, "90deg"),
    h(
      "div",
      { position: "absolute", left: 0, top: 0, width: size.width, height: size.height, padding: 56, alignItems: "center" },
      lifted(artUri(card.artSeed, 260), 518, { position: "relative" }, 0, 28),
      h(
        "div",
        { flexDirection: "column", justifyContent: "space-between", marginLeft: 56, width: 514, height: 518 },
        h(
          "div",
          { flexDirection: "column" },
          brandRow(card.brand),
          card.kicker ? h("div", { marginTop: 34, fontSize: 24, fontWeight: 600, color: pink }, card.kicker) : null,
          h("div", { display: "block", marginTop: card.kicker ? 6 : 34, fontFamily: "Serif", fontSize, lineHeight: 1.02, lineClamp: 3 }, card.title),
          h("div", { alignItems: "center", marginTop: 22, fontSize: 26 }, avatar(card.avatar, card.by, 44), h("div", { marginLeft: 14, opacity: 0.65 }, "Shared by"), h("div", { marginLeft: 8, fontWeight: 600 }, card.by)),
        ),
        h(
          "div",
          { flexDirection: "column" },
          h("div", { marginBottom: 22 }, ...card.stats.slice(0, 4).map((s) => h("div", { marginRight: 10, padding: "7px 16px", borderRadius: 999, background: "rgba(247,244,239,0.1)", border: "1px solid rgba(247,244,239,0.14)", fontSize: 21, fontWeight: 500 }, s))),
          waveform(card.peaks),
          h("div", { alignItems: "center", marginTop: 24 }, pill("Listen", playIcon(ink)), card.host ? h("div", { marginLeft: 22, fontSize: 23, opacity: 0.6 }, card.host) : null),
        ),
      ),
    ),
  );
}

export type InviteCard = { brand: Brand; inviter: string; avatar: string; songLimit: number; code: string };

function tile(seed: string, px: number, left: number, top: number, angle: number) {
  return lifted(artUri(seed, 160), px, { position: "absolute", left, top }, angle, 26);
}

export function inviteCard(card: InviteCard): El {
  const heading = `${card.inviter} invited you to ${card.brand.name}`;
  const fontSize = titleSize(heading, [[30, 76], [44, 66], [64, 56], [999, 46]]);
  return h(
    "div",
    { width: size.width, height: size.height, background: ink, color: paper, fontFamily: "Sans", position: "relative" },
    ...backdrop(card.code, 0.5, "270deg"),
    tile(`${card.code}-3`, 250, 930, 40, 12),
    tile(`${card.code}-2`, 270, 800, 300, -6),
    tile(`${card.code}-1`, 300, 760, 70, -14),
    h(
      "div",
      { position: "absolute", left: 64, top: 56, width: 660, height: 518, flexDirection: "column", justifyContent: "space-between" },
      brandRow(card.brand),
      h(
        "div",
        { flexDirection: "column" },
        avatar(card.avatar, card.inviter, 104, 4),
        h("div", { display: "block", marginTop: 26, fontFamily: "Serif", fontSize, lineHeight: 1.04, lineClamp: 3 }, heading),
        h("div", { marginTop: 16, fontSize: 28, opacity: 0.75 }, `Pick a nickname and make up to ${card.songLimit} ${card.songLimit === 1 ? "song" : "songs"}.`),
      ),
      h("div", { alignItems: "center" }, pill("Join", arrowIcon(ink)), h("div", { marginLeft: 20, padding: "12px 22px", borderRadius: 14, background: "rgba(247,244,239,0.1)", border: "1px solid rgba(247,244,239,0.16)", fontFamily: "Mono", fontSize: 28, letterSpacing: 3 }, card.code)),
    ),
  );
}
