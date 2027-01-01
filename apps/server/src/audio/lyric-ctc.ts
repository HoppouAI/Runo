import { existsSync } from "node:fs";
import { isTagLine, toLrc, type LyricSync, type Song, type SyncedLine } from "@runo/shared";
import { config } from "../config";
import { lyricsAlignerPath } from "../setup/yue2-manifest";
import { toF32Mono16k } from "./ffmpeg";
import { hasSongAudio, songMasterPath, songMp3Path } from "./files";

type Hit = { start: number; end: number; score: number } | null;

const base = () => `http://127.0.0.1:${config.runoPort}`;

export function alignText(line: string) {
  return line
    .replace(/[’‘`´]/g, "'")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[가-힣]/g, (ch) => ch.normalize("NFD"))
    .replace(/[^\p{L}\p{N}_\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fill(texts: string[], hits: Hit[], duration: number): SyncedLine[] {
  const sung = texts.flatMap((t, i) => (isTagLine(t) ? [] : [i]));
  const starts = new Map<number, number>();
  sung.forEach((i, k) => {
    const hit = hits[i];
    if (hit) return starts.set(i, hit.start);
    const before = sung.slice(0, k).reverse().find((j) => hits[j]);
    const after = sung.slice(k + 1).find((j) => hits[j]);
    const kb = before === undefined ? -1 : sung.indexOf(before);
    const ka = after === undefined ? -1 : sung.indexOf(after);
    if (before !== undefined && after !== undefined) starts.set(i, hits[before]!.start + ((hits[after]!.start - hits[before]!.start) * (k - kb)) / (ka - kb));
    else if (after !== undefined) starts.set(i, Math.max(0, hits[after]!.start - 2 * (ka - k)));
    else if (before !== undefined) starts.set(i, Math.min(duration, hits[before]!.end + 2 * (k - kb)));
  });
  const nextSung = (i: number) => sung.find((j) => j > i);
  return texts.map((text, i) => {
    const next = nextSung(i);
    const nextStart = next === undefined ? duration : (starts.get(next) ?? duration);
    if (isTagLine(text)) return { text, start: nextStart, end: nextStart };
    const start = starts.get(i) ?? 0;
    const end = Math.max(start, Math.min(nextStart, hits[i]?.end ?? start + 3));
    return { text, start, end };
  });
}

export async function readyAligner() {
  const model = lyricsAlignerPath();
  if (!model) return false;
  const set = await fetch(`${base()}/lyrics/model`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: model }), signal: AbortSignal.timeout(5000) }).catch(() => null);
  return !!set?.ok;
}

export async function ctcAlign(song: Song, lyrics: string): Promise<LyricSync | null> {
  if (!(await readyAligner())) return null;
  const master = songMasterPath(song.id);
  const source = existsSync(master) ? master : hasSongAudio(song.id) ? songMp3Path(song.id) : null;
  return source ? alignPcm(await toF32Mono16k(source), lyrics) : null;
}

export async function alignTexts(pcm: Buffer, texts: string[], signal?: AbortSignal) {
  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(pcm)]), "audio.f32");
  form.append("request", JSON.stringify({ lines: texts.map((t) => (isTagLine(t) ? "" : alignText(t))) }));
  const res = await fetch(`${base()}/lyrics/align`, { method: "POST", body: form, signal: AbortSignal.any([AbortSignal.timeout(600000), ...(signal ? [signal] : [])]) }).catch(() => null);
  return res?.ok ? ((await res.json()) as { lines: Hit[]; seconds: number }) : null;
}

export async function alignPcm(pcm: Buffer, lyrics: string, signal?: AbortSignal): Promise<LyricSync | null> {
  const texts = lyrics
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const body = await alignTexts(pcm, texts, signal);
  if (!body) return null;
  const sung = texts.filter((t) => !isTagLine(t)).length;
  const found = body.lines.filter((h, i) => h && !isTagLine(texts[i] ?? "")) as NonNullable<Hit>[];
  if (!sung || found.length < sung / 2) return null;
  const round = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;
  const lines = fill(texts, body.lines, body.seconds).map((l) => ({ text: l.text, start: round(l.start, 3), end: round(l.end, 3) }));
  const match = found.reduce((n, h) => n + Math.exp(h.score), 0) / found.length;
  return { lines, lrc: toLrc(lines), ditScore: round(match, 4), lmScore: round(found.length / sung, 4) };
}
