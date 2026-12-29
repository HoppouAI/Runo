import { f32ToWav, wavToF32 } from "../audio/ffmpeg";
import type { AceClient } from "./client";
import { needsModelList, sepEngineRequest, type SeparationPlan } from "./separate";
import type { SeparationHelpers } from "./separation-job";

export const floats = (b: Buffer) => (b.byteOffset % 4 ? new Float32Array(new Uint8Array(b).buffer, 0, b.length >> 2) : new Float32Array(b.buffer, b.byteOffset, b.length >> 2));
export const bytes = (f: Float32Array) => Buffer.from(f.buffer, f.byteOffset, f.byteLength);

type Needs = Pick<SeparationHelpers, "engine" | "settings" | "ensureEngine">;

export async function pullStem(h: Needs, plan: SeparationPlan, full: Float32Array, signal: AbortSignal, onProgress: (done: number) => void) {
  const wav = await f32ToWav(bytes(full));
  const passes = plan.steps.length;
  const on = async (client: AceClient) => {
    const have = needsModelList(plan) ? (await client.props(signal)).models.sep : [];
    const id = await client.submitSeparate(wav, sepEngineRequest(plan, have, { fast: h.settings.server().stems.fast }));
    const status = await client.wait(id, {
      signal,
      onProgress: (s) => {
        const pass = Number(/^(\d+)\//.exec(s.detail ?? "")?.[1] ?? 1);
        if (s.phase === "separate") onProgress((pass - 1 + (s.total ? (s.step ?? 0) / s.total : 0)) / passes);
      },
    });
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The vocals could not be pulled out, check the engine logs");
    const part = (await client.resultParts(id)).find((p) => p.name === plan.outputs[0]?.track);
    if (!part) throw new Error("The engine did not return the vocals");
    return floats(await wavToF32(Buffer.from(part.body)));
  };
  return h.engine.servers.use("stems", { sep: plan.models }, on, async () => {
    await h.ensureEngine();
    return on(h.engine.client);
  });
}
