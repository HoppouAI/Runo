import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export type WhisperSegment = { start: string; end: string; text: string };

type WorkerResult = { ok: true; segments: WhisperSegment[] } | { ok: false; error: string };

const timeoutMs = 15 * 60 * 1000;

const running = new Set<Promise<unknown>>();

export function runWhisper(input: {
  audioPath: string;
  modelPath: string;
  vadModelPath?: string;
  useGpu?: boolean;
  signal?: AbortSignal;
}): Promise<WhisperSegment[]> {
  const task = launch(input);
  running.add(task);
  void task.catch(() => undefined).then(() => running.delete(task));
  return task;
}

export async function whisperIdle(): Promise<void> {
  while (running.size > 0) await Promise.allSettled([...running]);
}

function launch(input: {
  audioPath: string;
  modelPath: string;
  vadModelPath?: string;
  useGpu?: boolean;
  signal?: AbortSignal;
}): Promise<WhisperSegment[]> {
  const workerPath = join(dirname(fileURLToPath(import.meta.url)), "whisper-worker.mjs");
  const env = { ...process.env };
  if (process.platform === "linux") {
    const existing = process.env.LD_LIBRARY_PATH?.trim();
    env.LD_LIBRARY_PATH = existing ? `${whisperAddonDir()}:${existing}` : whisperAddonDir();
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [workerPath], { env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    const onAbort = () => child.kill("SIGKILL");
    input.signal?.addEventListener("abort", onAbort, { once: true });
    const finish = (err: Error | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      input.signal?.removeEventListener("abort", onAbort);
      if (err) {
        reject(err);
        return;
      }
      const parsed = parseWorkerResult(stdout);
      if (!parsed) reject(new Error(`The transcription worker failed${stderr ? `: ${stderr.trim().slice(0, 300)}` : ""}`));
      else if (parsed.ok) resolve(parsed.segments);
      else reject(new Error(parsed.error));
    };
    child.on("error", finish);
    child.on("close", () => finish(null));
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(
      JSON.stringify({
        audioPath: input.audioPath,
        modelPath: input.modelPath,
        vadModelPath: input.vadModelPath,
        useGpu: input.useGpu ?? true,
        vad: Boolean(input.vadModelPath),
      }),
    );
  });
}

function parseWorkerResult(stdout: string): WorkerResult | null {
  const lines = stdout.split("\n").filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(lines[i] ?? "") as WorkerResult;
      if (typeof parsed === "object" && parsed !== null && "ok" in parsed) return parsed;
    } catch {}
  }
  return null;
}

export function whisperAddonDir() {
  const require = createRequire(import.meta.url);
  const main = require.resolve("@kutalia/whisper-node-addon");
  return join(dirname(main), "..", `${process.platform}-${process.arch}`);
}