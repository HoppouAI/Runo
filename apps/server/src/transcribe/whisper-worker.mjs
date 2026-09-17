import { readFileSync } from "node:fs";
import whisper from "@kutalia/whisper-node-addon";

const request = JSON.parse(readFileSync(0, "utf8"));
try {
  const result = await whisper.transcribe({
    fname_inp: request.audioPath,
    model: request.modelPath,
    use_gpu: request.useGpu,
    no_prints: true,
    max_len: request.maxLen ?? 50,
    vad: Boolean(request.vadModelPath),
    vad_model: request.vadModelPath,
  });
  const rows = Array.isArray(result.transcription) ? result.transcription : [];
  const segments = rows
    .map((row) =>
      Array.isArray(row)
        ? { start: String(row[0] ?? ""), end: String(row[1] ?? ""), text: String(row[2] ?? "").trim() }
        : { start: "", end: "", text: String(row).trim() },
    )
    .filter((segment) => segment.text.length > 0);
  process.stdout.write(`${JSON.stringify({ ok: true, segments })}\n`);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stdout.write(`${JSON.stringify({ ok: false, error: message })}\n`);
}