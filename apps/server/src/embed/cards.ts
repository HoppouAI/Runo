import { artUri, h, img, shadowUri, type El } from "./render";

const ink = "#121114";
const paper = "#f3efe6";
const amber = "#e9a93b";

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const logo = svgUri(`<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" rx="96" fill="#121114"/><defs><mask id="cut9" maskUnits="userSpaceOnUse" x="-5000" y="-5000" width="10000" height="10000"><rect x="-5000" y="-5000" width="10000" height="10000" fill="#fff"/><rect x="-5000" y="245.0" width="10000" height="24.75" fill="#000"/></mask></defs><rect x="0" y="249.8125" width="512" height="15.125" rx="7.5625" fill="#E9A93B"/><g fill="#F3EFE6" color="#F3EFE6" fill-rule="evenodd"><g mask="url(#cut9)"><g transform="translate(264 256) scale(2.75) skewX(-12) translate(-434 -70)"><path d="M374,18L392,0H448A46,46 0 0 1 494,46V94A46,46 0 0 1 448,140H420A46,46 0 0 1 374,94ZM404,46A16,16 0 0 1 420,30H448A16,16 0 0 1 464,46V94A16,16 0 0 1 448,110H420A16,16 0 0 1 404,94Z"/></g></g><g transform="translate(264 256) scale(2.75) skewX(-12) translate(-434 -70)"></g></g></svg>`);

export const wide = { width: 1200, height: 630 };
export const square = { width: 640, height: 640 };

export type Brand = { name: string; custom: boolean; icon: string };

function brandRow(brand: Brand) {
  const mark = brand.icon
    ? img(brand.icon, { width: 34, height: 34, borderRadius: 9, objectFit: "cover" })
    : brand.custom
    ? h("div", { width: 34, height: 34, borderRadius: 9, background: "#26262a", alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 700 }, (brand.name.match(/[a-z0-9]/i)?.[0] ?? "?").toUpperCase())
    : img(logo, { width: 34, height: 34, borderRadius: 9, border: "1px solid rgba(247,244,239,0.18)" });
  return h("div", { alignItems: "center" }, mark, h("div", { marginLeft: 12, fontSize: 24, fontWeight: 600, letterSpacing: 0.3, opacity: 0.8 }, brand.name));
}

function avatar(uri: string, name: string, px: number, ring = 0) {
  const style = { width: px, height: px, borderRadius: px, border: ring ? `${ring}px solid ${paper}` : "none" };
  if (uri) return img(uri, style);
  return h("div", { ...style, background: amber, alignItems: "center", justifyContent: "center", fontSize: px * 0.42, fontWeight: 700, color: ink }, (name.match(/\p{L}|\p{N}/u)?.[0] ?? "?").toUpperCase());
}

const titleSize = (title: string, sizes: [number, number][]) => sizes.find(([max]) => title.length <= max)?.[1] ?? sizes[sizes.length - 1]![1];

export type SongCard = { brand: Brand; title: string; by: string; avatar: string; artSeed: string; kicker: string; stats: [string, string][] };

function splitTitle(title: string) {
  const m = /^(.*?\S)\s*((?:[([][^()[\]]{1,24}[)\]]\s*)+)$/.exec(title.trim());
  if (!m) return { main: title, tags: [] as string[] };
  return { main: m[1]!, tags: [...m[2]!.matchAll(/[([]([^()[\]]+)[)\]]/g)].map((t) => t[1]!.trim()) };
}

export function songCard(card: SongCard): El {
  const { main, tags } = splitTitle(card.title);
  const fontSize = titleSize(main, [[14, 76], [26, 62], [44, 50], [70, 42], [999, 36]]);
  const art = 518;
  const s = Math.round(art / 0.7);
  const off = Math.round(s * 0.15);
  return h(
    "div",
    { ...wide, background: ink, color: paper, fontFamily: "Sans", position: "relative" },
    img(artUri(card.artSeed, 96), { position: "absolute", left: 0, top: -285, width: 1200, height: 1200, opacity: 0.6 }),
    h("div", { position: "absolute", left: 0, top: 0, ...wide, backgroundImage: "linear-gradient(90deg, rgba(16,16,18,0.45) 0%, rgba(16,16,18,0.82) 48%, rgba(16,16,18,0.96) 100%)" }),
    h(
      "div",
      { position: "absolute", left: 0, top: 0, ...wide, padding: 56, alignItems: "center" },
      h("div", { position: "relative", width: art, height: art }, img(shadowUri(), { position: "absolute", left: -off, top: -off, width: s, height: s }), h(
          "div",
          { position: "absolute", left: 0, top: 0, width: art, height: art, padding: 12, borderRadius: 34, background: "rgba(247,244,239,0.07)", border: "1.5px solid rgba(247,244,239,0.16)" },
          h("div", { position: "relative", width: art - 27, height: art - 27 }, img(artUri(card.artSeed, 260), { width: art - 27, height: art - 27, borderRadius: 24 }), h("div", { position: "absolute", left: 0, top: 0, width: art - 27, height: art - 27, borderRadius: 24, border: "1.5px solid rgba(255,255,255,0.22)" })),
        ),
      ),
      h(
        "div",
        { flexDirection: "column", justifyContent: "space-between", marginLeft: 56, width: 514, height: art },
        brandRow(card.brand),
        h(
          "div",
          { flexDirection: "column" },
          card.kicker ? h("div", { marginBottom: 8, fontSize: 24, fontWeight: 600, color: amber }, card.kicker) : null,
          h("div", { display: "block", fontFamily: "Display", fontWeight: 700, fontSize, lineHeight: 1.05, lineClamp: 3 }, main),
          tags.length ? h("div", { marginTop: 16 }, ...tags.slice(0, 3).map((tag) => h("div", { marginRight: 10, padding: "6px 12px", borderRadius: 8, border: "1.5px solid rgba(233,169,59,0.55)", color: amber, fontSize: 18, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }, tag))) : null,
          h("div", { alignItems: "center", marginTop: 26, fontSize: 26 }, avatar(card.avatar, card.by, 44), h("div", { marginLeft: 14, opacity: 0.65 }, "Shared by"), h("div", { marginLeft: 8, fontWeight: 600 }, card.by)),
        ),
        h(
          "div",
          { paddingTop: 22, borderTop: "1px solid rgba(247,244,239,0.14)" },
          ...card.stats.slice(0, 4).map(([label, value]) => h("div", { flexDirection: "column", marginRight: 48 }, h("div", { fontSize: 15, fontWeight: 600, letterSpacing: 2, textTransform: "uppercase", opacity: 0.5 }, label), h("div", { marginTop: 6, fontSize: 28, fontWeight: 600 }, value))),
        ),
      ),
    ),
  );
}

export type InviteCard = { inviter: string; avatar: string; code: string };

export function inviteCard(card: InviteCard): El {
  return h(
    "div",
    { ...square, background: ink, fontFamily: "Sans", position: "relative", alignItems: "center", justifyContent: "center" },
    img(artUri(card.code, 200), { position: "absolute", left: 0, top: 0, ...square }),
    avatar(card.avatar, card.inviter, 272, 8),
  );
}
