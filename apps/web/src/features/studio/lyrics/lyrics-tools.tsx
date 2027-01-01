import { useEffect, useState } from "react";
import { Captions, Download, FileText } from "lucide-react";
import { wordLines, timedLyrics, toSrt } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { Select } from "@/components/ui/select";
import { SegmentedTabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { saveText } from "@/lib/save-text";
import { Pop } from "../pop";
import { mayEdit, useStudio } from "../studio-store";
import { lyricClips, placedLines } from "./lyric-clips";
import { putLyrics, stopLyrics, transcribeTrack, untimedNote, useLyricsSetup, useLyricsWork } from "./lyrics-work";

const round = "flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-full bg-background-tertiary text-xs font-semibold text-foreground-secondary outline-none hover:bg-background-quaternary hover:text-foreground-primary focus-visible:ring-2 focus-visible:ring-border-focus/60 data-popup-open:bg-background-quaternary data-popup-open:text-foreground-primary";
const note = "text-xs leading-relaxed text-foreground-tertiary";

function TrackPick({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const tracks = useStudio((s) => s.doc.tracks);
  const options = tracks.filter((t) => t.type === "audio" && t.regions.some((r) => r.assetId)).map((t) => ({ value: t.id, label: t.name }));
  return <Select ariaLabel="Track to transcribe" size="sm" className="h-9 w-full rounded-lg px-3" value={value} options={options} onChange={onChange} />;
}

function bestTrack() {
  const { doc, trackId } = useStudio.getState();
  const sound = doc.tracks.filter((t) => lyricClips(t, doc.bpm).length > 0);
  const picked = sound.find((t) => t.id === trackId);
  const sung = sound.filter((t) => /vocal|voice|acapella|sing/i.test(t.name));
  return (picked && (sung.length === 0 || sung.includes(picked)) ? picked : (sung.find((t) => !t.mute) ?? sung[0] ?? sound[0]))?.id ?? "";
}

function Start() {
  const setup = useLyricsSetup().data;
  const error = useLyricsWork((s) => s.error);
  const words = useStudio((s) => wordLines(s.doc.notes).length > 0);
  const [trackId, setTrackId] = useState(bestTrack);
  const [mode, setMode] = useState<"write" | "time">("write");
  const timing = mode === "time" && words;
  const able = setup ? (timing ? setup.times : setup.transcribes) : true;
  if (!trackId) return <p className={note}>There is no recording in this project yet. Add or record a vocal first.</p>;
  return (
    <>
      <TrackPick value={trackId} onChange={setTrackId} />
      {words && (
        <SegmentedTabs
          ariaLabel="What to do"
          value={mode}
          onChange={setMode}
          tabs={[
            { value: "write", label: "New lyrics" },
            { value: "time", label: "Time mine" },
          ]}
        />
      )}
      <p className={note}>{timing ? "Keeps your words and finds when each line is sung, for the .srt." : "Writes down what is sung and when, for the .txt and .srt. A track with only the vocal works best."}</p>
      {!able && <p className="text-xs leading-relaxed text-accent-warning">{timing ? "Staff need to download Lyric sync in Settings, under AI." : "Staff need to download Qwen3-ASR in Settings, under AI, or pick another service there."}</p>}
      {error && <p className="text-xs leading-relaxed text-accent-error">{error}</p>}
      <Button size="sm" variant="primary" disabled={!able} onClick={() => mayEdit() && void transcribeTrack(trackId, timing)}>
        {timing ? "Time my lyrics" : "Transcribe"}
      </Button>
    </>
  );
}

function Going({ doing, progress }: { doing: string; progress: number }) {
  return (
    <>
      <div role="progressbar" aria-label="Transcribing the lyrics" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-background-tertiary">
        <div className="h-full origin-left bg-accent-brand" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <p className={note}>{doing}. You can keep working.</p>
      <Button size="sm" variant="standard" onClick={stopLyrics}>
        Stop
      </Button>
    </>
  );
}

function Heard() {
  const heard = useLyricsWork((s) => s.heard);
  if (!heard) return null;
  return (
    <>
      <p className="max-h-40 overflow-y-auto rounded-lg bg-background-tertiary p-3 text-xs leading-relaxed whitespace-pre-wrap text-foreground-secondary">{heard.text}</p>
      <p className={note}>{`There is already something in the box. ${untimedNote(heard)}`}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" variant="standard" onClick={() => mayEdit() && putLyrics(heard, "add")}>
          Add below
        </Button>
        <Button size="sm" variant="primary" onClick={() => mayEdit() && putLyrics(heard, "replace")}>
          Replace it
        </Button>
      </div>
      <button type="button" onClick={stopLyrics} className="self-center text-xs text-foreground-tertiary outline-none hover:text-foreground-primary hover:underline focus-visible:underline">
        Throw these away
      </button>
    </>
  );
}

function TranscribeButton({ small }: { small: boolean }) {
  const { running, heard } = useLyricsWork();
  const label = running ? `${Math.round(running.progress * 100)}%` : heard ? "Ready" : "Transcribe";
  return (
    <Pop
      align="end"
      className="flex w-72 max-w-[calc(100vw-1rem)] flex-col gap-3"
      trigger={
        <button type="button" aria-label="Transcribe lyrics" title="Transcribe lyrics" className={cn(round, small && !running && !heard ? "w-7" : "px-2.5", (running || heard) && "text-accent-brand hover:text-accent-brand")}>
          <Captions size={14} />
          {(!small || running || heard) && <span className="tabular-nums">{label}</span>}
        </button>
      }
    >
      <span className="text-sm font-semibold">{heard ? "Your lyrics are ready" : "Transcribe lyrics"}</span>
      {running ? <Going doing={running.doing} progress={running.progress} /> : heard ? <Heard /> : <Start />}
    </Pop>
  );
}

function downloads(): MenuItemSpec[] {
  const { doc, title } = useStudio.getState();
  const timed = doc.lyricTimes.length > 0 ? timedLyrics(doc.notes, placedLines(doc)) : [];
  return [
    { label: "Text (.txt)", icon: <FileText />, disabled: !doc.notes.trim(), onClick: () => saveText(title, "txt", doc.notes) },
    { label: "Subtitles (.srt)", icon: <Captions />, disabled: timed.length === 0, badge: timed.length === 0 && <span className="text-xs">Transcribe first</span>, onClick: () => saveText(title, "srt", toSrt(timed), "application/x-subrip") },
  ];
}

export function LyricsTools({ small }: { small: boolean }) {
  const edits = useStudio((s) => s.rights.edit);
  useEffect(() => () => void (useLyricsWork.getState().error && useLyricsWork.setState({ error: "" })), []);
  return (
    <div className="mr-1 flex shrink-0 items-center gap-1.5">
      {edits && <TranscribeButton small={small} />}
      <Menu
        align="end"
        items={downloads}
        trigger={
          <button type="button" aria-label="Download lyrics" title="Download lyrics" className={cn(round, "w-7")}>
            <Download size={14} />
          </button>
        }
      />
    </div>
  );
}
