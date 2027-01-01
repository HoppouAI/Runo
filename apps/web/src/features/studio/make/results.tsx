import { useCallback, useEffect, useRef, useState } from "react";
import { Check, EllipsisVertical, ListX, Pause, Play, Plus, WandSparkles, X } from "lucide-react";
import type { Progress } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { formatDuration, formatRelative, songArtUrl, songAudioUrl } from "@/lib/format";
import { etaText, useJobEta } from "@/features/engine/progress-store";
import { statusLine } from "@/features/songs/song-progress";
import { useCancelSong, useJobs, useSong } from "@/features/songs/use-songs";
import { say } from "../actions";
import { IconButton } from "../controls";
import { player } from "../engine/player";
import { useStudio } from "../studio-store";
import { songDrag } from "../timeline/timeline";
import { streamText, useStreams } from "@/features/player/stream-store";
import { addVersion, hearVersion, trackOf } from "./add-version";
import { useMake, type Run } from "./make-store";
import { coverSong } from "./source";

function usePreview() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState("");
  const projectPlaying = useStudio((s) => s.playing);
  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    setPlaying("");
  }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (projectPlaying) stop();
  }, [projectPlaying, stop]);
  const toggle = (id: string) => {
    const same = playing === id;
    stop();
    if (same) return;
    if (player.playing) player.pause();
    const el = new Audio(songAudioUrl(id));
    el.volume = 0.8;
    el.onended = stop;
    audio.current = el;
    setPlaying(id);
    el.play().catch(() => audio.current === el && stop());
  };
  return { playing, toggle };
}

const stages: Record<Progress["phase"], string> = { queued: "Waiting", compose: "Writing the song", encode: "Reading the original", analyze: "Listening", render: "Rendering", decode: "Rendering", save: "Saving" };

type RowProps = { run: Run; id: string; number: number; playing: boolean; onPreview: () => void };

function Version({ run, id, number, playing, onPreview }: RowProps) {
  const detail = useSong(id);
  const song = detail.data?.song;
  const over = song?.status === "failed" || song?.status === "cancelled";
  const done = song?.status === "done";
  const eta = useJobEta(run.jobId, !!song && !done && !over);
  const cancel = useCancelSong();
  const drop = useMake((s) => s.dropSong);
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const stream = useStreams((s) => s.streams[id]);
  const track = useStudio((s) => trackOf(s.doc, id));
  const several = useStudio((s) => run.songIds.filter((x) => trackOf(s.doc, x)).length > 1);
  if (detail.isError || song?.deletedAt) return null;
  if (!song) return <div className="h-15 animate-pulse rounded-2xl bg-background-fog-thin" />;

  const add = async () => {
    setAdding(true);
    if (await addVersion(run, song)) setAdded(true);
    setAdding(false);
  };
  const share = eta?.state === "running" ? (eta.clip?.fraction ?? eta.fraction) : 0;
  const full = statusLine(song, eta) ?? "Starting";
  const facts = [formatDuration(song.duration), song.bpm ? `${song.bpm} bpm` : "", song.keyscale].filter(Boolean).join(", ");
  const short = eta?.state === "running" && eta.progress ? `${stages[eta.progress.phase]}, ${etaText(eta.clip?.remaining ?? eta.remaining)}` : full;
  const line = done ? facts : song.status === "cancelled" ? "Stopped" : over ? song.error || "It didn't work" : stream && stream.seconds > 0 ? streamText(stream) : short;
  const heard = !!track && !track.mute;

  return (
    <article
      aria-label={song.title}
      draggable={done}
      onDragStart={(e) => {
        e.dataTransfer.setData(songDrag, JSON.stringify([{ id: song.id, title: song.title }]));
        e.dataTransfer.effectAllowed = "copy";
      }}
      className={cn("relative flex items-center gap-2.5 overflow-hidden rounded-2xl bg-background-fog-thin p-2", done && "cursor-grab")}
    >
      <button type="button" disabled={!done} aria-label={`${playing ? "Stop" : "Play"} ${song.title}`} onClick={onPreview} className="relative size-11 shrink-0 overflow-hidden rounded-lg">
        <img src={songArtUrl(song.artSeed)} alt="" draggable={false} className={cn("size-full object-cover", !done && "opacity-40")} />
        {done && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">{playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}</span>}
      </button>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex gap-1.5 text-[13px] font-semibold" title={song.title}>
          <span className="truncate">{song.title}</span>
          {number > 0 && !song.title.endsWith(` ${number}`) && <span className="text-foreground-tertiary">{number}</span>}
        </span>
        <span title={done || over ? line : full} className={cn("truncate text-xs", song.status === "failed" ? "text-accent-error" : "text-foreground-tertiary")}>
          {line}
        </span>
      </span>
      {track && several && !over && (
        <Button variant={heard ? "standard" : "primary"} size="xs" className="px-2.5" aria-pressed={heard} title={heard ? "This version plays in the project" : "Play this version in the project and mute the others"} onClick={() => hearVersion(run, id)}>
          {heard && <Check size={14} />} {heard ? "In use" : "Use"}
        </Button>
      )}
      {done && !track && (
        <Button variant={added ? "standard" : "primary"} size="xs" className="px-2.5" disabled={adding} title={added ? "Add it once more" : "Add it to the project on its own track"} onClick={() => void add()}>
          {added ? <Check size={14} /> : <Plus size={14} />} {added ? "Added" : "Add"}
        </Button>
      )}
      {done || over ? (
        <Menu
          align="end"
          items={[
            ...(done ? [{ label: "Cover This", icon: <WandSparkles />, onClick: () => coverSong(song) }] : []),
            { label: "Take Off This List", icon: <ListX />, onClick: () => drop(song.id) },
          ]}
          trigger={
            <IconButton label="More" className="-ml-1 min-w-6 px-0">
              <EllipsisVertical size={15} />
            </IconButton>
          }
        />
      ) : (
        <IconButton label="Stop this one" onClick={() => cancel.mutate({ jobId: run.jobId, songId: song.id }, { onError: say })}>
          <X size={15} />
        </IconButton>
      )}
      {!done && !over && <span aria-hidden className="absolute bottom-0 left-0 h-0.5 bg-accent-brand transition-[width] duration-1000 ease-[steps(20)]" style={{ width: `${share * 100}%` }} />}
    </article>
  );
}

export function useProjectRuns() {
  const projectId = useStudio((s) => s.projectId);
  const runs = useMake((s) => s.runs);
  return runs.filter((r) => r.projectId === projectId);
}

export function Results() {
  useJobs();
  const runs = useProjectRuns();
  const { playing, toggle } = usePreview();
  if (runs.length === 0) return <p className="px-6 py-10 text-center text-sm text-foreground-tertiary">What you generate in this project shows up here. Everything is saved to your library too.</p>;
  return (
    <div className="flex flex-col gap-5">
      {runs.map((run) => (
        <section key={run.jobId} className="flex flex-col gap-1.5">
          <h3 className="px-1 text-xs text-foreground-tertiary">
            {run.kind === "cover" ? "Cover" : "New song"}, {formatRelative(new Date(run.at).toISOString())}
          </h3>
          {run.songIds.map((id, i) => (
            <Version key={id} run={run} id={id} number={run.songIds.length > 1 ? i + 1 : 0} playing={playing === id} onPreview={() => toggle(id)} />
          ))}
        </section>
      ))}
      <p className="px-1 text-xs text-foreground-tertiary">
        Each version has its own track and you can play it while it is still being made.<span className="max-md:hidden"> You can also drag a finished one to another spot.</span>
      </p>
    </div>
  );
}
