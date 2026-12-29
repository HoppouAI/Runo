import { fork } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import type { VoiceModel, VoiceModelPatch, VoiceSetup } from "@runo/shared";
import { userDir } from "../auth/folders";
import { newId, type Db } from "../db/database";
import { VoiceModelsRepo } from "../db/repos/voice-models";
import type { EngineSupervisor } from "../engine/supervisor";
import { rvcReadyHere, voiceSetupHere } from "../engine/voice-ready";
import { missingVoiceFiles } from "../setup/runo-manifest";
import type { VoiceFacts } from "./convert";
import { VoiceFileError } from "./pickle";
import type { ImportJob, ImportNews } from "./worker";

const worker = resolve(import.meta.dirname, "worker.ts");
const maxMs = 3 * 60 * 1000;
export const maxVoices = 100;

function readVoice(job: ImportJob) {
  return new Promise<VoiceFacts>((done, fail) => {
    const child = fork(worker, [], { cwd: resolve(import.meta.dirname, "../.."), execArgv: ["--import", import.meta.resolve("tsx"), "--no-warnings"], stdio: ["ignore", "ignore", "inherit", "ipc"] });
    const timer = setTimeout(() => child.kill("SIGKILL"), maxMs);
    child.once("message", (news: ImportNews) => {
      if ("error" in news) fail(new VoiceFileError(news.error));
      else done(news.facts);
      child.kill("SIGKILL");
    });
    child.once("error", fail);
    child.once("exit", () => {
      clearTimeout(timer);
      fail(new VoiceFileError("That voice file could not be read, it may be damaged"));
    });
    child.send(job);
  });
}

export class VoiceModels {
  private repo: VoiceModelsRepo;
  private line: Promise<unknown> = Promise.resolve();

  constructor(
    db: Db,
    private engine: EngineSupervisor,
  ) {
    this.repo = new VoiceModelsRepo(db);
  }

  setup(): VoiceSetup {
    return this.engine.servers.usable("voice") ? "ready" : voiceSetupHere(this.engine);
  }

  missing() {
    return missingVoiceFiles(this.engine.features());
  }

  rvcProblem() {
    if (rvcReadyHere(this.engine) || this.engine.servers.usable("voice", { rvc: true })) return "";
    return this.engine.features().rvc ? "RVC voices need the RVC content model, get it from the Voice Conversion page or in Settings" : "Your engine is too old for RVC voices, run Setup again to update it";
  }

  list() {
    return this.repo.list().filter((v) => existsSync(this.file(v.id)));
  }

  get(id: string) {
    const voice = this.repo.get(id);
    return voice && existsSync(this.file(id)) ? voice : null;
  }

  file(id: string) {
    return resolve(userDir("voiceModels"), `${id}.gguf`);
  }

  async add(path: string, name: string, replace: string | null = null, index: string | null = null): Promise<VoiceModel> {
    const old = replace ? this.repo.get(replace) : null;
    if (!old && this.repo.list().length >= maxVoices) throw new VoiceFileError(`You can keep ${maxVoices} voices, delete one first`);
    const id = old?.id ?? newId();
    const dest = this.file(id);
    const tmp = `${dest}.part`;
    const turn = this.line.then(() => readVoice({ path, dest: tmp, name, index }));
    this.line = turn.catch(() => undefined);
    try {
      const facts = await turn;
      await rename(tmp, dest);
      if (old) return this.repo.renew(id, { ...facts, bytes: statSync(dest).size });
      return this.repo.add({ ...facts, id, name: facts.name || basename(name, extname(name)).trim().slice(0, 80) || "New voice", bytes: statSync(dest).size });
    } finally {
      await rm(tmp, { force: true });
    }
  }

  update(id: string, patch: VoiceModelPatch) {
    return this.repo.update(id, patch);
  }

  used(id: string) {
    this.repo.used(id);
  }

  async remove(id: string) {
    this.repo.remove(id);
    await rm(this.file(id), { force: true });
  }
}
