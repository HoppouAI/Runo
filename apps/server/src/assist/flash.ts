import type { EnhanceRequest, EnhanceResult } from "@runo/shared";
import type { FlashSupervisor } from "../engine/flash/supervisor";
import { flashReady } from "../setup/flash-manifest";
import { tidyCaption } from "./common";

export async function flashEnhance(input: EnhanceRequest, flash: FlashSupervisor, signal?: AbortSignal): Promise<EnhanceResult | null> {
  if (!flashReady()) return null;
  if (!flash.isReady()) {
    await flash.start();
    if (!flash.isReady()) return null;
  }
  const sourceLyrics = input.source && !input.source.instrumental ? input.source.lyrics.trim() : "";
  const lyrics = input.instrumental || (input.source?.instrumental && !input.lyrics.trim()) ? "[Instrumental]" : input.lyrics.trim() || sourceLyrics;
  flash.setBusy(true);
  try {
    const id = await flash.client.submit({ caption: input.styles, lyrics, plan_only: true, stream: false, abc: false });
    const { status } = await flash.client.wait(id, { signal });
    if (status !== "done") return null;
    const styles = tidyCaption((await flash.client.result(id)).result.caption);
    if (!styles || styles.toLowerCase() === tidyCaption(input.styles).toLowerCase()) return null;
    return { styles, provider: "engine", model: "v1 Flash" };
  } finally {
    flash.setBusy(false);
  }
}
