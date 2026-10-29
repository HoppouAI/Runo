import { AceRequest } from "@runo/shared";
import type { AceClient, WaitOptions } from "./client";

export const ComposerResult = AceRequest.omit({ lm_source_codes: true });

export async function sourceCodes(client: AceClient, latent: Buffer | undefined, lmModel: string | undefined, signal: AbortSignal, onProgress: WaitOptions["onProgress"], onStart: () => void) {
  if (!latent) throw new Error("The source song has no latent to read its codes from");
  onStart();
  const id = await client.submitUnderstand({ srcLatents: latent }, lmModel ? { lm_model: lmModel } : {});
  const status = await client.wait(id, { signal, onProgress });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The engine could not read the source song");
  const json = (await client.resultParts(id)).find((p) => p.contentType.startsWith("application/json"));
  const codes = json ? AceRequest.parse((JSON.parse(json.body.toString("utf8")) as unknown[])[0]).audio_codes.trim() : "";
  if (!codes) throw new Error("The engine sent back no codes for the source song");
  return codes;
}
