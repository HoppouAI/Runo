import { copyFileSync, readFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { constants, setPriority } from "node:os";
import { basename, extname } from "node:path";
import { checkGguf, fromPth, type VoiceFacts } from "./convert";
import { VoiceFileError } from "./pickle";
import { hasPickle } from "./pth";
import { voiceInZip } from "./zip";

export type ImportJob = { path: string; dest: string; name: string; index: string | null };
export type ImportNews = { facts: VoiceFacts } | { error: string };

async function read({ path, dest, name, index }: ImportJob): Promise<VoiceFacts> {
  const file = readFileSync(path);
  const kind = file.toString("latin1", 0, 4);
  if (kind === "GGUF") {
    const facts = checkGguf(file);
    copyFileSync(path, dest);
    return facts;
  }
  if (kind !== "PK\x03\x04") throw new VoiceFileError("That is not a voice file, or it was saved by a very old PyTorch. Pick the .pth HSVC or RVC made, or a voice .gguf");
  const own = index ? readFileSync(index) : null;
  const found = hasPickle(file) ? { voice: file, index: own, name } : voiceInZip(file);
  const { facts, parts } = fromPth(found.voice, own ?? found.index, basename(found.name, extname(found.name)).trim().slice(0, 80));
  const out = await open(dest, "w");
  try {
    for (const part of parts) await out.writeFile(part);
  } finally {
    await out.close();
  }
  return facts;
}

setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
process.on("disconnect", () => process.exit(0));
process.once("message", (job: ImportJob) => {
  read(job)
    .then((facts) => process.send?.({ facts } satisfies ImportNews))
    .catch((err: unknown) => {
      if (!(err instanceof VoiceFileError)) console.error(err);
      process.send?.({ error: err instanceof VoiceFileError ? err.message : "That voice file could not be read, it may be damaged" } satisfies ImportNews);
    });
});
