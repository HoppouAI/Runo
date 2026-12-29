type Media = { url: string };
type Text = { type: 10; content: string };
type LinkButton = { type: 2; style: 5; label: string; url: string };
type Section = { type: 9; components: Text[]; accessory: { type: 11; media: Media; description: string } };
type Gallery = { type: 12; items: { media: Media; description: string }[] };
type Collapsible = { type: 24; items: { label: string; components: Text[] }[] };
type Row = { type: 1; components: LinkButton[] };
type Separator = { type: 14; divider: boolean; spacing: 1 | 2 };

export type Part = Text | Section | Gallery | Collapsible | Row | Separator;
export type Embed = { component: { type: 17; accent_color: number; components: Part[] } };

const maxBytes = 3000;

export const text = (content: string): Text => ({ type: 10, content });
export const section = (content: string, image: string, description: string): Section => ({ type: 9, components: [text(content)], accessory: { type: 11, media: { url: image }, description } });
export const picture = (url: string, description: string): Gallery => ({ type: 12, items: [{ media: { url }, description }] });
export const folded = (label: string, content: string): Collapsible => ({ type: 24, items: [{ label, components: [text(content)] }] });
export const buttons = (...links: [string, string][]): Row => ({ type: 1, components: links.map(([label, url]) => ({ type: 2, style: 5, label, url })) });
export const line = (): Separator => ({ type: 14, divider: true, spacing: 1 });

export const embed = (color: string, components: (Part | null)[]): Embed => ({ component: { type: 17, accent_color: parseInt(color.replace("#", ""), 16) || 0, components: components.filter((c) => c !== null) } });

export function plain(value: string, max: number) {
  const chars = [...value.replace(/\s+/g, " ").trim()];
  return escapeMarkdown(chars.length > max ? `${chars.slice(0, max - 3).join("").trimEnd()}...` : chars.join(""));
}

export function plainLines(value: string, max: number) {
  const chars = [...value.replace(/\r/g, "").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()];
  const kept = chars.length > max ? `${chars.slice(0, max).join("").replace(/\n[^\n]*$/, "").trimEnd()}\n...` : chars.join("");
  return escapeMarkdown(kept);
}

function escapeMarkdown(value: string) {
  return value.replace(/[\\`*_~|[\]()<>@:#]/g, "\\$&").replace(/^( ?)([-+]|\d+\.)(?= )/gm, (_, space: string, mark: string) => `${space}${mark.replace(/[-+.]$/, "\\$&")}`);
}

export function embedScript(make: (room: number) => Embed) {
  for (const room of [1, 0.6, 0.3, 0]) {
    const json = JSON.stringify(make(room)).replace(/[<>&\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
    if (Buffer.byteLength(json) <= maxBytes) return `<script id="discord:component-embed" type="application/json">${json}</script>`;
  }
  return "";
}
