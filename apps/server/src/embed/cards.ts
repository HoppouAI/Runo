import { artUri, h, img, type El } from "./render";

const ink = "#101012";
const paper = "#f7f4ef";
const pink = "#fd429c";

export const square = { width: 640, height: 640 };

export type InviteCard = { inviter: string; avatar: string; code: string };

function avatar(uri: string, name: string, px: number) {
  const style = { width: px, height: px, borderRadius: px, border: `8px solid ${paper}` };
  if (uri) return img(uri, style);
  return h("div", { ...style, background: pink, alignItems: "center", justifyContent: "center", fontSize: px * 0.42, fontWeight: 700, color: ink }, (name.match(/\p{L}|\p{N}/u)?.[0] ?? "?").toUpperCase());
}

export function inviteCard(card: InviteCard): El {
  return h(
    "div",
    { ...square, background: ink, fontFamily: "Sans", position: "relative", alignItems: "center", justifyContent: "center" },
    img(artUri(card.code, 200), { position: "absolute", left: 0, top: 0, ...square }),
    avatar(card.avatar, card.inviter, 272),
  );
}
