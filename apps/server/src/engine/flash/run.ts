import { randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { abcSeconds, clipSeed, evenBars, flashKeepLimits, flashReferenceInfluence, flashSamplerInfo, flashVocalRegister, instrumentalScore, melodyOnlyScore, pickReferenceLora, scoreOpening, yue2Files, type FlashRequestInput, type ProgressPhase, type Song, type Yue2JobStatus } from "@runo/shared";
import { toFlac, toMp3, wavDuration, writeFlac } from "../../audio/ffmpeg";
import { currentUserId } from "../../auth/scope";
import { songMasterPath, writeSongFiles } from "../../audio/files";
import { serverDown } from "../client";
import { clipPlace, clipSignal, isDropped } from "../clips";
import type { PipelineDeps, QueuedJob } from "../pipeline";
import { readCachedAbc, transcribeSong } from "../yue2/abc";
import { sectionsBetween, type BarTime } from "../yue2/reference";
import { claimYue2, flashTokenizerModel, transcribeDetail } from "../yue2/run";
import { mashupSource } from "../yue2/mashup";
import { abcMetadata } from "../yue2/mapping";
import { titleFrom } from "../plan";
import type { RemoteServer } from "../servers";
import type { FlashClient, FlashTracks } from "./client";
import { expectedLength, planCover, planTogether, shortestCover, steerLength, steerPlan } from "./cover-plan";
import { mashupTurn, priorPlan, priorTurn } from "./remix";
import { retuneScore, scoreBpm } from "./retune";
import { hearSinger } from "./singer";
import { originalTempo, scoreTempo } from "./tempo";
import { flashInstalled } from "../../setup/flash-manifest";
import { resolveYue2Model, yue2ModelInstalled } from "../../setup/yue2-manifest";
import { joinKept, keptAudio, keptLead, keptPrefix, latentRows, songLatent, songTokens, spliceReplaced, type FlashHear, type Kept } from "./keep";
import { flashRenderReference, renderReference, renderReferenceSeconds, soundReference } from "./reference";

type SetStatus = (songId: string, status: Song["status"], error?: string) => void;

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function skipScore(request: FlashRequestInput) {
  request.abc = false;
  if (request.prior_guidance) request.prior_stages = "music";
}

export async function runFlash(deps: PipelineDeps, item: QueuedJob, signal: AbortSignal, setSongStatus: SetStatus, server: RemoteServer | null = null) {
  const { plan, songIds } = item;
  if (!plan.flash) throw new Error("This job has no Flash request");
  const jobId = item.job.id;
  const source = item.request.audio?.source.songId ? deps.songs.get(item.request.audio.source.songId) : null;
  const cover = plan.kind === "cover" && !!source;
  const steps: ProgressPhase[] = cover || plan.flashKeep ? ["analyze", "compose", "render", "save"] : ["compose", "render", "save"];
  deps.progress.begin(item.job, steps, songIds.length, server ? `Sending it to ${server.name()}` : deps.flash.isReady() ? "" : "Starting ACE Music Flash");
  if (plan.needsLyrics) {
    await writeLyrics(deps, item, setSongStatus);
    plan.needsLyrics = false;
  }
  const request = { ...plan.flash };
  const mashupIds = plan.extras?.mashup_song_ids ?? [];
  let layout: { abc: string; measures: BarTime[] } = { abc: "", measures: [] };
  if (mashupIds.length && !request.score) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    await claimYue2(deps);
    const songs = mashupIds.map((id) => deps.songs.get(id)).filter((s): s is Song => !!s);
    const [a, b] = songs;
    if (!a || !b) throw new Error("One of the mashup songs is gone, pick the two songs again");
    const opts = { mode: "full" as const, signal, say: (detail: string) => deps.progress.phase(jobId, "analyze", detail), stage: (p: Yue2JobStatus["progress"]) => transcribeDetail[p.stage] ?? "Transcribing the melody" };
    const first = await mashupSource(deps, deps.yue2.client, a, "First song", opts);
    const second = await mashupSource(deps, deps.yue2.client, b, "Second song", opts);
    deps.progress.phase(jobId, "analyze", "Trading sections between the songs");
    const built = mashupTurn(a, first, b, second);
    if (!request.lyrics.trim()) {
      request.lyrics = built.lyrics;
      for (const songId of songIds) {
        const song = deps.songs.update(songId, { lyrics: request.lyrics, instrumental: request.lyrics === "[Instrumental]" });
        if (song) deps.events.emit({ type: "song", song });
      }
    }
    const silent = request.lyrics.trim() === "[Instrumental]";
    const [last, ...before] = built.turns.map((t) => priorTurn(silent ? { ...t, lyrics: "[Instrumental]", score: instrumentalScore(t.score) } : t, request.caption, String(plan.base.vocal_language ?? ""))).reverse();
    if (before.length) request.priors = before;
    request.prior_caption = last!.caption;
    request.prior_lyrics = !built.spliced || plan.extras?.remix_lyrics ? last!.lyrics : request.lyrics;
    request.prior_plan = last!.plan;
    request.prior_score = last!.score;
    if (plan.extras?.remix_no_score) skipScore(request);
  } else if (cover && source && !request.score && !plan.extras?.reference_cover) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    deps.progress.phase(jobId, "analyze", "Transcribing the melody");
    await claimYue2(deps);
    const transcription = await transcribeSong(deps.yue2.client, source.id, { mode: "full", signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Transcribing the melody") });
    request.score = plan.extras?.even_bars ? evenBars(transcription.abc).abc : transcription.abc;
    layout = { abc: transcription.abc, measures: transcription.playback?.measures ?? [] };
  } else if (cover) deps.progress.phase(jobId, "analyze", plan.extras?.score_origin === "source" ? "Using the score this song was made from" : "Using your edited score");
  if (!layout.abc) layout = { abc: request.score ?? "", measures: [] };
  if (request.score && plan.extras?.score_origin === "supplied" && (cover || mashupIds.length > 0) && (await keptKey(request.score, source))) request.score = flashVocalRegister(request.score).abc;
  if (cover && plan.instrumental && request.score && plan.extras?.score_origin !== "supplied") request.score = instrumentalScore(request.score);
  if (cover && plan.extras?.melody_only && request.score) request.score = melodyOnlyScore(request.score);
  if (cover && source && !mashupIds.length && !plan.extras?.remix && !request.init_noise && request.score && (request.bpm || request.keyscale)) {
    const was = scoreBpm(request.score);
    request.score = retuneScore(request.score, request.bpm ?? 0, request.keyscale ?? "");
    if (request.bpm && was > 0 && !request.duration && source.duration > 0) request.duration = Math.round((source.duration * was) / request.bpm);
  }
  if (cover && source && plan.extras?.remix && request.score) {
    const language = String(plan.base.vocal_language ?? "");
    if (plan.extras.original_bpm) request.bpm = scoreTempo(request.score) || undefined;
    request.prior_score = request.score;
    request.prior_lyrics = plan.extras.remix_lyrics ? (source.instrumental ? "[Instrumental]" : source.lyrics.trim() || request.lyrics) : request.lyrics;
    request.prior_plan = priorPlan(request.score, request.caption, source.duration, source.instrumental ? "zxx" : /^[a-z]{2}$/.test(language) ? language : "en");
    delete request.score;
    if (plan.extras.remix_no_score) skipScore(request);
  }
  const opening = cover && plan.extras?.score_rewrite && request.score ? scoreOpening(request.score) : "";
  if (opening && request.score) {
    request.score_start = opening;
    request.reference = request.score.trim();
    delete request.score;
    delete request.reference_guidance;
    delete request.reference_lyrics;
  }
  const client = server ? server.flash : deps.flash.client;
  let hearing: Promise<FlashHear | undefined> | null = null;
  const flashHear = () =>
    (hearing ??= (async () => {
      if (!deps.settings.get().flash.audiotok) return undefined;
      if (!server) {
        const installed = flashInstalled();
        if (!installed.audiotok || !installed.encoder) return undefined;
        await claimFlash(deps);
      }
      const props = await client.props(signal).catch(() => null);
      return props?.audiotok && props.encoder ? { client, version: props.audiotok_version } : undefined;
    })());
  let heard: number[] = [];
  if (cover && source && plan.extras?.reference_cover) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    if (plan.extras.original_bpm) request.bpm = (await originalTempo(deps, jobId, source, signal)) || undefined;
    deps.progress.phase(jobId, "analyze", "Listening to the song");
    heard = await songTokens(deps, source, (detail) => deps.progress.phase(jobId, "analyze", detail), signal, await flashHear());
    if (!heard.length) throw new Error("Flash could not hear the source song, try again with Use Score on");
  } else if (cover && source && request.reference_guidance) {
    const model = flashTokenizerModel(deps);
    const hear = await flashHear();
    if (model || hear) {
      const sound = await soundReference(deps, jobId, source, layout.abc, layout.measures, model ?? "", signal, hear);
      heard = sound.tokens;
      if (sound.vocalFree) delete request.reference_lyrics;
    }
    if (!heard.length) delete request.reference_guidance;
    const { referenceSeconds, referenceHide } = deps.settings.get().flash;
    if (heard.length && referenceSeconds === 0 && referenceHide) request.reference_hide = referenceHide;
  }
  const say = (detail: string) => deps.progress.stepTo(jobId, "analyze", detail, 0, 0, { activity: "Preparing" });
  const hasEncoder = () => (server ? server.flash.props().then((p) => p.encoder, () => false) : Promise.resolve(flashInstalled().encoder));
  let kept: Kept | null = null;
  if (plan.flashKeep) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    const encoder = await hasEncoder();
    kept = await keptAudio(deps, jobId, plan.flashKeep, signal, !!request.reference_guidance, encoder, encoder ? await flashHear() : undefined);
    heard = kept.reference;
    delete request.reference_hide;
    if (!heard.length) delete request.reference_guidance;
    if (kept.add > 0) request.duration = Math.round((kept.end - kept.start + kept.add) * 100) / 100;
    if (kept.mode === "replace") {
      request.duration = kept.end;
      request.stream = false;
    }
    if (kept.mode === "sample") {
      const sampled = deps.songs.get(kept.songId);
      if (!sampled) throw new Error("The song to sample is gone, pick it again");
      deps.progress.phase(jobId, "analyze", "Transcribing the sample");
      await claimYue2(deps);
      const t = await transcribeSong(deps.yue2.client, sampled.id, { mode: "full", signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Transcribing the sample") });
      const part = sectionsBetween(t.abc, t.playback?.measures ?? [], kept.start, kept.end) ?? { abc: t.abc, seconds: sampled.duration };
      const language = String(plan.base.vocal_language ?? "");
      request.prior_caption = request.caption;
      request.prior_lyrics = kept.lyrics.trim() || "[Instrumental]";
      request.prior_plan = priorPlan(part.abc, request.caption, part.seconds, sampled.instrumental ? "zxx" : /^[a-z]{2}$/.test(language) ? language : "en");
      request.prior_score = part.abc;
      kept = null;
    } else if (kept.lyrics && request.lyrics.trim() !== "[Instrumental]") request.lyrics = `${kept.lyrics}\n\n${request.lyrics}`.trim();
  }
  let singer: number[] = [];
  if (cover && source && plan.extras?.remix_singer && request.prior_score) {
    const spoken = String(plan.base.vocal_language ?? "");
    const encoder = await hasEncoder();
    const kin = await hearSinger(deps, jobId, source, request, layout, /^[a-z]{2}$/.test(spoken) ? spoken : "en", signal, encoder, encoder ? await flashHear() : undefined);
    if (kin) {
      Object.assign(request, kin.turn);
      singer = kin.tokens;
    } else console.warn(`flash could not find a sung part to keep the singer of ${source.title}`);
  }
  const past = singer.length ? { prior_music: singer } : {};
  if (!server) await claimFlash(deps);
  const lmModel = server ? server.flashModel() : deps.flash.lmModel();
  const keptPart: Partial<FlashRequestInput> = kept ? await keptPrefix(kept, client, say, signal) : {};
  const coverNotes = cover
    ? {
        use_score: !plan.extras?.reference_cover,
        ...(plan.extras?.melody_only ? { melody_only: true } : {}),
        ...(request.prior_score ? { remix: true, remix_weight: request.prior_guidance ?? 1, remix_lyrics: !!plan.extras?.remix_lyrics, ...(plan.extras?.remix_singer ? { remix_singer: singer.length > 0 } : {}) } : {}),
        ...(plan.extras?.score_rewrite ? { score_rewrite: true } : {}),
      }
    : {};
  if (cover && source && request.init_noise !== undefined) {
    if (await hasEncoder()) {
      const latent = await songLatent(source.id, client, say, signal);
      keptPart.init_latent = latentRows(latent, 0, Math.min(Math.floor(latent.length / 512), Math.round((request.duration ?? source.duration) * 25)));
    } else delete request.init_noise;
  }
  if (deps.settings.get().flash.yue2Render && !kept && !keptPart.init_latent && !request.suffix_tokens && !request.prefix_tokens) {
    if (!server) await claimYue2(deps).catch(() => undefined);
    if (server?.yue2Render() || (await client.props(signal).then((p) => p.yue2_renderer, () => false))) {
      const s = deps.settings.get();
      request.renderer = "yue2";
      delete request.dit_lora;
      delete request.dit_lora_scale;
      request.yue2 = {
        tags: request.caption,
        steps: s.yue2.steps,
        ...(s.yue2.solver !== "midpoint" ? { solver: s.yue2.solver } : {}),
        ...(server ? {} : { model: resolveYue2Model(s.modelQuality, s.yue2.backbone), vae: s.yue2.vae === "legacy" && yue2ModelInstalled(yue2Files.vaeLegacy) ? yue2Files.vaeLegacy : yue2Files.vae }),
      };
      if (cover && source && request.reference_guidance && heard.length && s.flash.renderReference !== false) {
        const seconds = renderReferenceSeconds(flashReferenceInfluence(request.reference_guidance) * 100);
        const ref = await renderReference(deps, jobId, source, layout.abc, layout.measures, seconds, signal).catch((err: unknown) => {
          if (signal.aborted) throw err;
          console.warn(`renderer clip skipped: ${err instanceof Error ? err.message : String(err)}`);
          return null;
        });
        if (ref) Object.assign(request.yue2, { ref_tokens: ref.tokens, ref_latents: ref.latents });
      }
    }
  }
  const bitrate = deps.settings.get().mp3Bitrate;
  const fixed = typeof request.seed === "number" ? request.seed : null;
  const saves: Promise<{ songId: string; wav: Buffer } | null>[] = [];
  const props = await client.props(signal).catch(() => null);
  if (request.dit_lora && props && !props.dit_lora) throw new Error("This Flash engine is too old for DiT LoRAs, update the engine from Setup or drop the DiT LoRA");
  if (request.loops && request.loops !== 2 && props && !props.max_loops) throw new Error("This Flash engine is too old to change Loops, update the engine from Setup or set Loops to 2");
  const { renderHears } = deps.settings.get().flash;
  if (cover && source && !kept && renderHears && props?.render_reference && request.reference_guidance && heard.length && request.renderer !== "yue2" && !keptPart.init_latent) {
    const hear = await flashHear();
    const ref =
      hear &&
      (await flashRenderReference(deps, jobId, source, renderHears, hear, signal).catch((err: unknown) => {
        if (signal.aborted) throw err;
        console.warn(`flash renderer clip skipped: ${errorText(err)}`);
        return null;
      }));
    if (ref) Object.assign(keptPart, { render_reference_tokens: ref.tokens, render_reference_latent: ref.latents });
  }
  const parallel = props?.parallel ?? 1;
  if (request.sampler === "er_sde" && !props?.samplers.includes("er_sde")) Object.assign(request, { sampler: flashSamplerInfo.ab3.engine, steps: flashSamplerInfo.ab3.steps });
  const { coverLora } = deps.settings.get().flash;
  const hearsClip = cover && !plan.extras?.reference_cover && !!request.reference_guidance && heard.length > 0;
  const ownLora = hearsClip && !request.lora && coverLora ? pickReferenceLora(props?.loras ?? []) : "";
  const together = songIds.length > 1 && parallel > 1;
  const plans = planTogether(together ? songIds.length : 1);
  if (!server && parallel > 1) deps.flash.holdSlots(jobId, clipPlace(songIds, "").clips);
  const offset = !kept ? 0 : kept.mode === "voice" ? -flashKeepLimits.join : kept.end - kept.start - flashKeepLimits.join;
  const running = new Set<number>();
  let shown = -1;
  const makeClip = async (i: number, songId: string) => {
    if (isDropped(songId)) return plans.arrive(i);
    const seed = fixed !== null ? clipSeed(fixed, i) : randomInt(1, 2 ** 31 - 1);
    const place = () => clipPlace(songIds, songId);
    const prefix = () => (place().clips > 1 ? `Clip ${place().clip} of ${place().clips}: ` : "");
    const stop = clipSignal(item, [songId], signal);
    setSongStatus(songId, "generating");
    running.add(i);
    const report = (job: Yue2JobStatus | null) => {
      if (Math.min(...running) !== i) {
        const s = stageOf(job, prefix(), offset);
        deps.progress.side(jobId, songId, s.detail, { status: "running", phase: s.phase, step: s.step, total: s.total });
        return;
      }
      if (shown !== i) {
        shown = i;
        deps.progress.side(jobId, songId, "", null);
        deps.progress.clip(jobId, place().clip, `${prefix()}Planning the song`, songId);
      }
      if (job) applyStage(deps, jobId, job, prefix(), offset);
    };
    report(null);
    const sing = async (ask: FlashRequestInput) => {
      const id = await client.submit({ ...ask, seed, ...(heard.length ? { reference_tokens: heard } : {}), ...past, ...keptPart });
      const feed = ask.stream ? streamFeed(deps, client, songId, id, kept) : null;
      const end = await client
        .wait(id, {
          signal: stop,
          onProgress: (job) => {
            report(job);
            feed?.plan(job, ask.duration ?? 0);
            feed?.pull(job.stream?.chunks ?? 0);
          },
        })
        .catch(async (err: unknown) => {
          if (isDropped(songId)) return { status: "cancelled", error: "" };
          await feed?.close(false);
          throw err;
        });
      await feed?.close(end.status === "done" && !isDropped(songId));
      return { ...end, id, ask };
    };
    const withLora = { lora: ownLora, lora_scale: 1 };
    const writePlan = async (lora: boolean) => {
      if (stop.aborted) return null;
      const id = await client.submit({ ...request, ...(lora ? withLora : {}), seed, reference_tokens: heard, ...past, plan_only: true, stream: false });
      const end = await client.wait(id, { signal: stop, onProgress: report });
      return end.status === "done" ? (await client.result(id)).result : null;
    };
    const steers = cover && !!source && !kept && !request.duration && !request.plan;
    const planned = async (from: Song): Promise<FlashRequestInput> => {
      const expected = expectedLength(from, request);
      if (!ownLora) {
        const steered = steerPlan((await writePlan(false))?.plan ?? "", expected);
        return steered ? { ...request, plan: steered } : request;
      }
      const pins = await planCover(async (lora) => (await writePlan(lora))?.metadata ?? null, request.duration ? 0 : shortestCover(from, request.lyrics));
      if (pins?.duration && steers) pins.duration = steerLength(pins.duration, expected);
      return pins ? { ...request, ...pins, ...withLora } : request;
    };
    const start = async () => {
      if (!source || !(ownLora || steers)) return sing(request);
      const ask = await planned(source).finally(() => plans.arrive(i));
      await plans.wait(stop);
      if (stop.aborted) return { status: "cancelled", error: "", id: "", ask: request };
      return sing(ask);
    };
    const { status, error, id, ask } = await start()
      .then((made) => (ownLora && made.status === "failed" && /plan failed/.test(made.error) && !isDropped(songId) ? sing(request) : made))
      .finally(() => {
        running.delete(i);
        deps.progress.side(jobId, songId, "", null);
        deps.flash.freeSlot(jobId);
      });
    if (isDropped(songId)) return;
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : error || "Flash could not make the song, check its log");
    const tracks = await client.result(id);
    setSongStatus(songId, "finishing");
    if (kept) {
      tracks.audio = kept.mode === "replace" ? await spliceReplaced(kept, tracks.audio, tracks.result.audio_offset, tracks.result.gain_db) : await joinKept(kept, tracks.audio);
      tracks.result.audio_seconds = wavDuration(tracks.audio);
      if (kept.mode === "voice") tracks.codes = tracks.codes.slice(kept.tokens.length);
    }
    const helped = !!ownLora && !!ask.lora;
    saves.push(saveSong(deps, songId, { ...request, seed, ...(helped ? withLora : {}) }, tracks, bitrate, setSongStatus, opening ? "planned" : request.abc === false ? "none" : String(plan.extras?.score_origin ?? ""), lmModel, { ...coverNotes, ...(helped ? { reference_lora: true } : {}) }));
  };
  const errors: unknown[] = [];
  const tryClip = (i: number, songId: string) =>
    makeClip(i, songId)
      .catch((error: unknown) => {
        if (signal.aborted || (server && serverDown(error))) throw error;
        errors.push(error);
        setSongStatus(songId, "failed", errorText(error));
      })
      .finally(() => plans.arrive(i));
  if (together) await Promise.all(songIds.map((songId, i) => tryClip(i, songId)));
  else for (const [i, songId] of songIds.entries()) await tryClip(i, songId);
  if (errors.length && !saves.length) throw errors[0];
  if (errors.length) deps.events.toast("error", errorText(errors[0]), `${errors.length} of ${songIds.length} songs failed`);
  deps.progress.phase(jobId, "save", songIds.length > 1 ? "Encoding the last song" : "Encoding the song");
  return (await Promise.all(saves)).filter((s) => s !== null);
}

