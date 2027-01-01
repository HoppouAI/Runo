import { rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { AceRequest, captionWriter, geminiOnlyImports, geminiTranscribeModels, lyricsSearchReady, type Job, type MasterIntensity, type MasterStyle, type ProgressPhase, type QueueLane, type ResolvedTranscribeProvider, type Settings, type Song, type User } from "@runo/shared";
import { currentUser, runAs } from "../auth/scope";
import type { AceClient } from "./client";
import type { QueueEta, Workload } from "./queue-eta";
import type { EventBus } from "../events";
import type { SongsRepo } from "../db/repos/songs";
import type { JobsRepo } from "../db/repos/jobs";
import type { SettingsRepo } from "../db/repos/settings";
import type { EngineSupervisor } from "./supervisor";
import type { ProgressTracker } from "./progress";
import type { LocalLlama } from "../assist/local";
import { f32ToFloatWavFile, loudnessFilter, toF32Mono16k, toF32Pcm48k, toMonoMp3, toMp3, toWav16k, toWav48k, wavDuration, writeFlac } from "../audio/ffmpeg";
import { latentDuration, songMasterPath, songMp3Path, songSourcePath, songVaePath } from "../audio/files";
import { masterFilter } from "../audio/master";
import { matchSong } from "../audio/match";
import { paths } from "../config";
import { localTranscribe } from "../transcribe/local";
import { lyricsListener, qwenTranscribe } from "../transcribe/qwen";
import { openaiTranscribe, whisperServerTranscribe } from "../transcribe/remote";
import { formatLyrics, hasWords, recognizedTitle, transcribeLyrics, type TranscribeResult } from "../transcribe/gemini";
import { describeAudio } from "../transcribe/caption";
import { flashCanDescribe, flashDescribe, styleWriter } from "./flash/describe";
import { aceListenReady } from "../setup/manifest";
import { songFeel } from "../transcribe/feel";
import type { Yue2Supervisor } from "./yue2/supervisor";
import type { FlashSupervisor } from "./flash/supervisor";
import { researchLyrics } from "../transcribe/research";
import { researchNote, researchTranscriptSchema } from "../transcribe/research-prompt";
import { cleanupDownload, downloadAudio, ensureYtdlp } from "../youtube/ytdlp";

export type IngestItem = { job: Job; songId: string; sourcePath?: string; edit?: { filter: string; bitrate: number; master?: { style: MasterStyle; intensity: MasterIntensity; sourceId: string; reference?: Song }; dehiss?: number }; youtube?: { url: string }; mono?: Promise<Buffer>; owner?: User; skipAnalysis?: boolean; seconds?: number; reencode?: boolean; normalize?: boolean };

const youtubeDir = (songId: string) => resolve(paths.tmp, `youtube-${songId}`);

export class Ingest {
  onFailed: (label: string, message: string) => void = () => undefined;
  private queue: IngestItem[] = [];
  private running = false;
  private current: { item: IngestItem; startedAt: number } | null = null;

  constructor(
    private engine: EngineSupervisor,
    private events: EventBus,
    private songs: SongsRepo,
    private jobs: JobsRepo,
    private progress: ProgressTracker,
    private settings: SettingsRepo,
    private local: LocalLlama,
    private eta: QueueEta,
    private onQueue: () => void,
    private yue2: Yue2Supervisor,
    private flash: FlashSupervisor,
  ) {}

  private async removeHiss(input: string, strength: number, dest: string) {
    if (!this.flash.isReady()) await this.flash.start();
    if (!this.flash.isReady()) throw new Error(this.flash.status().message || "ACE Music Flash is not running");
    await f32ToFloatWavFile(await this.flash.client.dehiss(await toF32Pcm48k(input), strength), dest);
    return dest;
  }

  private workload(item: IngestItem): Workload {
    const s = this.settings.server();
    const light = !!item.edit || !!item.skipAnalysis || !!item.reencode;
    const phases: ProgressPhase[] = light ? ["encode", "save"] : ["encode", "analyze", "save"];
    const kind = item.reencode ? "reencode" : item.youtube ? "youtube" : item.edit ? "edit" : "upload";
    const seconds = item.seconds ?? 0;
    return { phases, kind, model: "import", lm: "", vae: s.vaeModel || "default", analyzer: `${lyricsListener(s)}+${captionWriter(s)}${geminiOnlyImports(s) ? "+only" : ""}`, steps: 0, clips: 1, seconds, sourceSeconds: seconds };
  }

  snapshot(): QueueLane {
    const r = this.current;
    const phases = r ? this.eta.phases(this.workload(r.item)) : [];
    return {
      running: r ? { jobId: r.item.job.id, estimate: phases.reduce((t, p) => t + p.estimate, 0), elapsed: (Date.now() - r.startedAt) / 1000, phases, where: "" } : null,
      also: [],
      waiting: this.queue.map((q) => ({ jobId: q.job.id, estimate: this.eta.estimate(this.workload(q)) })),
    };
  }

  enqueue(item: IngestItem) {
    item.owner ??= currentUser() ?? undefined;
    if (item.owner) this.events.own(item.job.id, item.owner.id);
    this.queue.push(item);
    this.onQueue();
    void this.pump();
  }

  private async pump() {
    if (this.running) return;
    const item = this.queue.shift();
    if (!item) return;
    this.running = true;
    this.current = { item, startedAt: Date.now() };
    this.onQueue();
    await (item.owner ? runAs(item.owner, () => this.process(item)) : this.process(item));
  }

  private async process(item: IngestItem) {
    try {
      await this.run(item);
      this.eta.record(this.workload(item), this.progress.durations(item.job.id), item.seconds ?? 0);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.setSong(item.songId, item.reencode ? { status: "done", error: "" } : { status: "failed", error: message });
      this.stage(item, "failed", message);
      this.onFailed(item.job.label, message);
      this.events.toast("error", `${item.reencode ? "Could not re-encode the audio, the old encoding is kept" : item.edit ? "Could not edit the audio" : "Could not import the audio"}: ${message}`);
    } finally {
      if (item.youtube) await cleanupDownload(youtubeDir(item.songId));
      else if (!item.edit && !item.reencode && item.sourcePath) await rm(item.sourcePath, { force: true });
      this.progress.end(item.job.id);
      this.running = false;
      this.current = null;
      this.onQueue();
      void this.pump();
    }
  }

  private async reencode(item: IngestItem) {
    const { songId } = item;
    this.stage(item, "encode");
    this.progress.begin(item.job, ["encode", "save"], 1, "Reading the audio");
    this.setSong(songId, { status: "generating", jobId: item.job.id });
    const wav = await toWav48k(item.sourcePath as string);
    const latent = await this.encodeAudio(item, wav);
    if (!latent) throw new Error("The engine is not running");
    const temp = `${songVaePath(songId)}.tmp`;
    await writeFile(temp, latent);
    await rename(temp, songVaePath(songId));
    this.setSong(songId, { hasLatent: true, status: "done", error: "" });
    this.stage(item, "done");
  }

  private async onMain<T>(work: (client: AceClient) => Promise<T>): Promise<T | null> {
    if (!this.engine.canEncode()) return null;
    if (!this.engine.isReady()) await this.engine.start();
    if (!this.engine.isReady()) return null;
    this.engine.setBusy(true);
    try {
      return await work(this.engine.client);
    } finally {
      this.engine.setBusy(false);
    }
  }

  private encodeAudio(item: IngestItem, wav: Buffer) {
    const servers = this.engine.servers;
    const encode = async (client: AceClient) => {
      const id = await client.submitVae({ audio: wav });
      const status = await client.wait(id, { onProgress: (s) => this.progress.engine(item.job.id, s) });
      if (status !== "done") throw new Error("The engine could not encode the audio");
      return (await client.resultRaw(id)).body;
    };
    this.progress.phase(item.job.id, "encode", servers.usable("encode") ? `Encoding the audio${servers.on("encode")}` : "Encoding the audio for the engine");
    return servers.use<Buffer | null>("encode", {}, encode, () => this.onMain(encode));
  }

  private async run(item: IngestItem) {
    if (item.reencode) return this.reencode(item);
    const { songId, edit } = item;
    const light = !!edit || !!item.skipAnalysis;
    let sourcePath = item.sourcePath ?? "";
    if (item.youtube) {
      this.stage(item, "encode");
      this.progress.begin(item.job, ["encode", "analyze", "save"], 1, "Looking up the video");
      this.setSong(songId, { status: "planning" });
      const report = (ratio: number, detail: string) => this.progress.stepTo(item.job.id, "encode", detail, Math.round(ratio * 100), 100);
      try {
        await ensureYtdlp(report);
        const downloaded = await downloadAudio(item.youtube.url, youtubeDir(songId), report);
        sourcePath = downloaded.path;
        item.sourcePath = downloaded.path;
      } catch (err) {
        await cleanupDownload(youtubeDir(songId));
        throw err;
      }
    }
    this.stage(item, "encode");
    this.progress.begin(item.job, light ? ["encode", "save"] : ["encode", "analyze", "save"], 1, edit ? "Processing the audio" : "Converting the audio");
    this.setSong(songId, { status: "planning" });
    if (item.normalize) this.progress.phase(item.job.id, "encode", "Measuring the loudness");
    const level = item.normalize ? await loudnessFilter(sourcePath) : "";
    const master = edit?.master;
    if (master) this.progress.phase(item.job.id, "encode", master.style === "match" ? `Matching it to ${master.reference?.title ?? "the other song"}` : "Mastering the song");
    if (master?.style === "match" && master.reference) sourcePath = await matchSong(master.sourceId, sourcePath, master.reference.id, songSourcePath(master.reference.id));
    const dehissed = edit?.dehiss ? resolve(paths.tmp, `dehiss-${songId}.wav`) : "";
    if (edit?.dehiss) {
      this.progress.phase(item.job.id, "encode", "Removing the hiss");
      sourcePath = await this.removeHiss(sourcePath, edit.dehiss, dehissed);
    }
    const mastered = master && master.style !== "match" ? await masterFilter(sourcePath, master.style, master.intensity) : "";
    const filter = [edit?.filter, mastered, level].filter(Boolean).join(",") || undefined;
    const [mp3, wav] = await Promise.all([toMp3(sourcePath, edit?.bitrate, filter), toWav48k(sourcePath, filter)]);
    await writeFile(songMp3Path(songId), mp3);
    if (master || /\.(wav|flac|aiff?)$/i.test(sourcePath)) await writeFlac(wav, songMasterPath(songId));
    if (dehissed) await rm(dehissed, { force: true });
    const duration = wavDuration(wav);
    if (duration < 1) throw new Error("The file is shorter than a second");
    if (duration > 600) throw new Error("Audio longer than 10 minutes cannot be used as a source");
    this.setSong(songId, { duration, status: "generating" });
    item.seconds = duration;
    this.onQueue();
    const provider = light ? null : lyricsListener(this.settings.get());
    const ahead = provider && provider !== "engine" && provider !== "qwen" ? this.startTranscription(item, duration, provider) : null;
    const transcript = () => (provider === "qwen" ? this.startTranscription(item, duration, provider) : ahead);
    const measures = !light && !geminiOnlyImports(this.settings.get());
    const early = light || measures ? null : this.startCaption(item, duration);
    const caption = () => early ?? (light ? null : this.startCaption(item, duration));

    const latent = await this.encodeAudio(item, wav);
    if (!latent) {
      await this.applyCaption(item, caption());
      await this.applyTranscript(item, transcript(), provider);
      if (!light) await this.applyFlash(item);
      this.setSong(songId, { status: "done", error: "" });
      this.stage(item, "done");
      this.events.toast("info", edit ? "Edited without latents because the engine is not running, so this version cannot be a source yet" : "Audio imported without latents because the engine is not running, start it and import again to use it as a source");
      return;
    }
    await writeFile(songVaePath(songId), latent);
    this.setSong(songId, { hasLatent: true, duration: latentDuration(latent.length), status: "finishing" });
    if (measures) {
      this.progress.phase(item.job.id, "analyze", `Listening for lyrics, tempo and key${this.engine.servers.on("analyze")}`);
      await this.understand(songId, latent, item.job.id);
    }
    await this.applyCaption(item, caption());
    await this.applyTranscript(item, transcript(), provider);
    await this.applyFlash(item);
    this.progress.phase(item.job.id, "save", "Saving the song");
    this.setSong(songId, { status: "done", error: "" });
    this.stage(item, "done");
  }

  private startTranscription(item: IngestItem, duration: number, provider: Exclude<ResolvedTranscribeProvider, "engine">): Promise<TranscribeResult> {
    const settings = this.settings.get();
    const song = this.songs.get(item.songId);
    const hints = { title: song?.title, duration, caption: song?.caption };
    let pending: Promise<TranscribeResult>;
    if (provider === "whisper") pending = this.transcribeWithWhisper(item, settings, hints);
    else if (provider === "qwen") pending = toF32Mono16k(item.sourcePath as string).then((pcm) => qwenTranscribe({ settings, pcm, title: song?.title ?? "" }));
    else if (provider === "openai") pending = this.mono(item).then((audio) => openaiTranscribe({ settings, local: this.local, audio, hints }));
    else pending = this.transcribeWithGemini(item, settings, hints);
    pending.catch(() => undefined);
    return pending;
  }

  private mono(item: IngestItem): Promise<Buffer> {
    item.mono ??= toMonoMp3(item.sourcePath as string);
    return item.mono;
  }

  private async transcribeWithGemini(item: IngestItem, settings: Settings, hints: { title?: string; duration?: number; caption?: string }): Promise<TranscribeResult> {
    const apiKey = settings.geminiApiKey.trim();
    const research = lyricsSearchReady(settings);
    const audio = await this.mono(item);
    const extra = research ? { schema: researchTranscriptSchema, note: researchNote } : {};
    const models = geminiTranscribeModels(settings);
    const first = await transcribeLyrics({ apiKey, audio, hints, models, ...extra });
    if (!research) return first;
    const outcome = await researchLyrics({
      apiKey,
      baseUrl: settings.searxngUrl,
      sources: settings.lyricsSearchSources,
      audio,
      first,
      fileName: hints.title ?? "",
      hints: { title: hints.title, duration: hints.duration },
      onStage: (detail) => this.progress.phase(item.job.id, "analyze", detail),
      models,
    });
    if (outcome.note) this.events.toast("info", `Lyric lookup: ${outcome.note}`);
    return outcome.transcript;
  }

  private startCaption(item: IngestItem, duration: number): Promise<{ caption: string; model: string }> | null {
    const settings = this.settings.get();
    if (captionWriter(settings) !== "gemini") return null;
    const song = this.songs.get(item.songId);
    const pending = Promise.all([this.mono(item), song ? songFeel(song, this.yue2) : null]).then(([audio, feel]) =>
      describeAudio({ apiKey: settings.geminiApiKey.trim(), audio, hints: { title: song?.title, duration, ...(feel ?? {}) } }),
    );
    pending.catch(() => undefined);
    return pending;
  }

  private async applyCaption(item: IngestItem, pending: Promise<{ caption: string; model: string }> | null) {
    if (!pending) return;
    this.progress.phase(item.job.id, "analyze", "Describing the sound with Gemini");
    try {
      const { caption } = await pending;
      if (caption) this.setSong(item.songId, { caption });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.events.toast("error", geminiOnlyImports(this.settings.get()) ? `No style description was added, Gemini could not describe the sound: ${message}` : `Kept the engine description, Gemini could not describe the sound: ${message}`);
    }
  }

  private async applyFlash(item: IngestItem) {
    const settings = this.settings.get();
    const song = this.songs.get(item.songId);
    if (!song || styleWriter(settings, this.canListen()) !== "flash" || !flashCanDescribe(settings)) return;
    this.progress.phase(item.job.id, "analyze", "Describing the sound with Flash");
    try {
      const said = await flashDescribe(this.flash, song, (detail) => this.progress.phase(item.job.id, "analyze", detail), new AbortController().signal);
      const patch: Partial<Song> = {};
      if (said.caption) patch.caption = said.caption;
      if (said.bpm) patch.bpm = said.bpm;
      if (said.keyscale) patch.keyscale = said.keyscale;
      if (said.timesignature) patch.timesignature = said.timesignature;
      if (said.language && !song.vocalLanguage && !song.instrumental) patch.vocalLanguage = said.language;
      this.setSong(item.songId, patch);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.events.toast("error", `Kept the engine description, Flash could not describe the sound: ${message}`);
    }
  }

  private async transcribeWithWhisper(item: IngestItem, settings: Settings, hints: { title?: string; duration?: number; caption?: string }): Promise<TranscribeResult> {
    const wav = await toWav16k(item.sourcePath as string);
    if (settings.whisperMode === "server") {
      return whisperServerTranscribe({ settings, local: this.local, audio: wav, hints });
    }
    const audioPath = resolve(paths.tmp, `whisper-${item.songId}-${Date.now()}.wav`);
    await writeFile(audioPath, wav);
    try {
      return await localTranscribe({ audioPath, hints, settings, local: this.local });
    } finally {
      await rm(audioPath, { force: true });
    }
  }

  private async applyTranscript(item: IngestItem, pending: Promise<TranscribeResult> | null, provider: ResolvedTranscribeProvider | null) {
    if (!pending) return;
    const label = provider === "qwen" ? "Qwen3-ASR" : provider === "whisper" ? "Whisper" : provider === "openai" ? "OpenAI" : "Gemini";
    this.progress.phase(item.job.id, "analyze", `Transcribing the lyrics with ${label}`);
    try {
      const transcript = await pending;
      if (!transcript.instrumental && !hasWords(transcript)) throw new Error(`${label} could not hear any lyrics`);
      const patch: Partial<Song> = { lyrics: formatLyrics(transcript), instrumental: transcript.instrumental };
      if (transcript.language) patch.vocalLanguage = transcript.language.slice(0, 8).toLowerCase();
      const known = recognizedTitle(transcript);
      if (known) patch.title = known;
      this.setSong(item.songId, patch);
      if (provider === "gemini" && transcript.model !== geminiTranscribeModels(this.settings.get())[0]) this.events.toast("info", `Gemini was busy, transcribed the lyrics with ${transcript.model} instead`);
      if (transcript.source) this.events.toast("info", `Checked the lyrics against the sheet on ${transcript.source}`);
      if (transcript.confidence === "low") {
        this.events.toast("info", provider === "gemini" ? "Gemini was not sure about some of the lyrics, give them a look" : "The transcription was not sure about some of the lyrics, give them a look");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.events.toast("error", geminiOnlyImports(this.settings.get()) ? `No lyrics were added, ${label} transcription failed: ${message}` : `Kept the engine lyrics, ${label} transcription failed: ${message}`);
    }
  }

  canListen() {
    return aceListenReady() || this.engine.servers.usable("analyze");
  }

  listen(latent: Buffer, signal?: AbortSignal, jobId?: string) {
    const work = async (client: AceClient) => {
      const lm = client === this.engine.client ? this.engine.customLm() : null;
      const id = await client.submitUnderstand({ srcLatents: latent }, lm ? { lm_model: lm } : {});
      const status = await client.wait(id, { signal, onProgress: jobId ? (s) => this.progress.engine(jobId, s) : undefined });
      if (status !== "done") throw new Error("The engine could not listen to the song");
      const parts = await client.resultParts(id);
      const json = parts.find((p) => p.contentType.startsWith("application/json"));
      if (!json) throw new Error("The engine sent back no details");
      const [raw] = JSON.parse(json.body.toString("utf8")) as unknown[];
      return AceRequest.parse(raw);
    };
    return this.engine.servers.use("analyze", {}, work, () => this.onMain(work));
  }

  private async understand(songId: string, latent: Buffer, jobId: string) {
    try {
      const filled = await this.listen(latent, undefined, jobId);
      if (!filled) return;
      const current = this.songs.get(songId);
      this.setSong(songId, {
        caption: filled.caption || current?.caption || "",
        lyrics: filled.lyrics,
        instrumental: /^\s*\[instrumental\]\s*$/i.test(filled.lyrics),
        bpm: filled.bpm,
        keyscale: filled.keyscale,
        timesignature: filled.timesignature,
        vocalLanguage: filled.vocal_language,
      });
    } catch {
      return;
    }
  }

  private setSong(songId: string, patch: Partial<Song>) {
    const song = this.songs.update(songId, patch);
    if (song) this.events.emit({ type: "song", song });
  }

  private stage(item: IngestItem, stage: Job["stage"], error = "") {
    const job = this.jobs.setStage(item.job.id, stage, error);
    if (job) this.events.emit({ type: "job", job });
  }
}