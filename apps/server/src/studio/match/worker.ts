import { constants, setPriority } from "node:os";
import type { StudioMatchResult } from "@runo/shared";
import { match, type MatchFiles } from "./run";

export type MatchNews = { ready: true } | { doing: string; progress: number } | { result: StudioMatchResult } | { error: string };

const say = (news: MatchNews) => void process.send?.(news);

if (process.platform !== "win32") setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
process.on("disconnect", () => process.exit(0));
process.once("message", (job: MatchFiles) => {
  match(job, (doing, progress) => say({ doing, progress }))
    .then(({ result }) => say({ result }))
    .catch((err: unknown) => say({ error: err instanceof Error ? err.message : "The effects could not be matched" }));
});
say({ ready: true });