export async function claimFlash(deps: PipelineDeps) {
  if (!deps.flash.isReady()) {
    await deps.flash.start();
    if (!deps.flash.isReady()) throw new Error(deps.flash.status().message || "ACE Music Flash is not running");
  }
}

function stageOf(job: Yue2JobStatus | null, prefix: string, lead = 0) {
  const p = job?.progress ?? { stage: "", done: 0, total: 0, rate: 0 };
  const rate = p.rate > 0 ? `${Math.round(p.rate)} tok/s` : "";
  const ready = job?.stream && job.stream.seconds > 0 ? `, ${formatClock(Math.max(0, job.stream.seconds + lead))} ready to play` : "";
  const secs = (n: number) => Math.round(n / 25);
  if (job?.status === "queued") return { phase: "compose" as const, detail: `${prefix}Waiting for the engine${job.position ? `, number ${job.position} in line` : ""}`, step: 0, total: 0, activity: "Waiting for the engine", rate: "", unit: "", approx: false };
  if (p.stage === "plan" || p.stage === "") return { phase: "compose" as const, detail: `${prefix}Planning the song${rate ? `, ${rate}` : ""}`, step: p.done, total: 0, activity: "Planning", rate, unit: "tokens", approx: true };
  if (p.stage === "abc") return { phase: "compose" as const, detail: `${prefix}Writing the score, ${p.done} tokens${rate ? `, ${rate}` : ""}`, step: p.done, total: 0, activity: "Writing the score", rate, unit: "tokens", approx: true };
  if (p.stage === "music") return { phase: "render" as const, detail: `${prefix}Composing, ${formatClock(p.done / 25)} of music so far${ready}`, step: p.done, total: p.total, activity: "Composing", rate, unit: "tokens", approx: true };
  if (p.stage === "render" && p.total > 0) {
    const speed = p.rate > 0 ? `${(p.rate / 25).toFixed(1)}x realtime` : "";
    return { phase: "render" as const, detail: `${prefix}Rendering, ${formatClock(p.done / 25)} of ${formatClock(p.total / 25)}${speed ? `, ${speed}` : ""}`, step: secs(p.done), total: secs(p.total), activity: "Rendering", rate: speed, unit: "seconds", approx: false };
  }
  return { phase: "render" as const, detail: `${prefix}Rendering the audio${ready}`, step: 0, total: 0, activity: "Rendering", rate: "", unit: "", approx: false };
}

