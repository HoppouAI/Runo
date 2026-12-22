import type { Song, Yue2ScoreMode } from "@runo/shared";
import { timedLines } from "../../audio/sections";
import type { PipelineDeps } from "../pipeline";
import { transcribeSong } from "./abc";
import type { Yue2Client, Yue2Progress } from "./client";
import { sectionWords } from "./reference";
import type { MashupSource } from "./scores";

type Options = { mode: Yue2ScoreMode; signal: AbortSignal; say: (detail: string) => void; stage: (p: Yue2Progress) => string };

export async function mashupSource(deps: PipelineDeps, client: Yue2Client, song: Song, which: string, { mode, signal, say, stage }: Options): Promise<MashupSource> {
  say(`${which}: transcribing ${song.title}`);
  const t = await transcribeSong(client, song.id, { mode, timing: true, signal, onProgress: (p) => say(`${which}: ${stage(p)}`) });
  say(`${which}: lining the words up with the melody`);
  const lines = await timedLines(deps, song);
  if (signal.aborted) throw new Error("Cancelled");
  return { abc: t.abc, lyrics: song.lyrics, instrumental: song.instrumental, words: lines ? sectionWords(t.abc, t.playback?.measures ?? [], lines) : null };
}
