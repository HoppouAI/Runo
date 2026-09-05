import { rm, writeFile } from "node:fs/promises";
import { AceRequest, type Job, type Song } from "@opensuno/shared";
import type { EventBus } from "../events";
import type { SongsRepo } from "../db/repos/songs";
import type { JobsRepo } from "../db/repos/jobs";
import type { SettingsRepo } from "../db/repos/settings";
import type { EngineSupervisor } from "./supervisor";
import type { ProgressTracker } from "./progress";
import { toMonoMp3, toMp3, toWav48k, wavDuration } from "../audio/ffmpeg";
import { latentDuration, songMp3Path, songVaePath } from "../audio/files";
import { formatLyrics, hasWords, transcribeLyrics, type TranscribeResult } from "../transcribe/gemini";
import { geminiModels } from "../gemini/client";

export type IngestItem = { job: Job; songId: string; sourcePath: string; edit?: { filter: string; bitrate: number } };

export class Ingest {
  private queue: IngestItem[] = [];
  private running = false;

  constructor(
    private engine: EngineSupervisor,
    private events: EventBus,
    private songs: SongsRepo,
    private jobs: JobsRepo,
    private progress: ProgressTracker,
    private settings: SettingsRepo,
  ) {}

  enqueue(item: IngestItem) {
    this.queue.push(item);
    void this.pump();
  }

  private async pump() {
    if (this.running) return;
    const item = this.queue.shift();
    if (!item) return;
    this.running = true;
    try {
      await this.run(item);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.setSong(item.songId, { status: "failed", error: message });
      this.stage(item, "failed", message);
      this.events.toast("error", `${item.edit ? "Could not edit the audio" : "Could not import the audio"}: ${message}`);
    } finally {
      if (!item.edit) await rm(item.sourcePath, { force: true });
      this.progress.end(item.job.id);
      this.running = false;
      void this.pump();
    }
  }

  private async run(item: IngestItem) {
    const { songId, sourcePath, edit } = item;
    this.stage(item, "encode");
    this.progress.begin(item.job, edit ? ["encode", "save"] : ["encode", "analyze", "save"], 1, edit ? "Processing the audio" : "Converting the audio");
    this.setSong(songId, { status: "planning" });
    const [mp3, wav] = await Promise.all([toMp3(sourcePath, edit?.bitrate, edit?.filter), toWav48k(sourcePath, edit?.filter)]);
    await writeFile(songMp3Path(songId), mp3);
    const duration = wavDuration(wav);
    if (duration < 1) throw new Error("The file is shorter than a second");
    if (duration > 600) throw new Error("Audio longer than 10 minutes cannot be used as a source");
    this.setSong(songId, { duration, status: "generating" });
    const transcript = edit ? null : this.startTranscription(item, duration);

    if (!this.engine.isReady()) await this.engine.start();
    if (!this.engine.isReady()) {
      await this.applyTranscript(item, transcript);
      this.setSong(songId, { status: "done", error: "" });
      this.stage(item, "done");
      this.events.toast("info", edit ? "Edited without latents because the engine is not running, so this version cannot be a source yet" : "Audio imported without latents because the engine is not running, start it and import again to use it as a source");
      return;
    }
    this.engine.setBusy(true);
    try {
      const client = this.engine.client;
      this.progress.phase(item.job.id, "encode", "Encoding the audio for the engine");
      const encodeId = await client.submitVae({ audio: wav });
      const encodeStatus = await client.wait(encodeId);
      if (encodeStatus !== "done") throw new Error("The engine could not encode the audio");
      const { body: latent } = await client.resultRaw(encodeId);
      await writeFile(songVaePath(songId), latent);
      this.setSong(songId, { hasLatent: true, duration: latentDuration(latent.length), status: "finishing" });
      if (!edit) {
        this.progress.phase(item.job.id, "analyze", "Listening for lyrics, tempo and key");
        await this.understand(songId, latent);
      }
    } finally {
      this.engine.setBusy(false);
    }
    await this.applyTranscript(item, transcript);
    this.progress.phase(item.job.id, "save", "Saving the song");
    this.setSong(songId, { status: "done", error: "" });
    this.stage(item, "done");
  }

  private startTranscription(item: IngestItem, duration: number): Promise<TranscribeResult> | null {
    const apiKey = this.settings.get().geminiApiKey.trim();
    if (!apiKey) return null;
    const song = this.songs.get(item.songId);
    const pending = toMonoMp3(item.sourcePath).then((audio) => transcribeLyrics({ apiKey, audio, hints: { title: song?.title, duration } }));
    pending.catch(() => undefined);
    return pending;
  }

  private async applyTranscript(item: IngestItem, pending: Promise<TranscribeResult> | null) {
    if (!pending) return;
    this.progress.phase(item.job.id, "analyze", "Transcribing the lyrics with Gemini");
    try {
      const transcript = await pending;
      if (!transcript.instrumental && !hasWords(transcript)) throw new Error("Gemini could not hear any lyrics");
      const patch: Partial<Song> = { lyrics: formatLyrics(transcript), instrumental: transcript.instrumental };
      if (transcript.language) patch.vocalLanguage = transcript.language.slice(0, 8).toLowerCase();
      const known = transcript.song.recognized && transcript.song.title.trim();
      if (known && transcript.confidence !== "low") patch.title = transcript.song.title.trim().slice(0, 120);
      this.setSong(item.songId, patch);
      if (transcript.model !== geminiModels[0]) this.events.toast("info", `Gemini was busy, transcribed the lyrics with ${transcript.model} instead`);
      if (transcript.confidence === "low") this.events.toast("info", "Gemini was not sure about some of the lyrics, give them a look");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.events.toast("error", `Kept the engine lyrics, Gemini transcription failed: ${message}`);
    }
  }

  private async understand(songId: string, latent: Buffer) {
    const client = this.engine.client;
    try {
      const id = await client.submitUnderstand({ srcLatents: latent });
      const status = await client.wait(id);
      if (status !== "done") return;
      const parts = await client.resultParts(id);
      const json = parts.find((p) => p.contentType.startsWith("application/json"));
      if (!json) return;
      const [raw] = JSON.parse(json.body.toString("utf8")) as unknown[];
      const filled = AceRequest.parse(raw);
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
