import { normalizeSearxngUrl } from "@opensuno/shared";

export class ResearchError extends Error {}

export type SearchHit = { title: string; url: string; content: string; engine: string; score: number };

const browserHeaders = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
};

const maxPageBytes = 3 * 1024 * 1024;

function deadline(ms: number, signal?: AbortSignal) {
  const timer = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timer]) : timer;
}

type SearxResponse = { results?: { title?: string; url?: string; content?: string; engine?: string; score?: number }[] };

export async function searchWeb(baseUrl: string, query: string, signal?: AbortSignal, timeoutMs = 15000): Promise<SearchHit[]> {
  const base = normalizeSearxngUrl(baseUrl);
  if (!base) throw new ResearchError("Add the address of your SearXNG server in Settings first");
  const params = new URLSearchParams({ q: query, format: "json", pageno: "1", categories: "general", language: "en", safesearch: "0" });
  let res: Response;
  try {
    res = await fetch(`${base}/search?${params.toString()}`, { headers: { accept: "application/json" }, signal: deadline(timeoutMs, signal) });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ResearchError(`Could not reach SearXNG at ${base}`);
  }
  if (res.status === 403) {
    throw new ResearchError("SearXNG answered 403, which usually means its JSON output is switched off. Open its settings.yml, add json to the formats list under search, and restart it.");
  }
  if (!res.ok) throw new ResearchError(`SearXNG answered with ${res.status}`);
  const data = (await res.json().catch(() => ({}))) as SearxResponse;
  return (data.results ?? [])
    .map((row) => ({ title: (row.title ?? "").trim(), url: (row.url ?? "").trim(), content: (row.content ?? "").trim(), engine: row.engine ?? "", score: row.score ?? 0 }))
    .filter((hit) => hit.url.startsWith("http"));
}

export async function fetchReadable(url: string, signal?: AbortSignal, timeoutMs = 20000): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, { headers: browserHeaders, redirect: "follow", signal: deadline(timeoutMs, signal) });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ResearchError(`Could not open ${hostOf(url)}`);
  }
  if (!res.ok) throw new ResearchError(`${hostOf(url)} answered with ${res.status}`);
  const type = (res.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (type && !type.includes("html") && !type.startsWith("text/")) throw new ResearchError(`${hostOf(url)} served ${type}, not a page`);
  const buffer = await readCapped(res);
  return htmlToText(new TextDecoder("utf-8").decode(buffer), url);
}

async function readCapped(res: Response) {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (total > maxPageBytes) {
      await reader.cancel();
      break;
    }
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.slice(0, 40);
  }
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  hellip: "...",
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  x27: "'",
  "#39": "'",
};

function decodeEntities(text: string) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (whole, name: string) => {
    const key = name.toLowerCase();
    if (key.startsWith("#x")) return safeChar(parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return safeChar(parseInt(key.slice(1), 10));
    return entities[key] ?? whole;
  });
}

function safeChar(code: number) {
  return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}

const blockEnd = /<\/(address|article|aside|blockquote|div|dd|dl|dt|figcaption|figure|h[1-6]|li|main|ol|p|pre|section|table|tr|ul)\s*>/gi;

export function htmlToText(html: string, url = "") {
  const scoped = lyricRegion(html, url);
  const text = stripTags(scoped);
  return scoped === html ? denseBlocks(text) : text;
}

function stripTags(html: string) {
  const clean = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|head|template|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(blockEnd, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(clean)
    .replace(/[ \t ]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type Span = { open: number; inner: number; innerEnd: number; end: number };

function findElement(html: string, opener: RegExp, tag: string, from = 0): Span | null {
  opener.lastIndex = from;
  const match = opener.global ? opener.exec(html) : new RegExp(opener.source, `${opener.flags}g`).exec(html.slice(from));
  if (!match) return null;
  const openAt = opener.global ? match.index : from + match.index;
  const inner = openAt + match[0].length;
  const open = new RegExp(`<${tag}\\b`, "gi");
  const close = new RegExp(`</${tag}\\s*>`, "gi");
  let depth = 1;
  let at = inner;
  while (depth > 0 && at < html.length) {
    open.lastIndex = at;
    close.lastIndex = at;
    const nextOpen = open.exec(html);
    const nextClose = close.exec(html);
    if (!nextClose) return { open: openAt, inner, innerEnd: html.length, end: html.length };
    if (nextOpen && nextOpen.index < nextClose.index) {
      depth += 1;
      at = nextOpen.index + nextOpen[0].length;
      continue;
    }
    depth -= 1;
    at = nextClose.index + nextClose[0].length;
    if (depth === 0) return { open: openAt, inner, innerEnd: nextClose.index, end: at };
  }
  return { open: openAt, inner, innerEnd: html.length, end: html.length };
}

function sliceElement(html: string, opener: RegExp, tag: string) {
  const span = findElement(html, opener, tag);
  return span ? html.slice(span.inner, span.innerEnd) : "";
}

function dropElements(html: string, opener: RegExp, tag: string) {
  let out = html;
  for (let guard = 0; guard < 40; guard += 1) {
    const span = findElement(out, new RegExp(opener.source, "i"), tag);
    if (!span) break;
    out = out.slice(0, span.open) + out.slice(span.end);
  }
  return out;
}

function geniusBody(html: string) {
  const blocks: string[] = [];
  for (const match of html.matchAll(/<div[^>]*data-lyrics-container="true"[^>]*>/gi)) {
    const body = sliceElement(html.slice(match.index), /<div[^>]*>/i, "div");
    blocks.push(dropElements(body, /<div[^>]*data-exclude-from-selection="true"[^>]*>/i, "div"));
  }
  return blocks.join("\n\n");
}

function lyricRegion(html: string, url: string) {
  const host = hostOf(url);
  if (host.endsWith("genius.com")) {
    const body = geniusBody(html);
    if (body.trim()) return body;
  }
  if (host.endsWith("azlyrics.com")) {
    const body = /Sorry about that\.\s*-->([\s\S]*?)<\/div>/i.exec(html);
    if (body?.[1]) return body[1];
  }
  if (host.endsWith("lyrics.com")) {
    const body = /<pre[^>]*id="lyric-body-text"[^>]*>([\s\S]*?)<\/pre>/i.exec(html);
    if (body?.[1]) return body[1];
  }
  if (host.endsWith("musixmatch.com")) {
    const parts = [...html.matchAll(/<p[^>]*class="[^"]*mxm-lyrics__content[^"]*"[^>]*>([\s\S]*?)<\/p>/gi)].map((match) => match[1] ?? "");
    if (parts.length > 0) return parts.join("\n\n");
  }
  if (host.endsWith("lyricstranslate.com")) {
    const body = sliceElement(html, /<div[^>]*class="[^"]*song-node-text[^"]*"[^>]*>/i, "div");
    if (body.trim()) return body;
  }
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html);
  return main?.[1] ?? html;
}

function lyricish(lines: string[]) {
  if (lines.length < 2) return false;
  const weights = lines.map((line) => Math.max(line.split(/\s+/).filter(Boolean).length, Math.ceil(line.replace(/\s/g, "").length / 6)));
  const mean = weights.reduce((total, count) => total + count, 0) / weights.length;
  const longest = Math.max(...lines.map((line) => line.length));
  return mean >= 3 && mean <= 16 && longest <= 140;
}

export function denseBlocks(text: string) {
  const kept: string[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lyricish(lines)) kept.push(lines.join("\n"));
  }
  const dense = kept.join("\n\n").trim();
  return dense.split("\n").filter(Boolean).length >= 12 ? dense : text;
}
