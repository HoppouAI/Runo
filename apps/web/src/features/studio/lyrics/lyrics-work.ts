import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { maxStudioNotes, type StudioLyricLine, type StudioLyricsRequest, type StudioLyricsResult, type StudioLyricsSetup, type StudioLyricsState } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { assetSaved } from "../engine/uploads";
import { useStudio } from "../studio-store";
import { clipGaps, heardLines, lyricClips } from "./lyric-clips";

type Running = { run: symbol; align: boolean; doing: string; progress: number };
type Heard = { text: string; lines: StudioLyricLine[]; untimed: StudioLyricsResult["untimed"] };
type LyricsWork = { running: Running | null; heard: Heard | null; error: string };

class Stopped extends Error {}

const idle: LyricsWork = { running: null, heard: null, error: "" };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const useLyricsWork = create<LyricsWork>(() => idle);
export const stopLyrics = () => useLyricsWork.setState(idle);

export const useLyricsSetup = () => useQuery({ queryKey: ["studio", "lyrics-setup"], queryFn: () => api.get<StudioLyricsSetup>("/studio/lyrics/setup") });

const noTimes = {
  "": "",
  missing: "They could not be timed, the lyrics aligner is not installed or the engine is not running.",
  unclear: "They could not be timed, too few lines were found in the recording.",
};
export const untimedNote = (heard: Pick<Heard, "untimed">) => noTimes[heard.untimed];

async function finish(body: StudioLyricsRequest, say: (doing: string, progress: number) => void) {
  let state = await api.post<StudioLyricsState>("/studio/lyrics", body);
  const { id } = state;
  let misses = 0;
  try {
    while (state.stage === "waiting" || state.stage === "running") {
      say(state.stage === "waiting" ? "Waiting for another transcription" : state.doing || "Starting", state.progress);
      await wait(500);
      try {
        state = await api.get<StudioLyricsState>(`/studio/lyrics/${id}`);
        misses = 0;
      } catch (err) {
        if (++misses > 10) throw err;
      }
    }
  } finally {
    void api.del(`/studio/lyrics/${id}`).catch(() => undefined);
  }
  if (!state.result) throw new Error(state.error || "The lyrics could not be transcribed");
  return state.result;
}

export function putLyrics({ text, lines, untimed }: Heard, how: "replace" | "add") {
  useStudio.getState().edit((doc) => {
    const adding = how === "add" && doc.notes.trim() !== "";
    const notes = adding ? `${doc.notes.trimEnd()}\n\n${text}` : text;
    return { ...doc, notes: notes.slice(0, maxStudioNotes), lyricTimes: adding ? [...doc.lyricTimes, ...lines].slice(-2000) : lines };
  });
  useLyricsWork.setState({ heard: null });
  if (untimed) toast.info(`The lyrics are in. ${untimedNote({ untimed })}`);
}

export async function transcribeTrack(trackId: string, align: boolean) {
  const run = Symbol(trackId);
  const { projectId, doc } = useStudio.getState();
  const say = (doing: string, progress: number) => {
    if (useLyricsWork.getState().running?.run !== run || useStudio.getState().projectId !== projectId) throw new Stopped();
    useLyricsWork.setState({ running: { run, align, doing, progress } });
  };
  useLyricsWork.setState({ ...idle, running: { run, align, doing: "Getting the audio", progress: 0.02 } });
  try {
    const track = doc.tracks.find((t) => t.id === trackId);
    const clips = lyricClips(track, doc.bpm);
    if (clips.length === 0) throw new Error("There is no recording on that track");
    await Promise.all([...new Set(clips.map((c) => c.assetId))].map(assetSaved));
    const result = await finish({ clips: clipGaps(clips), title: track?.name ?? "", lyrics: align ? doc.notes : "" }, say);
    say("Done", 1);
    const heard = { text: result.text, lines: heardLines(result.lines, clips, trackId), untimed: result.untimed };
    if (align) {
      if (heard.untimed) throw new Error(`The lyrics were not changed. ${untimedNote(heard)}`);
      useStudio.getState().edit((now) => ({ ...now, lyricTimes: heard.lines }));
      toast.success("Your lyrics are aligned, you can download them as .srt now");
    } else if (useStudio.getState().doc.notes.trim()) {
      useLyricsWork.setState({ heard });
      toast.success("The lyrics are ready, pick where they go in Lyrics and Notes");
    } else {
      putLyrics(heard, "replace");
      if (!heard.untimed) toast.success("The lyrics are in Lyrics and Notes");
    }
  } catch (err) {
    if (err instanceof Stopped || useLyricsWork.getState().running?.run !== run) return;
    const error = err instanceof Error ? err.message : "The lyrics could not be transcribed";
    useLyricsWork.setState({ error });
    toast.error(error);
  } finally {
    if (useLyricsWork.getState().running?.run === run) useLyricsWork.setState({ running: null });
  }
}
