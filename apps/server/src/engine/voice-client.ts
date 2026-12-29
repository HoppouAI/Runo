import { request } from "node:http";

export type VoiceCall = { file: string; shared: string; device?: string; pitch: number; index: number; breath: number; protect: number; loudness: number; speaker: number; seed: number };

const stages: Record<string, [number, number]> = { loading: [0, 0.05], pitch: [0.05, 0.15], listening: [0.15, 0.3], singing: [0.3, 1] };

function send(url: string, pcm: Buffer, call: VoiceCall, signal: AbortSignal) {
  const edge = `runo-${crypto.randomUUID()}`;
  const head = Buffer.from(`--${edge}\r\nContent-Disposition: form-data; name="request"\r\n\r\n${JSON.stringify({ ...call, rate: 48000, channels: 1, format: "f32" })}\r\n--${edge}\r\nContent-Disposition: form-data; name="audio"; filename="audio.f32"\r\nContent-Type: application/octet-stream\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${edge}--\r\n`);
  return new Promise<{ status: number; body: Buffer }>((done, fail) => {
    const req = request(url, { method: "POST", signal, headers: { "content-type": `multipart/form-data; boundary=${edge}`, "content-length": head.length + pcm.length + tail.length } }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (d: Buffer) => parts.push(d));
      res.on("error", fail);
      res.on("end", () => done({ status: res.statusCode ?? 0, body: Buffer.concat(parts) }));
    });
    req.on("error", fail);
    req.write(head);
    req.write(pcm);
    req.end(tail);
  });
}

function problem(status: number, body: Buffer) {
  try {
    const { error } = JSON.parse(body.toString("utf8")) as { error?: string };
    if (error && /memory|alloc/i.test(error)) return "The GPU ran out of memory converting that voice, close other things using it and try again";
    if (error) return `The voice could not be converted: ${error}`;
  } catch {
    if (status === 404) return "Your engine is too old for voice conversion, run Setup again to update it";
  }
  return "The voice could not be converted, check the engine logs";
}

export function convertProgress(ask: () => Promise<Response>, onProgress: (done: number) => void) {
  let asking = false;
  const poll = setInterval(() => {
    if (asking) return;
    asking = true;
    ask()
      .then((res) => res.json() as Promise<{ job?: { stage: string; progress: number } }>)
      .then(({ job }) => {
        const span = job && stages[job.stage];
        if (span) onProgress(span[0] + (span[1] - span[0]) * Math.min(1, Math.max(0, job.progress)));
      })
      .catch(() => undefined)
      .finally(() => (asking = false));
  }, 400);
  return () => clearInterval(poll);
}

export async function convertVoice(base: string, pcm: Buffer, call: VoiceCall, signal: AbortSignal, onProgress: (done: number) => void) {
  const stop = convertProgress(() => fetch(`${base}/voice/status`, { signal: AbortSignal.timeout(3000) }), onProgress);
  try {
    const { status, body } = await send(`${base}/voice/convert`, pcm, call, signal);
    if (status !== 200) throw new Error(problem(status, body));
    return body;
  } catch (err) {
    if (signal.aborted) throw new Error("Cancelled");
    if ((err as { code?: string }).code) throw new Error("The engine stopped while it was converting, check the engine logs");
    throw err;
  } finally {
    stop();
  }
}
