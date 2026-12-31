import { f32ToWav, wavToF32 } from "../audio/ffmpeg";
import type { AceClient } from "./client";
import { needsModelList, onlyRemoves, sepEngineRequest, type SeparationPlan, type SplitCare } from "./separate";
import { bytes, floats } from "./floats";
import type { SeparationHelpers } from "./separation-job";
import { cachedStem, keepStem, stemKey, type Pulled } from "./stem-cache";

const mostTaken = 0.7;

export function level(x: Float32Array) {
  let sum = 0;
  for (const v of x) sum += v * v;
  return Math.sqrt(sum / Math.max(1, x.length));
}

const ateTheVoice = (plan: SeparationPlan, dry: Float32Array, wet: Float32Array) => dry !== wet && plan.models.includes("dereverb") && level(dry) < level(wet) * mostTaken;

type Needs = Pick<SeparationHelpers, "engine" | "settings" | "ensureEngine">;

export async function pullStem(h: Needs, plan: SeparationPlan, full: Float32Array, signal: AbortSignal, onProgress: (done: number) => void, keep = false): Promise<Pulled> {
  const { fast, quality } = h.settings.server().stems;
  const care = { fast: fast || onlyRemoves(plan), quality };
  const key = stemKey(plan, full, care);
  const had = await cachedStem(key, plan, full);
  if (had) return had;
  const made = await splitStem(h, plan, full, care, signal, onProgress);
  if (keep) void keepStem(key, plan, made).catch((err: unknown) => console.error("could not keep the split vocals", err));
  return made;
}

async function splitStem(h: Needs, plan: SeparationPlan, full: Float32Array, care: SplitCare, signal: AbortSignal, onProgress: (done: number) => void): Promise<Pulled> {
  const wav = await f32ToWav(bytes(full));
  const passes = plan.steps.length;
  const on = async (client: AceClient) => {
    const have = needsModelList(plan) ? (await client.props(signal)).models.sep : [];
    const id = await client.submitSeparate(wav, sepEngineRequest(plan, have, care));
    const status = await client.wait(id, {
      signal,
      onProgress: (s) => {
        const pass = Number(/^(\d+)\//.exec(s.detail ?? "")?.[1] ?? 1);
        if (s.phase === "separate") onProgress((pass - 1 + (s.total ? (s.step ?? 0) / s.total : 0)) / passes);
      },
    });
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The vocals could not be pulled out, check the engine logs");
    const parts = await client.resultParts(id);
    const [stem, wet = stem] = await Promise.all(
      plan.outputs.slice(0, 2).map(async (out) => {
        if (out?.from[0] === "mix" && out.from.length === 1) return full;
        const part = parts.find((p) => p.name === out?.track);
        if (!part) throw new Error("The engine did not return the vocals");
        return floats(await wavToF32(Buffer.from(part.body)));
      }),
    );
    if (!stem || !wet) throw new Error("The engine did not return the vocals");
    return { stem: ateTheVoice(plan, stem, wet) ? wet : stem, wet };
  };
  return h.engine.servers.use("stems", { sep: plan.models }, on, async () => {
    await h.ensureEngine();
    return on(h.engine.client);
  });
}
