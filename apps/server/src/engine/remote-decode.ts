import type { AceRequestInput } from "@opensuno/shared";
import type { AceClient } from "./client";
import type { TrackResult } from "./multipart";
import type { Plan } from "./plan";
import type { EngineSupervisor } from "./supervisor";

const splicing = new Set(["repaint", "lego"]);

export function decodeElsewhere(engine: EngineSupervisor, plan: Plan, request: AceRequestInput) {
  return !splicing.has(plan.taskType) && engine.offload.usable("decode", { vae: request.vae_model || undefined });
}

export async function decodeTrack(engine: EngineSupervisor, ensureEngine: () => Promise<void>, track: TrackResult, request: AceRequestInput, signal: AbortSignal): Promise<TrackResult> {
  if (track.audio.length || !track.latent) return track;
  const latent = track.latent;
  const vae = request.vae_model || engine.vaeModel();
  const decode = async (client: AceClient) => {
    const id = await client.submitVae({ srcLatents: latent }, { output_format: "wav16", vae_model: vae });
    if ((await client.wait(id, { signal })) !== "done") throw new Error("The decoder could not turn this song into audio");
    return (await client.resultRaw(id)).body;
  };
  const audio = await engine.offload.use("decode", { vae }, decode, async () => {
    await ensureEngine();
    return decode(engine.client);
  });
  return { ...track, audio, audioType: "audio/wav" };
}
