import { randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { abcSeconds, clipSeed, evenBars, yue2Files, yue2TokenizerFile, yue2WriterLabels, type ProgressPhase, type Song, type Yue2JobStatus, type Yue2RequestInput } from "@runo/shared";
import { toFlac, toMp3, wavDuration, writeFlac } from "../../audio/ffmpeg";
import { currentUserId } from "../../auth/scope";
import { songMasterPath, songYue2LatentPath, writeSongFiles } from "../../audio/files";
import { clipPlace, clipSignal, isDropped } from "../clips";
import type { PipelineDeps, QueuedJob } from "../pipeline";
import type { Yue2Client, Yue2Progress, Yue2Tracks } from "./client";
import { pickReference, type BarTime } from "./reference";
import { tokenizeSong, transcribeSong } from "./abc";
import { yue2ModelInstalled } from "../../setup/yue2-manifest";
import { fitLyrics, fitOpening, labeledBlocks, setTempo, styleTempo, sungLines } from "./arrange";
import { mashupSource } from "./mashup";
import { buildMashup, keepOpening, scoreOpening } from "./scores";
import { writeScore, type WriterMode, type WriterProgress, type WriterSource } from "../../assist/score-writer";
import { abcMetadata } from "./mapping";
import { titleFrom, type PlanExtras } from "../plan";

const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

type Stage = { phase: ProgressPhase; activity: string; detail: (p: Yue2Progress) => string; step?: (p: Yue2Progress) => [number, number] };
type Guess = { abc: string; seconds: number };
type SetStatus = (songId: string, status: Song["status"], error?: string) => void;
type Saved = { songId: string; wav: Buffer };

const tokRate = (p: Yue2Progress) => (p.rate > 0 ? `, ${Math.round(p.rate)} tok/s` : "");
const timeLeft = (p: Yue2Progress) => (p.eta !== undefined && p.eta >= 1 ? `, about ${formatClock(p.eta)} left` : "");

const synthStages: Record<string, Stage> = {
  "": { phase: "compose", activity: "Loading the model", detail: () => "Loading the model" },
  load: { phase: "compose", activity: "Loading the model", detail: () => "Loading the model" },
  abc: { phase: "compose", activity: "Writing the score", detail: (p) => `Writing the score, ${p.done} tokens${tokRate(p)}`, step: (p) => [p.done, 0] },
  semantic: { phase: "compose", activity: "Composing", detail: (p) => `Composing the performance, ${formatClock(p.done / 25)} of music so far${tokRate(p)}`, step: (p) => [p.done, 0] },
  synthesize: { phase: "render", activity: "Rendering", detail: (p) => `Rendering audio, step ${p.done} of ${p.total}${timeLeft(p)}`, step: (p) => [p.done, p.total] },
  decode: { phase: "decode", activity: "Decoding", detail: (p) => (p.total > 1 ? `Decoding audio, tile ${p.done} of ${p.total}` : "Decoding audio"), step: (p) => [p.done, p.total] },
  encode: { phase: "decode", activity: "Encoding", detail: () => "Encoding audio" },
};

const tokensPerSecond = 25;
const writerLongest = 330;

function rateText(p: Yue2Progress) {
  if (p.rate <= 0) return "";
  if (p.unit === "tokens") return `${Math.round(p.rate)} tok/s`;
  if (p.unit === "steps") return p.rate >= 1 ? `${p.rate.toFixed(1)} steps/s` : `${(1 / p.rate).toFixed(1)}s per step`;
  return "";
}

function expectedTokens(job: Yue2JobStatus, guess: Guess) {
  const seconds = abcSeconds(guess.abc || job.abc) ?? guess.seconds;
  return seconds > 0 ? Math.round(seconds * tokensPerSecond) : 0;
}

export const transcribeDetail: Record<string, string> = {
  "": "Loading the transcriber",
  audio: "Reading the source audio",
  encoding: "Listening to the source",
  decoding: "Writing down the melody",
  window_complete: "Writing down the melody",
};

export function tokenizerModel(deps: Pick<PipelineDeps, "settings">) {
  return yue2TokenizerFile(deps.settings.get().yue2.tokenizer, { tokenizer: yue2ModelInstalled(yue2Files.tokenizer), tokenizerWannabe: yue2ModelInstalled(yue2Files.tokenizerWannabe) });
}

export function flashTokenizerModel(deps: Pick<PipelineDeps, "settings">) {
  return yue2ModelInstalled(yue2Files.tokenizerFlash) ? yue2Files.tokenizerFlash : tokenizerModel(deps);
}

export async function runYue2(deps: PipelineDeps, item: QueuedJob, signal: AbortSignal, setSongStatus: SetStatus) {
  const { plan, songIds } = item;
  const request = plan.yue2 as Yue2RequestInput;
  const jobId = item.job.id;
  const source = item.request.audio?.source.songId ? deps.songs.get(item.request.audio.source.songId) : null;
  const mode = plan.kind === "cover" && source ? (item.request.audio?.mode ?? "cover") : null;
  const cover = mode === "cover";
  const fit = plan.extras?.lyric_fit !== "written";
  const arrange = cover && !request.abc && plan.extras?.cover_arrangement === "rearranged";
  const sung = cover && sungLines(request.lyrics ?? "");
  const transcribe = cover && !request.abc && (!arrange || (fit && sung));
  if (request.blend && (!transcribe || arrange || !tokenizerModel(deps))) delete request.blend;
  const steps: ProgressPhase[] = plan.extras?.score_writer || (mode && (transcribe || !arrange)) ? ["analyze", "compose", "render", "decode", "save"] : ["compose", "render", "decode", "save"];
  deps.progress.begin(item.job, steps, songIds.length, deps.yue2.isReady() ? "" : "Starting YuE2");
  if (plan.needsLyrics) await writeLyrics(deps, item, request, setSongStatus);
  await claimYue2(deps);
  const client = deps.yue2.client;
  const written = plan.extras?.score_writer ? await runWriter(deps, item, client, source, request, signal, setSongStatus) : false;
  if (!written && (mode === "mashup" || mode === "continue") && source) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    if (mode === "continue") await prepareOpening(deps, item, client, source, request, fit, signal);
    else {
      const built = await prepareMashup(deps, item, client, request, fit, signal);
      if (built) showLyrics(deps, songIds, built);
    }
  }
  let measures: BarTime[] = [];
  if (!written && transcribe && source) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    deps.progress.phase(jobId, "analyze", "Transcribing the melody");
    const mode = request.cot === "full" ? "full" : "melody";
    const transcription = await transcribeSong(client, source.id, { mode, timing: !!request.blend, signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Transcribing the melody") });
    const tempo = styleTempo(request.style ?? "");
    const even = plan.extras?.even_bars ? evenBars(transcription.abc) : { abc: transcription.abc, dropped: [] };
    const gone = new Set(even.dropped);
    request.abc = tempo ? setTempo(even.abc, tempo) : even.abc;
    measures = (transcription.playback?.measures ?? []).filter((_, i) => !gone.has(i));
    // the reference clip only lines up with the score at the source's own tempo
    if (tempo) delete request.blend;
  } else if (!written && cover && !arrange) deps.progress.phase(jobId, "analyze", "Using your edited score");
  if (!written && sung && fit && request.abc) request.lyrics = fitLyrics(request.abc, request.lyrics ?? "");
  const fixedSeed = typeof request.seed === "number" ? request.seed : null;
  const bitrate = deps.settings.get().mp3Bitrate;
  const saves: Promise<Saved | null>[] = [];
  const clip = arrange && !written ? { ...request, abc: "" } : request;
  const wire = clip.blend && source ? await referenceRequest(deps, jobId, client, source, clip, measures, signal) : clip;
  const guess: Guess = { abc: clip.abc ?? "", seconds: mode && source ? source.duration : 0 };
  const live = songIds.filter((id) => !isDropped(id));
  const seeds = live.map((id) => (fixedSeed !== null ? clipSeed(fixedSeed, songIds.indexOf(id)) : randomInt(1, 2 ** 31 - 1)));
  const place = (songId: string) => clipPlace(live, songId).clip || 1;
  const prefix = (songId: string) => {
    const { clip, clips } = clipPlace(live, songId);
    return clip && clips > 1 ? `Clip ${clip} of ${clips}: ` : "";
  };
  const failed = async (status: string, error: string) => {
    await Promise.all(saves);
    throw new Error(status === "cancelled" ? "Cancelled" : error || "YuE2 could not render the song, check its log");
  };
  const group = Math.min(deps.yue2.maxBatch(), live.length);
  if (live.length > 1 && group > 1 && deps.settings.get().yue2.batch) {
    for (let start = 0; start < live.length; start += group) {
      const ids = live.slice(start, start + group);
      if (ids.every(isDropped)) continue;
      const batchSeeds = seeds.slice(start, start + group);
      for (const songId of ids) setSongStatus(songId, "generating");
      const label = () => {
        const here = ids.filter((songId) => !isDropped(songId)).length;
        const all = clipPlace(live, "").clips;
        return here < 2 ? "" : here === all ? `All ${here} clips: ` : `${here} of ${all} clips: `;
      };
      deps.progress.clip(jobId, place(ids[0] as string), `Composing ${ids.length} clips at once`);
      deps.progress.splitClips(jobId);
      const id = await client.submitSynthBatch(wire, batchSeeds);
      let rendering = -1;
      const saved = new Set<number>();
      const enough = new AbortController();
      const settled = () => ids.some(isDropped) && ids.every((songId, k) => saved.has(k) || isDropped(songId));
      let early = Promise.resolve();
      const keep = (k: number, track: Yue2Tracks) => {
        const songId = ids[k] as string;
        saved.add(k);
        if (isDropped(songId)) return;
        setSongStatus(songId, "finishing");
        saves.push(saveClip(deps, songId, { ...clip, seed: batchSeeds[k] }, track, bitrate, setSongStatus, plan.extras ?? {}));
      };
      const collect = (ready: number) => {
        early = early.then(async () => {
          for (let k = 0; k < ready; k++) {
            if (saved.has(k)) continue;
            const track = await client.resultClip(id, k).catch(() => null);
            if (track) keep(k, track);
          }
        });
      };
      const { status, error } = await client.wait(id, {
        signal: AbortSignal.any([clipSignal(item, ids, signal), enough.signal]),
        onProgress: (p, job) => {
          if (settled()) return enough.abort();
          const index = p.clip !== undefined && p.stage !== "abc" && p.stage !== "semantic" ? p.clip : -1;
          const current = ids[index];
          if (current && index !== rendering) {
            rendering = index;
            for (const [k, songId] of ids.entries()) if (k > index && !saved.has(k)) setSongStatus(songId, "queued");
            setSongStatus(current, "generating");
            deps.progress.clip(jobId, place(current), undefined, current);
          }
          if (job.clips_done > saved.size) collect(job.clips_done);
          applyStage(deps, jobId, p, job, guess, current ? prefix(current) : label());
        },
      });
      await early;
      if (settled()) continue;
      if (status !== "done") await failed(status, error);
      if (saved.size < ids.length) {
        const tracks = await client.resultBatch(id, ids.length);
        for (const [k, track] of tracks.entries()) if (!saved.has(k)) keep(k, track);
      }
    }
  } else {
    for (const [i, songId] of live.entries()) {
      if (isDropped(songId)) continue;
      const seed = seeds[i];
      setSongStatus(songId, "generating");
      deps.progress.clip(jobId, place(songId), prefix(songId) ? `${prefix(songId)}Composing` : "Loading the model");
      const id = await client.submitSynth({ ...wire, seed });
      const feed = request.stream ? streamFeed(deps, songId, id) : null;
      const { status, error } = await client.wait(id, {
        signal: clipSignal(item, [songId], signal),
        onProgress: (p, job) => {
          applyStage(deps, jobId, p, job, guess, prefix(songId));
          feed?.pull(job.stream?.chunks ?? 0);
        },
      });
      await feed?.close(status === "done" && !isDropped(songId));
      if (isDropped(songId)) continue;
      if (status !== "done") await failed(status, error);
      const tracks = await client.resultTracks(id);
      setSongStatus(songId, "finishing");
      saves.push(saveClip(deps, songId, { ...clip, seed }, tracks, bitrate, setSongStatus, plan.extras ?? {}));
    }
  }
  deps.progress.phase(jobId, "save", songIds.length > 1 ? "Encoding the last song" : "Encoding the song");
  await Promise.all(saves);
}

async function referenceRequest(deps: PipelineDeps, jobId: string, client: Yue2Client, source: Song, clip: Yue2RequestInput, measures: BarTime[], signal: AbortSignal): Promise<Yue2RequestInput> {
  deps.progress.phase(jobId, "analyze", "Listening to the source's sound");
  const tokens = await tokenizeSong(client, source.id, { model: tokenizerModel(deps), signal });
  const ref = pickReference(clip.abc ?? "", tokens, source.lyrics, clip.lyrics ?? "", measures);
  if (!ref) {
    delete clip.blend;
    return clip;
  }
  deps.progress.phase(jobId, "analyze", `Using the source's ${ref.label} as the reference`);
  return { ...clip, abc: ref.abc, lyrics: ref.lyrics, prompt_tokens: ref.tokens, cut_prompt: true, blend_abc: clip.abc, blend_lyrics: clip.lyrics };
}

async function prepareMashup(deps: PipelineDeps, item: QueuedJob, client: Yue2Client, request: Yue2RequestInput, fit: boolean, signal: AbortSignal) {
  const jobId = item.job.id;
  const songs = (item.plan.extras?.mashup_song_ids ?? []).map((id) => deps.songs.get(id)).filter((s): s is Song => !!s);
  const [a, b] = songs;
  if (!a || !b) throw new Error("One of the mashup songs is gone, pick the two songs again");
  const mode = request.cot === "full" ? "full" : "melody";
  const opts = { mode, signal, say: (detail: string) => deps.progress.phase(jobId, "analyze", detail), stage: (p: Yue2Progress) => transcribeDetail[p.stage] ?? "Transcribing the melody" } as const;
  const first = await mashupSource(deps, client, a, "First song", opts);
  const second = await mashupSource(deps, client, b, "Second song", opts);
  deps.progress.phase(jobId, "analyze", "Trading sections between the songs");
  const built = buildMashup([first, second], styleTempo(request.style ?? ""));
  request.abc = built.abc;
  const typed = (request.lyrics ?? "").trim();
  if (!typed) {
    request.lyrics = built.lyrics;
    return built.lyrics;
  }
  if (fit && sungLines(typed)) request.lyrics = fitLyrics(built.abc, typed);
  return null;
}

async function prepareOpening(deps: PipelineDeps, item: QueuedJob, client: Yue2Client, source: Song, request: Yue2RequestInput, fit: boolean, signal: AbortSignal) {
  const jobId = item.job.id;
  let abc = request.abc ?? "";
  if (abc) deps.progress.phase(jobId, "analyze", "Using your edited score");
  else {
    deps.progress.phase(jobId, "analyze", "Transcribing the melody");
    const transcription = await transcribeSong(client, source.id, { mode: request.cot === "full" ? "full" : "melody", signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Transcribing the melody") });
    abc = item.plan.extras?.even_bars ? evenBars(transcription.abc).abc : transcription.abc;
  }
  const tempo = styleTempo(request.style ?? "");
  const opening = scoreOpening(tempo ? setTempo(abc, tempo) : abc, item.plan.extras?.keep_sections ?? 2);
  request.abc = "";
  request.abc_prefix = opening.abc;
  deps.progress.phase(jobId, "analyze", `Keeping the ${opening.kept.join(", ")}, YuE2 writes the rest`);
  const lyrics = request.lyrics ?? "";
  if (fit && sungLines(lyrics)) request.lyrics = fitOpening(opening.abc, lyrics);
}

async function runWriter(deps: PipelineDeps, item: QueuedJob, client: Yue2Client, source: Song | null | undefined, request: Yue2RequestInput, signal: AbortSignal, setSongStatus: SetStatus) {
  const { plan, songIds } = item;
  const jobId = item.job.id;
  const settings = deps.settings.get();
  const name = yue2WriterLabels[settings.yue2.writerProvider];
  const extras = plan.extras ?? {};
  const mode: WriterMode = plan.kind === "cover" && source ? ((item.request.audio?.mode ?? "cover") as WriterMode) : "song";
  for (const songId of songIds) setSongStatus(songId, "planning");
  try {
    const tempo = styleTempo(request.style ?? "");
    const songs = mode === "mashup" ? (extras.mashup_song_ids ?? []).map((id) => deps.songs.get(id)).filter((s): s is Song => !!s) : source ? [source] : [];
    const edited = mode === "continue" ? (request.abc ?? "").trim() : "";
    const sources: WriterSource[] = [];
    for (const [i, song] of songs.entries()) {
      const which = songs.length > 1 ? (i === 0 ? "First song: " : "Second song: ") : "";
      const lyrics = song.instrumental ? "" : song.lyrics;
      if (i === 0 && edited) {
        sources.push({ title: song.title, abc: edited, lyrics });
        continue;
      }
      deps.progress.phase(jobId, "analyze", `${which}transcribing ${song.title}`);
      const transcription = await transcribeSong(client, song.id, { mode: "full", signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", `${which}${transcribeDetail[p.stage] ?? "Transcribing the melody"}`) });
      sources.push({ title: song.title, abc: extras.even_bars ? evenBars(transcription.abc).abc : transcription.abc, lyrics });
    }
    const first = sources[0];
    const opening = mode === "continue" && first ? scoreOpening(tempo ? setTempo(first.abc, tempo) : first.abc, extras.keep_sections ?? 2) : undefined;
    const typed = (request.lyrics ?? "").trim();
    deps.progress.phase(jobId, "analyze", `${name} is writing the score`);
    const seconds = songs[0]?.duration ? Math.min(songs[0].duration, writerLongest) : null;
    const given = sungLines(typed);
    const score = await writeScore(settings, { mode, title: plan.title, style: request.style ?? "", lyrics: typed, lyricsGiven: given, tempo, seconds, influence: extras.score_influence ?? 100, sources, opening }, signal, (p) => writerStage(deps, jobId, name, p));
    const abc = opening ? keepOpening(opening.abc, score.abc, opening.kept.length) : score.abc;
    const arranged = mode === "cover" || mode === "mashup";
    if (given && !arranged && abc.split("\n").filter((l) => l.startsWith("% ")).length !== labeledBlocks(typed).length) throw new Error("the kept opening does not line up with the lyrics");
    request.abc = abc;
    delete request.abc_prefix;
    delete request.blend;
    if (given && arranged && extras.lyric_fit !== "written") request.lyrics = fitLyrics(abc, typed);
    if (!given && !plan.instrumental && score.lyrics) {
      request.lyrics = score.lyrics;
      showLyrics(deps, songIds, score.lyrics);
    }
    plan.extras = { ...extras, score_origin: "written", writer_model: score.model, ...(score.notes ? { writer_notes: score.notes } : {}) };
    const changed = score.edited.filter((d) => !d.reverted);
    const back = score.edited.length - changed.length;
    const kept = `${changed.length ? ` Melody edited in ${changed.length} sections, keeping ${Math.round((100 * changed.reduce((s, d) => s + d.kept, 0)) / changed.length)}% of their notes.` : ""}${back ? ` ${back} edits strayed too far and use the original melody.` : ""}`;
    deps.progress.phase(jobId, "analyze", `${score.notes ? `${name}: ${score.notes}` : `${name} wrote the score.`}${kept}`);
    return true;
  } catch (err) {
    if (signal.aborted) throw err;
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`score writer failed, using the normal path: ${reason}`);
    deps.progress.phase(jobId, "analyze", `${name} could not write the score, YuE2 is taking over`);
    return false;
  }
}

function writerStage(deps: PipelineDeps, jobId: string, name: string, p: WriterProgress) {
  const prefix = p.attempt > 1 ? "Fixing the score: " : "";
  const clock = formatClock(p.seconds);
  const left = p.rate > 0 && p.expected > p.tokens ? `, about ${formatClock((p.expected - p.tokens) / p.rate)} left` : "";
  const detail =
    p.stage === "writing"
      ? `${prefix}${name} is writing the score, ${p.tokens} tokens${p.rate > 0 ? `, ${Math.round(p.rate)} tok/s` : ""}${left}`
      : p.stage === "thinking"
        ? `${prefix}${name} is planning the score, ${clock} so far${p.thought > 0 ? `, ${p.thought} tokens of notes` : ""}`
        : `${prefix}${name} is working on the score, ${clock} so far`;
  const activity = p.stage === "writing" ? `${name} writing` : `${name} ${p.stage === "thinking" ? "planning" : "working"} ${clock}`;
  deps.progress.stepTo(jobId, "analyze", detail, Math.min(p.tokens, p.expected), p.expected, { activity, rate: p.rate > 0 ? `${Math.round(p.rate)} tok/s` : "", approx: true });
}

function showLyrics(deps: PipelineDeps, songIds: string[], lyrics: string) {
  for (const songId of songIds) {
    const song = deps.songs.update(songId, { lyrics });
    if (song) deps.events.emit({ type: "song", song });
  }
}

function streamFeed(deps: PipelineDeps, songId: string, engineJob: string) {
  const { streams, client } = deps.yue2;
  deps.events.emit({ type: "songStream", stream: streams.start(songId, currentUserId()) });
  let fetched = 0;
  let seconds = 0;
  let chain = Promise.resolve();
  const pull = (chunks: number) => {
    chain = chain
      .then(async () => {
        while (fetched < chunks) {
          const wav = await client.chunk(engineJob, fetched);
          const flac = await toFlac(wav);
          fetched += 1;
          seconds += wavDuration(wav);
          const stream = streams.add(songId, flac, Math.round(seconds * 100) / 100);
          if (stream) deps.events.emit({ type: "songStream", stream });
        }
      })
      .catch(() => undefined);
  };
  return {
    pull,
    async close(done: boolean) {
      if (!done) {
        await chain;
        streams.drop(songId);
        return;
      }
      const job = await client.status(engineJob).catch(() => null);
      pull(job?.stream?.chunks ?? 0);
      await chain;
      const stream = streams.finish(songId);
      if (stream) deps.events.emit({ type: "songStream", stream });
    },
  };
}

async function saveClip(deps: PipelineDeps, songId: string, request: Yue2RequestInput, tracks: Yue2Tracks, bitrate: number, setSongStatus: SetStatus, extras: PlanExtras): Promise<Saved | null> {
  try {
    const abc = (request.blend ? request.abc : "") || tracks.result.request.abc || tracks.result.plan.abc || request.abc || "";
    const stored: Yue2RequestInput = { ...request, abc, model: tracks.result.request.model || request.model };
    const duration = tracks.result.audio_seconds || wavDuration(tracks.audio);
    const meta = abcMetadata(abc);
    const mp3 = await toMp3(tracks.audio, bitrate);
    if (isDropped(songId)) return null;
    await writeSongFiles(songId, mp3, null);
    await writeFlac(tracks.audio, songMasterPath(songId));
    if (tracks.latent) await writeFile(songYue2LatentPath(songId), tracks.latent);
    if (isDropped(songId)) return null;
    const song = deps.songs.update(songId, {
      status: "done",
      error: "",
      duration: Math.round(duration * 100) / 100,
      bpm: meta.bpm,
      keyscale: meta.keyscale,
      timesignature: meta.timesignature,
      seed: stored.seed ?? -1,
      hasLatent: false,
      requestJson: JSON.stringify({ ...stored, ...extras }),
    });
    if (song) deps.events.emit({ type: "song", song });
    return { songId, wav: tracks.audio };
  } catch (err) {
    setSongStatus(songId, "failed", err instanceof Error ? err.message : "Could not save the song");
    return null;
  }
}

function applyStage(deps: PipelineDeps, jobId: string, p: Yue2Progress, job: Yue2JobStatus, guess: Guess, prefix: string) {
  const stage = synthStages[p.stage] ?? synthStages[""];
  if (!stage) return;
  const ready = job.stream && job.stream.seconds > 0 ? `, ${formatClock(job.stream.seconds)} ready to play` : "";
  const detail = `${prefix}${stage.detail(p)}${ready}`;
  let [step, total] = stage.step ? stage.step(p) : [0, 0];
  let approx = false;
  if (p.stage === "semantic") {
    const expected = expectedTokens(job, guess);
    if (expected > step) {
      total = expected;
      approx = true;
    }
  }
  deps.progress.stepTo(jobId, stage.phase, detail, step, total, { activity: stage.activity, rate: rateText(p), approx });
}

export function yue2Parallel(deps: Pick<PipelineDeps, "engine" | "settings">) {
  return deps.settings.get().yue2.parallel;
}

export async function claimYue2(deps: PipelineDeps) {
  if (!deps.yue2.isReady()) {
    await deps.yue2.start();
    if (!deps.yue2.isReady()) throw new Error(deps.yue2.status().message || "YuE2 is not running");
  }
}

async function writeLyrics(deps: PipelineDeps, item: QueuedJob, request: Yue2RequestInput, setSongStatus: SetStatus) {
  const jobId = item.job.id;
  for (const songId of item.songIds) setSongStatus(songId, "planning");
  deps.progress.phase(jobId, "compose", "Writing the lyrics");
  const settings = deps.settings.get();
  const result = await deps.assist.lyrics({ prompt: item.plan.caption, styles: "", language: settings.vocalLanguage, current: "", target: "yue2", preset: null });
  request.lyrics = result.lyrics;
  if (result.styles) request.style = result.styles;
  const title = item.plan.title || result.title || titleFrom(result.lyrics, request.style ?? "", "");
  for (const [i, songId] of item.songIds.entries()) {
    const current = deps.songs.get(songId);
    const song = deps.songs.update(songId, { lyrics: result.lyrics, caption: request.style ?? current?.caption ?? "", title: title || current?.title || `Untitled ${i + 1}` });
    if (song) deps.events.emit({ type: "song", song });
  }
}
