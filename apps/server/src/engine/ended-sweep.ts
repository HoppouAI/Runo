import { removeSongFiles } from "../audio/files";
import { runAs } from "../auth/scope";
import type { AuthService } from "../auth/service";
import type { SongsRepo } from "../db/repos/songs";
import type { EventBus } from "../events";

const keepMs = 10 * 60 * 1000;
const keepHiddenMs = 48 * 60 * 60 * 1000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

export function startEndedSweep(songs: SongsRepo, events: EventBus, auth: AuthService) {
  const sweep = async () => {
    for (const { id, userId } of [...songs.endedBefore(ago(keepMs)), ...songs.unusedHidden(ago(keepHiddenMs))]) {
      const user = auth.user(userId);
      const drop = () => {
        songs.hardDelete(id);
        events.emit({ type: "songRemoved", id });
      };
      if (user) runAs(user, drop);
      else drop();
      await removeSongFiles(id).catch(() => undefined);
    }
  };
  setInterval(() => void sweep().catch((err) => console.error("ended song sweep failed", err)), 60 * 1000).unref();
}
