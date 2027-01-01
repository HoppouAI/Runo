import { request } from "node:http";
import { rate, type Stereo } from "./measure";
import type { Vectors } from "./search";

type Heard = { models: { name: string; parts: string[]; clips: number[][][] }[] };
const most = 16;
const waitMs = 30_000;

const edge = "runo-effects-listen-part";
const partOf = (name: string, more = "") => `--${edge}\r\ncontent-disposition: form-data; name="${name}"${more}\r\n\r\n`;
const audioPart = partOf("audio", '; filename="audio.f32"');

const mostSpare = 3;
const spare: Buffer<ArrayBuffer>[] = [];
function giveBack(body: Buffer<ArrayBuffer>) {
  spare.unshift(body);
  spare.length = Math.min(spare.length, mostSpare);
}

function formOf(clips: Stereo[], request: object) {
  const frames = clips[0]?.[0].length ?? 0;
  const text = `${partOf("request")}${JSON.stringify(request)}`;
  const past = Buffer.byteLength(`${text}\r\n${audioPart}`) % 4;
  const head = Buffer.from(`${text}${" ".repeat((4 - past) % 4)}\r\n${audioPart}`);
  const tail = Buffer.from(`\r\n--${edge}--\r\n`);
  const bytes = frames * 2 * clips.length * Float32Array.BYTES_PER_ELEMENT;
  const size = head.length + bytes + tail.length;
  const body = spare.find((b) => b.length === size) ?? Buffer.allocUnsafeSlow(size);
  if (spare.includes(body)) spare.splice(spare.indexOf(body), 1);
  head.copy(body);
  tail.copy(body, head.length + bytes);
  const out = new Float32Array(body.buffer, head.length, frames * 2 * clips.length);
  let to = 0;
  for (const [left, right] of clips) {
    for (let i = 0; i < frames; i++, to += 2) {
      out[to] = left[i] as number;
      out[to + 1] = right[i] as number;
    }
  }
  return body;
}

function post(url: string, body: Buffer) {
  return new Promise<Heard>((done, fail) => {
    const req = request(url, { method: "POST", agent: false, signal: AbortSignal.timeout(waitMs), headers: { "content-type": `multipart/form-data; boundary=${edge}`, "content-length": body.length } }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (d: Buffer) => parts.push(d));
      res.on("error", fail);
      res.on("end", () => {
        if (res.statusCode !== 200) return fail(new Error(`The engine could not listen (${res.statusCode})`));
        try {
          done(JSON.parse(Buffer.concat(parts).toString("utf8")) as Heard);
        } catch (err) {
          fail(err);
        }
      });
    });
    req.on("error", fail);
    req.end(body);
  });
}

const notConnected = (err: unknown) => err instanceof Error && "syscall" in err && err.syscall === "connect";

async function send(url: string, body: Buffer) {
  for (let tries = 1; ; tries++) {
    const began = Date.now();
    try {
      return await post(url, body);
    } catch (err) {
      const limit = notConnected(err) ? 10 : 3;
      if (tries >= limit) throw err;
      if (tries > 2) console.error(`${new Date().toISOString()} listening failed on try ${tries} after ${Date.now() - began} ms: ${err instanceof Error ? err.message : err}`);
      await new Promise((go) => setTimeout(go, tries * 100));
    }
  }
}

export async function listenTo(base: string, models: string, clips: Stereo[], keep: boolean): Promise<Vectors[]> {
  const out: Vectors[] = [];
  for (let at = 0; at < clips.length; at += most) {
    const some = clips.slice(at, at + most);
    const body = formOf(some, { clips: some.length, models, keep });
    const { models: heard } = await send(`${base}/studio/effects/listen`, body);
    giveBack(body);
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
