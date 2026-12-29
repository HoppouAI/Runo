import { cached, h, remember, renderTall, sliceToPng, type Tall } from "./render";

const width = 1132;
const lineHeight = 39;
const pageLines = 17;
const paper = "#242429";
const ink = "#efeff1";

export type Sheet = { pages: number };
type Drawn = Sheet & { tall: Tall; tallest: number };

const drawn = new Map<string, Promise<Drawn>>();
const ready = new Set<string>();

const tidy = (text: string) => text.replace(/\r/g, "").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

function draw(key: string, text: string, most: number) {
  const task = remember(drawn, `${key}:${most}`, async () => {
    const rows = tidy(text).split("\n").map((row) => h("div", { display: "block", minHeight: lineHeight }, row.trim() || " "));
    const tall = await renderTall(() => h("div", { flexDirection: "column", width, background: paper, color: ink, fontFamily: "Sans", fontSize: 27, letterSpacing: -0.2, lineHeight: `${lineHeight}px` }, ...rows), width);
    const lines = Math.max(1, Math.ceil(tall.height / lineHeight - 0.01));
    const pages = Math.min(most, Math.ceil(lines / pageLines));
    return { tall, pages, tallest: Math.ceil(lines / pages) * lineHeight };
  }, 40);
  task.then(() => ready.add(key), () => drawn.delete(`${key}:${most}`));
  if (ready.size > 500) ready.clear();
  return task;
}

export async function sheetOf(key: string, text: string, most: number, waitMs: number): Promise<Sheet | null> {
  if (!text.trim()) return null;
  const task = draw(key, text, most).catch((err: Error) => (console.error("share text picture", err.message), null));
  if (!ready.has(key) && waitMs === 0) return null;
  return Promise.race([task, new Promise<null>((done) => setTimeout(() => done(null), waitMs || 50))]);
}

export async function sheetPage(key: string, text: string, most: number, page: number) {
  if (!text.trim()) return null;
  const { tall, pages, tallest } = await draw(key, text, most);
  if (page < 1 || page > pages) return null;
  const top = (page - 1) * tallest;
  const height = Math.min(tallest, tall.height - top);
  return cached(`${key}:${page}`, async () => sliceToPng(tall, top, height));
}
