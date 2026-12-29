import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { constants, setPriority } from "node:os";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { voicePresetInfo, voiceBatch, type VoiceKind, type VoicePreset, type VoiceTrainingServer, type VoiceTrainSettings } from "@runo/shared";
import { paths } from "../config";
import { trainerEnv, trainerModels, trainerPython } from "./toolkit";

export type TrainEvent =
  | { event: "start"; steps: number; card: { name: string } }
  | { event: "progress"; stage: "send" | "download" | "prepare" | "setup" | "train" | "finish"; step: number; total: number; percent: number; seconds_left?: number | null; epoch?: number; ms_per_step?: number | null; memory?: { used_mb?: number; card_total_mb?: number } }
  | { event: "dataset"; seconds: number; rate?: number }
  | { event: "eval"; step: number; raw_score: number | null; score?: number | null; kept_step?: number; verdict?: string; steps_without_gain?: number; patience?: number }
  | { event: "warning"; code: string; message: string }
  | { event: "waiting"; message: string }
  | { event: "error"; code: string; message: string }
  | { event: "result"; status: "finished" | "stopped_early" | "stopped"; reason: string; voice_pth: string | null; voice_step: number; steps_done: number; can_resume: boolean; improved?: boolean | null };

export type TrainResult = Extract<TrainEvent, { event: "result" }>;

export type Trainer = { stop: () => void; kill: () => void };
export type TrainSpec = { kind: VoiceKind; preset: VoicePreset; settings: VoiceTrainSettings; speaker: number };

export class TrainerFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const graceMs = 90_000;

export function trainArgs(name: string, audio: string, work: string, request: TrainSpec, server: VoiceTrainingServer, base: string) {
  const s = request.settings;
  const preset = voicePresetInfo[request.preset];
  const rvc = request.kind === "rvc";
  const args = ["-m", rvc ? "rvc_trainer" : "hsvc_trainer", "train", audio, `--name=${name}`, "--work", work, "--models", trainerModels, "--cache", resolve(work, "cache"), "--preset", request.preset, "--steps", String(s.steps || preset.steps), "--patience", String(preset.patience), "--batch-size", String(s.batch || voiceBatch[request.kind]), "--lr-scale", String(s.speed), "--stdin-control"];
  if (rvc) args.push("--zip", "--pretrained", s.pretrained, "--pretrained-folder", paths.rvcBases, "--rate", s.rate ? String(s.rate) : "auto");
  else args.push("--no-gguf");
  if (base) args.push("--from-voice", base, "--from-speaker", String(request.speaker));
  if (s.seed >= 0) args.push("--seed", String(s.seed));
  if (!s.autoStop) args.push("--no-early-stop");
  if (server.card >= 0) args.push("--gpu", String(server.card));
  if (server.ignoreMinMemory) args.push("--ignore-min-memory");
  return args;
}

const nearSeconds = 30;

export function nearlyDone(e: TrainEvent, before: boolean) {
  if (e.event !== "progress") return before;
  return e.stage === "finish" || (e.stage === "train" && typeof e.seconds_left === "number" && e.seconds_left < nearSeconds);
}

export class TrainerRun implements Trainer {
  static running = 0;
  private child: ReturnType<typeof spawn> | null = null;
  private timer: NodeJS.Timeout | undefined;

  start(args: string[], work: string, onEvent: (event: TrainEvent) => void): Promise<TrainResult> {
    mkdirSync(work, { recursive: true });
    return new Promise((done, fail) => {
      const child = spawn(trainerPython, args, { cwd: work, env: trainerEnv(), windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
      this.child = child;
      TrainerRun.running++;
      if (child.pid) {
        try {
          setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          onEvent({ event: "warning", code: "priority", message: "" });
        }
      }
      let result: TrainResult | null = null;
      let failure: TrainerFailure | null = null;
      let err = "";
      const lines = createInterface({ input: child.stdout as NodeJS.ReadableStream });
      lines.on("line", (line) => {
        let event: TrainEvent;
        try {
          event = JSON.parse(line) as TrainEvent;
        } catch {
          return;
        }
        if (event.event === "result") result = event;
        else if (event.event === "error") failure = new TrainerFailure(event.code, event.message);
        else onEvent(event);
      });
      child.stdin?.on("error", () => undefined);
      child.stderr?.on("data", (d: Buffer) => (err = (err + d.toString("utf8")).slice(-4000)));
      child.on("error", (e) => {
        this.done();
        fail(new TrainerFailure("internal", `The trainer could not start: ${e.message}`));
      });
      child.on("close", (code) => {
        this.done();
        if (result) return done(result);
        if (!failure) console.error(`voice trainer ended with ${code}\n${err}`);
        fail(failure ?? new TrainerFailure("gone", "The trainer closed before it was done"));
      });
    });
  }

  private done() {
    clearTimeout(this.timer);
    if (this.child) TrainerRun.running--;
    this.child = null;
  }

  stop() {
    const child = this.child;
    if (!child || this.timer) return;
    child.stdin?.write("stop\n");
    this.timer = setTimeout(() => child.kill("SIGKILL"), graceMs);
  }

  kill() {
    this.child?.kill("SIGKILL");
  }
}
