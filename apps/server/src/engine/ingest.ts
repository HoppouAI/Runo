import { rm, writeFile } from "node:fs/promises";
import { AceRequest, type Job, type Song } from "@opensuno/shared";
import type { EventBus } from "../events";
import type { SongsRepo } from "../db/repos/songs";
import type { JobsRepo } from "../db/repos/jobs";
import type { EngineSupervisor } from "./supervisor";
import type { ProgressTracker } from "./progress";
import { toMp3, toWav48k, wavDuration } from "../audio/ffmpeg";
import { latentDuration, songMp3Path, songVaePath } from "../audio/files";

export type IngestItem = { job: Job; songId: string; sourcePath: string };

export class Ingest {
  private queue: IngestItem[] = [];
  private running = false;

  constructor(
    private engine: EngineSupervisor,
    private events: EventBus,
    private songs: SongsRepo,
    private jobs: JobsRepo,
    private progress: ProgressTracker,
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
      this.events.toast("error", `Could not import the audio: ${message}`);
    } finally {
      await rm(item.sourcePath, { force: true });
      this.progress.end(item.job.id);
      this.running = false;
      void this.pump();
    }
  }

  private async run(item: IngestItem) {
    const { songId, sourcePath } = item;
    this.stage(item, "encode");
    this.progress.begin(item.job, ["encode", "analyze", "save"], 1, "Converting the audio");
    this.setSong(songId, { status: "planning" });
    const [mp3, wav] = await Promise.all([toMp3(sourcePath), toWav48k(sourcePath)]);
    await writeFile(songMp3Path(songId), mp3);
    const duration = wavDuration(wav);
    if (duration < 1) throw new Error("The file is shorter than a second");
    if (duration > 600) throw new Error("Audio longer than 10 minutes cannot be used as a source");
    this.setSong(songId, { duration, status: "generating" });

    if (!this.engine.isReady()) await this.engine.start();
    if (!this.engine.isReady()) {
      this.setSong(songId, { status: "done", error: "" });
      this.stage(item, "done");
      this.events.toast("info", "Audio imported without latents because the engine is not running, start it and import again to use it as a source");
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
      this.progress.phase(item.job.id, "analyze", "Listening for lyrics, tempo and key");
      await this.understand(songId, latent);
    } finally {
      this.engine.setBusy(false);
    }
    this.progress.phase(item.job.id, "save", "Saving the song");
    this.setSong(songId, { status: "done", error: "" });
    this.stage(item, "done");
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