function applyStage(deps: PipelineDeps, jobId: string, job: Yue2JobStatus, prefix: string, lead = 0) {
  const s = stageOf(job, prefix, lead);
  deps.progress.stepTo(jobId, s.phase, s.detail, s.step, s.total, { activity: s.activity, rate: s.rate, approx: s.approx, unit: s.unit });
}

async function keptKey(score: string, source: Song | null | undefined) {
  if (!source) return true;
  const original = (await readCachedAbc(source.id, "full")) ?? (await readCachedAbc(source.id, "melody"));
  const key = (abc: string) => /^K:\s*(.*)$/m.exec(abc)?.[1]?.trim() ?? "";
  return !original?.abc || key(original.abc) === key(score);
}

function streamFeed(deps: PipelineDeps, client: FlashClient, songId: string, engineJob: string, kept: Kept | null = null) {
  const { streams } = deps.flash;
  deps.events.emit({ type: "songStream", stream: streams.start(songId, currentUserId()) });
  let fetched = 0;
  let seconds = 0;
  const publish = async (wav: Buffer) => {
    const flac = await toFlac(wav);
    seconds += wavDuration(wav);
    const stream = streams.add(songId, flac, Math.round(seconds * 100) / 100);
    if (stream) deps.events.emit({ type: "songStream", stream });
  };
  const lead = keptLead(kept);
  let chain: Promise<void> = lead ? lead.then(publish).catch(() => undefined) : Promise.resolve();
  const pull = (chunks: number) => {
    chain = chain
      .then(async () => {
        while (fetched < chunks) {
          const wav = await client.chunk(engineJob, fetched);
          const first = fetched === 0 && kept && wavDuration(wav) > flashKeepLimits.join + 0.5;
          fetched += 1;
          await publish(first ? await joinKept(kept, wav, true).catch(() => wav) : wav);
        }
      })
      .catch(() => undefined);
  };
  let told = false;
  const plan = ({ abc, progress }: Yue2JobStatus, wanted: number) => {
    if (kept || (progress.stage !== "music" && progress.stage !== "render")) return;
    const length = Math.round((wanted || (abc && abcSeconds(abc)) || 0) * 100) / 100;
    if (told || (!length && !abc)) return;
    told = true;
    const stream = streams.planned(songId, { ...(abc ? abcMetadata(abc) : { bpm: 0, keyscale: "", timesignature: "" }), seconds: length });
    if (stream) deps.events.emit({ type: "songStream", stream });
  };
  return {
    pull,
    plan,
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

async function saveSong(deps: PipelineDeps, songId: string, request: NonNullable<QueuedJob["plan"]["flash"]>, tracks: FlashTracks, bitrate: number, setSongStatus: SetStatus, origin: string, lmModel: string, notes: Record<string, unknown>) {
  try {
    const r = tracks.result;
    const abc = r.abc || request.score || "";
    const meta = abc ? abcMetadata(abc) : { bpm: 0, keyscale: "", timesignature: "" };
    const bpm = meta.bpm || Number(r.metadata.bpm);
    const mp3 = await toMp3(tracks.audio, bitrate);
    if (isDropped(songId)) return null;
    await writeSongFiles(songId, mp3, null);
    await writeFlac(tracks.audio, songMasterPath(songId));
    const duration = r.audio_seconds || wavDuration(tracks.audio);
    const rewritten = request.keep_caption ? "" : r.caption.trim();
    if (isDropped(songId)) return null;
    const song = deps.songs.update(songId, {
      status: "done",
      error: "",
      ...(rewritten ? { caption: rewritten } : {}),
      duration: Math.round(duration * 100) / 100,
      bpm: Math.round(bpm) || 0,
      keyscale: r.metadata.keyscale || meta.keyscale,
      timesignature: r.metadata.timesignature || meta.timesignature,
      seed: r.seed,
      hasLatent: false,
      requestJson: JSON.stringify({ ...request, abc, score_first: request.abc !== false, score_origin: origin || (request.score ? "supplied" : request.abc === false ? "none" : "planned"), plan: r.plan, flash_caption: r.caption, language: r.language, lm_model: lmModel, renderer: r.renderer, ...notes }),
    });
    if (song) deps.events.emit({ type: "song", song });
    if (tracks.codes.length) await writeFile(`${songMasterPath(songId)}.codes.json`, JSON.stringify(tracks.codes)).catch(() => undefined);
    return { songId, wav: tracks.audio };
  } catch (err) {
    setSongStatus(songId, "failed", err instanceof Error ? err.message : "Could not save the song");
    return null;
  }
}

async function writeLyrics(deps: PipelineDeps, item: QueuedJob, setSongStatus: SetStatus) {
  const jobId = item.job.id;
  const request = item.plan.flash;
  if (!request) return;
  for (const songId of item.songIds) setSongStatus(songId, "planning");
  deps.progress.phase(jobId, "compose", "Writing the lyrics");
  const settings = deps.settings.get();
  const result = await deps.assist.lyrics({ prompt: item.plan.caption, styles: request.caption, language: settings.vocalLanguage, current: "", target: "flash", preset: null });
  request.lyrics = result.lyrics;
  if (!request.caption.trim() && result.styles) request.caption = result.styles;
  const title = item.plan.title || result.title || titleFrom(result.lyrics, request.caption, "");
  for (const [i, songId] of item.songIds.entries()) {
    const current = deps.songs.get(songId);
    const song = deps.songs.update(songId, { lyrics: result.lyrics, caption: request.caption || current?.caption || "", title: title || current?.title || `Untitled ${i + 1}` });
    if (song) deps.events.emit({ type: "song", song });
  }
}
