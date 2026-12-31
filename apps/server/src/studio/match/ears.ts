import { rate, type Stereo } from "./measure";
import type { Vectors } from "./search";

type Heard = { models: { name: string; parts: string[]; clips: number[][][] }[] };
const most = 16;
const waitMs = 30_000;

function packed(clips: Stereo[]) {
  const frames = clips[0]?.[0].length ?? 0;
  const out = new Float32Array(frames * 2 * clips.length);
  clips.forEach(([left, right], c) => {
    for (let i = 0; i < frames; i++) {
      out[(c * frames + i) * 2] = left[i] ?? 0;
      out[(c * frames + i) * 2 + 1] = right[i] ?? 0;
    }
  });
  return new Uint8Array(out.buffer);
}

async function send(url: string, form: () => FormData) {
  for (let tries = 1; ; tries++) {
    const began = Date.now();
    try {
      const res = await fetch(url, { method: "POST", body: form(), headers: { connection: "close" }, signal: AbortSignal.timeout(waitMs) });
      if (!res.ok) throw new Error(`The engine could not listen (${res.status})`);
      return (await res.json()) as Heard;
    } catch (err) {
      const cause = err instanceof Error && err.cause instanceof Error ? `, ${err.cause.message}` : "";
      console.error(`${new Date().toISOString()} listening failed on try ${tries} after ${Date.now() - began} ms:${err instanceof Error ? err.message : err}${cause}`);
      if (tries === 3) throw err;
    }
  }
}

export async function listenTo(base: string, models: string, clips: Stereo[], keep: boolean): Promise<Vectors[]> {
  const out: Vectors[] = [];
  for (let at = 0; at < clips.length; at += most) {
    const some = clips.slice(at, at + most);
    const audio = new Blob([packed(some)]);
    const { models: heard } = await send(`${base}/studio/effects/listen`, () => {
      const form = new FormData();
      form.set("request", JSON.stringify({ clips: some.length, models, keep }));
      form.set("audio", audio, "audio.f32");
      return form;
    });
    some.forEach((_, i) => out.push(heard.map((m) => ({ name: m.name, parts: m.parts, clip: m.clips[i] as number[][] }))));
  }
  return out;
}

export const letGo = (base: string) => fetch(`${base}/studio/release`, { method: "POST", signal: AbortSignal.timeout(5000) }).catch(() => undefined);

export function average(list: Vectors[]): Vectors {
  const [first] = list;
  if (!first) return [];
  return first.map((model, m) => ({
    ...model,
    clip: model.clip.map((part, p) => {
      const sum = part.map((_, i) => list.reduce((s, v) => s + (v[m]?.clip[p]?.[i] ?? 0), 0));
      const length = Math.sqrt(sum.reduce((s, x) => s + x * x, 0)) || 1;
      return sum.map((x) => x / length);
    }),
  }));
}

export const clipSeconds = (clip: Stereo) => clip[0].length / rate;
