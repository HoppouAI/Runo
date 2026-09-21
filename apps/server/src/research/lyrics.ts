import { fetchReadable, hostOf, searchWeb, type SearchHit } from "./searxng";

export type LyricSheet = { url: string; host: string; title: string; text: string };

const lyricHosts = [
  "genius.com",
  "azlyrics.com",
  "musixmatch.com",
  "lyricstranslate.com",
  "songlyrics.com",
  "metrolyrics.com",
  "lyricsfreak.com",
  "letras.com",
  "letras.mus.br",
  "vagalume.com.br",
  "musica.com",
  "paroles.net",
  "songtexte.com",
  "darklyrics.com",
  "colorcodedlyrics.com",
  "animelyrics.com",
  "uta-net.com",
  "utaten.com",
  "j-lyric.net",
  "sonichits.com",
];

const blockedHosts = ["youtube.com", "youtu.be", "spotify.com", "apple.com", "tiktok.com", "facebook.com", "instagram.com", "pinterest.com", "amazon.com", "reddit.com", "twitter.com", "x.com"];

const junk = /^(advertis|cookie|subscribe|sign in|log in|share|embed|copy|print|report a problem|you might also like|read more|translations?|more on genius|related|comments?|privacy|terms)\b/i;

export type SongHint = { title?: string; artist?: string };

function squeeze(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function mentions(page: string, needle: string) {
  const target = squeeze(needle);
  return target.length >= 4 && squeeze(page).includes(target);
}

function score(hit: SearchHit, rank: number, song?: SongHint) {
  const host = hostOf(hit.url);
  const known = lyricHosts.some((known) => host === known || host.endsWith(`.${known}`)) ? 3 : 0;
  const titled = /\blyric/i.test(`${hit.title} ${hit.url}`) ? 1 : 0;
  const translated = /english-translation|translations?\/|traducci|ubersetzung/i.test(`${hit.title} ${hit.url}`) ? 2.5 : 0;
  const page = `${hit.title} ${hit.url}`;
  const songHit = song?.title && mentions(page, song.title) ? 4 : 0;
  const artistHit = song?.artist && mentions(page, song.artist) ? 2 : 0;
  return known + titled - translated + songHit + artistHit - rank * 0.1;
}

export function rankCandidates(hits: SearchHit[], song?: SongHint) {
  return hits
    .filter((hit) => !blockedHosts.some((bad) => hostOf(hit.url) === bad || hostOf(hit.url).endsWith(`.${bad}`)))
    .map((hit, rank) => ({ hit, weight: score(hit, rank, song) }))
    .sort((a, b) => b.weight - a.weight)
    .map((entry) => entry.hit);
}

export function tidySheet(text: string) {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => !junk.test(line))
    .map((line) => line.replace(/\d+\s*Embed$/i, "").trim());
  const out: string[] = [];
  for (const line of lines) {
    if (!line && out[out.length - 1] === "") continue;
    out.push(line);
  }
  return out.join("\n").trim().slice(0, 5000);
}

const walls =
  /(unusual activity from your IP|checking your browser|please enable javascript|you need to be logged in|two clicks install|get instant explanation|sign up to continue|subscribe to continue|access denied|are you a robot|verify you are human|captcha)/i;

export function looksLikeLyrics(text: string) {
  if (walls.test(text)) return false;
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const sung = lines.filter((line) => {
    const words = line.split(/\s+/).length;
    return words >= 2 && words <= 14 && line.length <= 90;
  });
  return sung.length >= 12;
}

export function buildQuery(title: string, artist: string, fileName: string) {
  const known = [artist.trim(), title.trim()].filter(Boolean).join(" ");
  const fallback = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_\-]+/g, " ")
    .replace(/\b(official|lyrics?|video|audio|hd|hq|4k|mv|full|remaster(ed)?|\d{3,4}p)\b/gi, " ")
    .replace(/[([{].*?[)\]}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const seed = known || fallback;
  return seed ? `${seed} lyrics` : "";
}

export type GatherInput = { baseUrl: string; query: string; limit: number; signal?: AbortSignal; song?: SongHint };

export async function gatherSheets({ baseUrl, query, limit, signal, song }: GatherInput): Promise<{ sheets: LyricSheet[]; hits: SearchHit[] }> {
  const hits = await searchWeb(baseUrl, query, signal);
  const candidates = rankCandidates(hits, song).slice(0, Math.max(limit * 3, limit + 4));
  const sheets: LyricSheet[] = [];
  for (let at = 0; at < candidates.length && sheets.length < limit; at += 2) {
    const batch = candidates.slice(at, at + 2);
    const pages = await Promise.all(
      batch.map(async (hit) => {
        try {
          return { hit, text: tidySheet(await fetchReadable(hit.url, signal)) };
        } catch {
          return { hit, text: "" };
        }
      }),
    );
    for (const page of pages) {
      if (sheets.length >= limit) break;
      if (!page.text || !looksLikeLyrics(page.text)) continue;
      sheets.push({ url: page.hit.url, host: hostOf(page.hit.url), title: page.hit.title, text: page.text });
    }
  }
  return { sheets, hits };
}
