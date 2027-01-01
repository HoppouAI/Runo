import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlignLeft, Captions, Download, FileText, Mic } from "lucide-react";
import { wordLines, timedLyrics, toSrt, type StudioDoc } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { Select } from "@/components/ui/select";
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
  return <Select ariaLabel="Track to listen to" size="sm" className="h-9 w-full rounded-lg px-3" value={value} options={options} onChange={onChange} />;
}

function bestTrack() {
  const { doc, trackId } = useStudio.getState();
  const sound = doc.tracks.filter((t) => lyricClips(t, doc.bpm).length > 0);
  const picked = sound.find((t) => t.id === trackId);
  const sung = sound.filter((t) => /vocal|voice|acapella|sing/i.test(t.name));
  return (picked && (sung.length === 0 || sung.includes(picked)) ? picked : (sung.find((t) => !t.mute) ?? sung[0] ?? sound[0]))?.id ?? "";
}

function Action({ icon, title, body, missing, disabled, onClick }: { icon: ReactNode; title: string; body: string; missing?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled || !!missing}
      onClick={onClick}
      className="group flex items-start gap-3 rounded-xl bg-background-glass-thin p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 enabled:hover:bg-background-glass-thick"
    >
      <span className="mt-0.5 text-foreground-primary group-disabled:opacity-40 [&>svg]:size-4">{icon}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold group-disabled:opacity-40">{title}</span>
        <span className={cn("text-xs leading-relaxed", missing ? "text-accent-warning" : "text-foreground-tertiary")}>{missing || body}</span>
      </span>
    </button>
  );
}

function timedState(doc: StudioDoc) {
  const lines = wordLines(doc.notes).length;
  const timed = doc.lyricTimes.length > 0 ? timedLyrics(doc.notes, placedLines(doc)).length : 0;
  if (lines === 0) return "";
  if (timed === 0) return "Not aligned yet";
  return timed >= lines ? "All lines aligned" : `${timed} of ${lines} lines aligned`;
}

function TimedState() {
  const doc = useStudio((s) => s.doc);
  const state = useMemo(() => timedState(doc), [doc]);
  return <span className="text-xs text-foreground-tertiary">{state}</span>;
}

function Start() {
  const setup = useLyricsSetup().data;
  const error = useLyricsWork((s) => s.error);
  const lines = useStudio((s) => wordLines(s.doc.notes).length);
  const [trackId, setTrackId] = useState(bestTrack);
  if (!trackId) return <p className={note}>There is no recording in this project yet. Add or record a vocal first.</p>;
  const go = (align: boolean) => mayEdit() && void transcribeTrack(trackId, align);
  const align = (
    <Action
      key="align"
      icon={<AlignLeft />}
      title="Align my lyrics"
      body={lines > 0 ? "Keeps the words in the box and finds when each line is sung." : "Type or paste your lyrics in the box first."}
      missing={setup && !setup.times ? "Staff need to download Lyric sync in Settings, under AI." : ""}
      disabled={lines === 0}
      onClick={() => go(true)}
    />
  );
  const write = (
    <Action
      key="write"
      icon={<Mic />}
      title="Transcribe"
      body={lines > 0 ? "Writes down what is sung, then you pick if it replaces your lyrics." : "Writes down what is sung and when. A track with only the vocal works best."}
      missing={setup && !setup.transcribes ? "Staff need to download Qwen3-ASR in Settings, under AI, or pick another service there." : ""}
      onClick={() => go(false)}
    />
  );
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-foreground-tertiary">Listen to</span>
        <TrackPick value={trackId} onChange={setTrackId} />
      </div>
      <div className="flex flex-col gap-2">{lines > 0 ? [align, write] : [write, align]}</div>
      {error && <p className="text-xs leading-relaxed text-accent-error">{error}</p>}
    </>
  );
}

function Going({ doing, progress, align }: { doing: string; progress: number; align: boolean }) {
  return (
    <>
      <div role="progressbar" aria-label={align ? "Aligning your lyrics" : "Transcribing the lyrics"} aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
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
      <p className="max-h-40 overflow-y-auto rounded-lg bg-background-glass-thin p-3 text-xs leading-relaxed whitespace-pre-wrap text-foreground-secondary">{heard.text}</p>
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

function AutoLyrics({ small }: { small: boolean }) {
  const { running, heard } = useLyricsWork();
  const label = running ? `${Math.round(running.progress * 100)}%` : heard ? "Ready" : "Auto Lyrics";
  const title = running ? (running.align ? "Aligning your lyrics" : "Transcribing") : heard ? "Your lyrics are ready" : "Auto Lyrics";
  return (
    <Pop
      align="end"
      className="flex w-80 max-w-[calc(100vw-1rem)] flex-col gap-3"
      trigger={
        <button type="button" aria-label="Auto Lyrics" title="Align or transcribe lyrics" className={cn(round, small && !running && !heard ? "w-7" : "px-2.5", (running || heard) && "text-accent-brand hover:text-accent-brand")}>
          <Captions size={14} />
          {(!small || running || heard) && <span className="tabular-nums">{label}</span>}
        </button>
      }
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">{title}</span>
        {!running && !heard && <TimedState />}
      </div>
      {running ? <Going doing={running.doing} progress={running.progress} align={running.align} /> : heard ? <Heard /> : <Start />}
    </Pop>
  );
}

function downloads(): MenuItemSpec[] {
  const { doc, title } = useStudio.getState();
  const timed = doc.lyricTimes.length > 0 ? timedLyrics(doc.notes, placedLines(doc)) : [];
  return [
    { label: "Text (.txt)", icon: <FileText />, disabled: !doc.notes.trim(), onClick: () => saveText(title, "txt", doc.notes) },
    { label: "Subtitles (.srt)", icon: <Captions />, disabled: timed.length === 0, badge: timed.length === 0 && <span className="text-xs">Align first</span>, onClick: () => saveText(title, "srt", toSrt(timed), "application/x-subrip") },
  ];
}

export function LyricsTools({ small }: { small: boolean }) {
  const edits = useStudio((s) => s.rights.edit);
  useEffect(() => () => void (useLyricsWork.getState().error && useLyricsWork.setState({ error: "" })), []);
  return (
    <div className="mr-1 flex shrink-0 items-center gap-1.5">
      {edits && <AutoLyrics small={small} />}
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
