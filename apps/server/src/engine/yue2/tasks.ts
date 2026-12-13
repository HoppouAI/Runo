import { randomInt, randomUUID } from "node:crypto";
import type { User, Yue2PlanBody, Yue2ScoreMode, Yue2Task } from "@runo/shared";
import { currentUser, currentUserId, runAs } from "../../auth/scope";
import { resolveYue2Model } from "../../setup/yue2-manifest";
import type { Pipeline, PipelineDeps } from "../pipeline";
import type { Yue2Progress } from "./client";
import { transcribeSong } from "./abc";
import { claimYue2, transcribeDetail } from "./run";
import { claimFlash } from "../flash/run";

type Entry = { task: Yue2Task; owner: string; abort: AbortController; finishedAt: number };
type Work = (deps: PipelineDeps, signal: AbortSignal, detail: (text: string) => void) => Promise<string>;

const keepMs = 30 * 60 * 1000;
const active = (task: Yue2Task) => task.state === "queued" || task.state === "running";

export class ScoreTasks {
  private tasks = new Map<string, Entry>();

  constructor(private pipeline: Pipeline) {}

  get(id: string) {
    const entry = this.tasks.get(id);
    return entry && entry.owner === currentUserId() ? entry.task : null;
  }

  activeTranscribe(songId: string, mode: Yue2ScoreMode) {
    for (const entry of this.tasks.values()) {
      if (entry.owner === currentUserId() && entry.task.kind === "transcribe" && entry.task.songId === songId && entry.task.mode === mode && active(entry.task)) return entry.task;
    }
    return null;
  }

  cancel(id: string) {
    const entry = this.tasks.get(id);
    if (!entry || entry.owner !== currentUserId() || !active(entry.task)) return false;
    entry.abort.abort();
    if (entry.task.state === "queued") this.settle(entry, "cancelled", "", "Cancelled");
    return true;
  }

  plan(body: Yue2PlanBody) {
    const lyrics = body.instrumental || !body.lyrics.trim() ? "[Instrumental]" : body.lyrics;
    if (body.engine === "flash") {
      return this.start({ kind: "plan", songId: null, mode: null }, async (deps, signal, detail) => {
        await claimFlash(deps);
        const client = deps.flash.client;
        const id = await client.submit({
          caption: deps.flash.captionFor(body.style),
          lyrics,
          abc: true,
          music: false,
          stream: false,
          seed: body.seed ?? randomInt(1, 2 ** 31 - 1),
          ...(body.duration > 0 ? { duration: body.duration } : {}),
          ...(body.bpm > 0 ? { bpm: body.bpm } : {}),
          ...(body.keyscale ? { keyscale: body.keyscale } : {}),
          ...(body.timesignature ? { timesignature: body.timesignature } : {}),
        });
        const { status, error } = await client.wait(id, { signal, onProgress: (job) => detail(flashPlanDetail(job.progress)) });
        if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : error || "Flash could not write the score, check its log");
        const result = await client.result(id);
        if (!result.result.abc.trim()) throw new Error("Flash finished without writing a score, try again");
        return result.result.abc.trim();
      });
    }
    return this.start({ kind: "plan", songId: null, mode: null }, async (deps, signal, detail) => {
      await claimYue2(deps);
      const client = deps.yue2.client;
      const model = resolveYue2Model(deps.settings.get().modelQuality, deps.settings.get().yue2.backbone);
      const seed = body.seed ?? randomInt(1, 2 ** 31 - 1);
      const id = await client.submitPlan({ style: body.style, lyrics, cot: body.cot, seed, model });
      const { status, error } = await client.wait(id, { signal, onProgress: (p) => detail(planDetail(p)) });
      if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : error || "YuE2 could not write the score, check its log");
      const result = await client.resultPlan(id);
      if (!result.plan.abc.trim()) throw new Error("YuE2 finished without writing a score, try again");
      return result.plan.abc;
    });
  }

  transcribe(songId: string, mode: Yue2ScoreMode, force: boolean) {
    const running = this.activeTranscribe(songId, mode);
    if (running) return running;
    return this.start({ kind: "transcribe", songId, mode }, async (deps, signal, detail) => {
      await claimYue2(deps);
      const result = await transcribeSong(deps.yue2.client, songId, { mode, force, signal, onProgress: (p) => detail(transcribeDetail[p.stage] ?? "Writing down the melody") });
      return result.abc;
    });
  }

  private start(info: Pick<Yue2Task, "kind" | "songId" | "mode">, work: Work) {
    this.prune();
    const owner = currentUser();
    const task: Yue2Task = { id: randomUUID(), state: "queued", detail: "Waiting for the engine", abc: "", error: "", ...info };
    const entry: Entry = { task, owner: currentUserId(), abort: new AbortController(), finishedAt: 0 };
    this.tasks.set(task.id, entry);
    const run = (deps: PipelineDeps) => {
      if (entry.abort.signal.aborted) return Promise.resolve();
      entry.task = { ...entry.task, state: "running", detail: "Starting YuE2" };
      return work(deps, entry.abort.signal, (detail) => {
        entry.task = { ...entry.task, detail };
      }).then(
        (abc) => this.settle(entry, "done", abc, ""),
        (err: unknown) => this.settle(entry, entry.abort.signal.aborted ? "cancelled" : "failed", "", err instanceof Error ? err.message : String(err)),
      );
    };
    void this.pipeline.exclusive((deps) => (owner ? runAs(owner as User, () => run(deps)) : run(deps)));
    return task;
  }

  private settle(entry: Entry, state: Yue2Task["state"], abc: string, error: string) {
    if (!active(entry.task)) return;
    entry.task = { ...entry.task, state, abc, error: state === "cancelled" ? "Cancelled" : error, detail: "" };
    entry.finishedAt = Date.now();
  }

  private prune() {
    const cutoff = Date.now() - keepMs;
    for (const [id, entry] of this.tasks) if (entry.finishedAt && entry.finishedAt < cutoff) this.tasks.delete(id);
  }
}

function flashPlanDetail(p: { stage: string; done: number; rate: number }) {
  if (p.stage === "abc") return `Writing the score, ${p.done} tokens${p.rate > 0 ? `, ${Math.round(p.rate)} tok/s` : ""}`;
  return p.stage === "plan" ? "Planning the song" : "Loading Flash";
}

function planDetail(p: Yue2Progress) {
  return p.stage === "abc" ? `Writing the score, ${p.done} tokens${p.rate > 0 ? `, ${Math.round(p.rate)} tok/s` : ""}` : "Loading the model";
}
