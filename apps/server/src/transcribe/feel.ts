import type { Song } from "@runo/shared";
import type { Yue2Supervisor } from "../engine/yue2/supervisor";
import { readCachedAbc, scoreFeel, transcribeSong } from "../engine/yue2/abc";

export type SongFeel = { bpm: number; keyscale: string };

const measured = (feel: SongFeel | null) => !!feel && (feel.bpm > 0 || !!feel.keyscale);

export async function songFeel(song: Song, yue2: Yue2Supervisor, signal?: AbortSignal): Promise<SongFeel> {
  for (const mode of ["full", "melody"] as const) {
    const cached = await readCachedAbc(song.id, mode);
    const feel = cached?.abc ? scoreFeel(cached.abc) : null;
    if (feel && measured(feel)) return feel;
  }
  if (yue2.isReady() && !yue2.isBusy()) {
    yue2.setBusy(true);
    const fresh = await transcribeSong(yue2.client, song.id, { mode: "full", signal })
      .then((t) => scoreFeel(t.abc))
      .catch(() => null)
      .finally(() => yue2.setBusy(false));
    if (fresh && measured(fresh)) return fresh;
  }
  return { bpm: song.bpm, keyscale: song.keyscale };
}
