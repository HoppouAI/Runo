import { copyFileSync, readFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { constants, setPriority } from "node:os";
import { checkGguf, fromPth, type VoiceFacts } from "./convert";
import { VoiceFileError } from "./pickle";

export type ImportJob = { path: string; dest: string };
export type ImportNews = { facts: VoiceFacts } | { error: string };

async function read({ path, dest }: ImportJob): Promise<VoiceFacts> {
  const file = readFileSync(path);
  const kind = file.toString("latin1", 0, 4);
  if (kind === "GGUF") {
    const facts = checkGguf(file);
    copyFileSync(path, dest);
    return facts;
  }
  if (kind !== "PK\x03\x04") throw new VoiceFileError("That is not a voice file, pick the .pth HSVC made or a voice .gguf");
  const { facts, parts } = fromPth(file);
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
