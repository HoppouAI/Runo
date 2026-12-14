import type { AceRequestInput } from "@runo/shared";
import type { AceClient, EngineJobState } from "./client";
import type { TrackResult } from "./multipart";
import type { Plan } from "./plan";
import type { EngineSupervisor } from "./supervisor";

const splicing = new Set(["repaint", "lego"]);

export function decodeElsewhere(engine: EngineSupervisor, plan: Plan, request: AceRequestInput) {
  return !splicing.has(plan.taskType) && engine.servers.usable("decode", { vae: request.vae_model || undefined });
}

type Report = (label: string, state: EngineJobState | null) => void;

export async function decodeTrack(engine: EngineSupervisor, ensureEngine: () => Promise<void>, track: TrackResult, request: AceRequestInput, signal: AbortSignal, report: Report = () => undefined): Promise<TrackResult> {
  if (track.audio.length || !track.latent) return track;
  const latent = track.latent;
  const vae = request.vae_model || engine.vaeModel();
  const decode = async (client: AceClient, label: string) => {
    report(label, { status: "running", phase: "decode", step: 0, total: 0 } as EngineJobState);
    try {
      const id = await client.submitVae({ srcLatents: latent }, { output_format: "wav16", vae_model: vae });
      if ((await client.wait(id, { signal, onProgress: (s) => report(label, s) })) !== "done") throw new Error("The decoder could not turn this song into audio");
      return (await client.resultRaw(id)).body;
    } finally {
      report(label, null);
    }
  };
  const audio = await engine.servers.use("decode", { vae }, (client, server) => decode(client, `Decoding on ${server.name()}`), async () => {
    await ensureEngine();
    return decode(engine.client, "Decoding");
  });
  return { ...track, audio, audioType: "audio/wav" };
}
